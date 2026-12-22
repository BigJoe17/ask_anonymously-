import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Switching accounts must not show the previous person's pages: login, sign-up
 * with an instant session and sign-out all clear the browser's page cache.
 */
const state = vi.hoisted(() => ({
  signInError: null as null | { status?: number; code?: string; message: string },
  revalidated: [] as unknown[][],
  redirects: [] as string[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: async () => ({ error: state.signInError }),
      signOut: async () => ({ error: null }),
    },
  }),
}));
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => state.revalidated.push(args) }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => state.redirects.push(to) }));

const { login, signOut } = await import("@/app/(auth)/actions");

const loginForm = () => {
  const form = new FormData();
  form.set("email", "second@account.test");
  form.set("password", "correct horse battery");
  return form;
};

beforeEach(() => {
  state.signInError = null;
  state.revalidated = [];
  state.redirects = [];
});

describe("account switching", () => {
  it("clears every cached page when someone logs in", async () => {
    await login({}, loginForm());
    expect(state.revalidated).toEqual([["/", "layout"]]);
    expect(state.redirects).toEqual(["/dashboard"]);
  });

  it("leaves the cache alone when the login fails", async () => {
    state.signInError = { status: 400, code: "invalid_credentials", message: "bad" };
    const res = await login({}, loginForm());
    expect(res.error).toBe("Incorrect email or password.");
    expect(state.revalidated).toEqual([]);
  });

  it("clears every cached page on sign-out", async () => {
    await signOut();
    expect(state.revalidated).toEqual([["/", "layout"]]);
    expect(state.redirects).toEqual(["/"]);
  });
});
