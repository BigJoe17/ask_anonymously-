import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  user: null as null | { id: string; email: string },
  updateResult: { error: null } as { error: null | { status?: number; code?: string; message: string } },
  updateCalls: [] as unknown[][],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
      updateUser: async (...args: unknown[]) => {
        state.updateCalls.push(args);
        return state.updateResult;
      },
    },
  }),
}));
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { updateEmail } = await import("@/app/(auth)/actions");

const submit = (email: string) => {
  const form = new FormData();
  form.set("email", email);
  return updateEmail({}, form);
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://askly.test";
  state.user = { id: "u1", email: "me@old.test" };
  state.updateResult = { error: null };
  state.updateCalls = [];
});

describe("updateEmail action", () => {
  it("rejects invalid addresses without calling Supabase", async () => {
    const res = await submit("not-an-email");
    expect(res.fields?.email?.[0]).toMatch(/valid email/);
    expect(res.values).toEqual({ email: "not-an-email" });
    expect(state.updateCalls).toHaveLength(0);
  });

  it("requires a session", async () => {
    state.user = null;
    expect((await submit("new@x.test")).error).toMatch(/session has expired/);
    expect(state.updateCalls).toHaveLength(0);
  });

  it("refuses the current address (case-insensitively)", async () => {
    const res = await submit("ME@old.test");
    expect(res.fields?.email).toEqual(["That's already your email."]);
    expect(state.updateCalls).toHaveLength(0);
  });

  it("normalises the address and sends confirmation back to settings", async () => {
    const res = await submit("  New@Example.TEST ");
    expect(state.updateCalls).toEqual([
      [{ email: "new@example.test" }, { emailRedirectTo: "https://askly.test/auth/confirm?next=/settings" }],
    ]);
    expect(res.success).toMatch(/new@example\.test/);
  });

  it("maps Supabase errors to friendly messages", async () => {
    state.updateResult = { error: { code: "email_exists", message: "exists" } };
    expect((await submit("taken@x.test")).fields?.email).toEqual(["That email can't be used."]);

    state.updateResult = { error: { status: 429, message: "slow down" } };
    expect((await submit("a@x.test")).error).toMatch(/Too many requests/);

    vi.spyOn(console, "error").mockImplementation(() => {});
    state.updateResult = { error: { code: "unexpected", message: "boom" } };
    const res = await submit("b@x.test");
    expect(res.error).toBe("Something went wrong. Please try again.");
    expect(JSON.stringify(res)).not.toContain("boom");
  });
});
