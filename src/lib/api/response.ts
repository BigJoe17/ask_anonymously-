import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import type { ZodError } from "zod";

/**
 * Every API route responds with one of these two shapes.
 */
export type ApiSuccess<T> = { ok: true; data: T };
export type ApiFailure = {
  ok: false;
  error: { code: ApiErrorCode; message: string; fields?: Record<string, string[]> };
};
export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export type ApiErrorCode =
  | "bad_request"
  | "validation_error"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "captcha_failed"
  | "unavailable"
  | "server_error";

const STATUS: Record<ApiErrorCode, number> = {
  bad_request: 400,
  validation_error: 422,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  captcha_failed: 400,
  unavailable: 503,
  server_error: 500,
};

export function ok<T>(data: T, init?: { status?: number }) {
  return NextResponse.json<ApiSuccess<T>>({ ok: true, data }, { status: init?.status ?? 200 });
}

export function fail(
  code: ApiErrorCode,
  message: string,
  extra?: { fields?: Record<string, string[]>; headers?: Record<string, string> },
) {
  return NextResponse.json<ApiFailure>(
    { ok: false, error: { code, message, ...(extra?.fields ? { fields: extra.fields } : {}) } },
    { status: STATUS[code], headers: extra?.headers },
  );
}

export function validationFailed(error: ZodError) {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fields[key] ??= []).push(issue.message);
  }
  const first = error.issues[0]?.message ?? "Invalid input.";
  return fail("validation_error", first, { fields });
}

export function rateLimited(retryAfterSeconds = 60) {
  return fail("rate_limited", "You're doing that too often. Please wait a moment and try again.", {
    headers: { "Retry-After": String(retryAfterSeconds) },
  });
}

/** Parse a JSON body without throwing. */
export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false };
  }
}

/**
 * Wrap a route handler so unexpected errors become a safe, generic 500 rather
 * than leaking internals. Details are logged on the server only.
 */
export function handle<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (error) {
      // Let Next.js control-flow errors (prerender bail-outs, redirects) propagate.
      unstable_rethrow(error);
      if (error instanceof Error && error.name === "MissingEnvError") {
        console.error("[api]", error.message);
        return fail("unavailable", "ASKLY isn't fully configured yet. Please try again later.");
      }
      console.error("[api] unhandled error", error);
      return fail("server_error", "Something went wrong on our side. Please try again.");
    }
  };
}
