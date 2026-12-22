import type { ApiResult } from "./response";

/** Typed fetch for our API routes. Never throws; network errors become a failure result. */
export async function apiFetch<T>(input: string, init?: RequestInit & { json?: unknown }): Promise<ApiResult<T>> {
  const { json, headers, ...rest } = init ?? {};
  try {
    const res = await fetch(input, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
    const body = (await res.json().catch(() => null)) as ApiResult<T> | null;
    if (body && typeof body === "object" && "ok" in body) return body;
    return { ok: false, error: { code: "server_error", message: "Unexpected response from the server." } };
  } catch {
    return { ok: false, error: { code: "server_error", message: "You appear to be offline. Check your connection." } };
  }
}
