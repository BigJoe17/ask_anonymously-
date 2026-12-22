import { NextRequest } from "next/server";
import { vi } from "vitest";

type Result = { data: unknown; error: unknown; count?: number | null };

export type Call = { table?: string; rpc?: string; method: string; args: unknown[] };

/**
 * Minimal chainable stand-in for a Supabase client. Each `from(table)` or
 * `rpc(name)` resolves with whatever the test configured for it, and every
 * call is recorded so tests can assert on exactly what reached the database.
 */
export function fakeSupabase(config: {
  tables?: Record<string, Result | ((calls: Call[]) => Result)>;
  rpc?: Record<string, Result>;
}) {
  const calls: Call[] = [];

  const builder = (table: string) => {
    const resolve = () => {
      const entry = config.tables?.[table] ?? { data: null, error: null };
      return typeof entry === "function" ? entry(calls.filter((c) => c.table === table)) : entry;
    };
    const proxy: Record<string, unknown> = {};
    const chain = new Proxy(proxy, {
      get(_target, prop: string) {
        if (prop === "then") {
          return (onFulfilled: (v: Result) => unknown, onRejected?: (e: unknown) => unknown) =>
            Promise.resolve(resolve()).then(onFulfilled, onRejected);
        }
        if (prop === "single" || prop === "maybeSingle") {
          return () => {
            calls.push({ table, method: prop, args: [] });
            return Promise.resolve(resolve());
          };
        }
        return (...args: unknown[]) => {
          calls.push({ table, method: prop, args });
          return chain;
        };
      },
    });
    return chain;
  };

  const client = {
    from: vi.fn((table: string) => {
      calls.push({ table, method: "from", args: [table] });
      return builder(table);
    }),
    rpc: vi.fn((name: string, args: unknown) => {
      calls.push({ rpc: name, method: "rpc", args: [args] });
      return Promise.resolve(config.rpc?.[name] ?? { data: null, error: null });
    }),
    auth: { signOut: vi.fn(async () => ({ error: null })) },
    storage: { from: () => ({ list: async () => ({ data: [] }), remove: async () => ({}) }) },
  };

  return { client, calls };
}

export function jsonRequest(url: string, method: string, body?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(new URL(url, "http://localhost:3000"), {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
