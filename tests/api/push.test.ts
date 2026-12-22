import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonRequest } from "../support/fake-supabase";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

const state = vi.hoisted(() => ({
  admin: null as unknown as ReturnType<typeof import("../support/fake-supabase").fakeSupabase>,
  user: null as null | { id: string },
  rateLimitOk: true,
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => state.admin.client }));
vi.mock("@/lib/auth/api", () => ({ getApiContext: async () => ({ supabase: null, user: state.user }) }));
vi.mock("@/lib/security/rate-limit", () => ({ checkRateLimits: async () => state.rateLimitOk }));

const { POST, DELETE } = await import("@/app/api/push/route");

const SUB = { endpoint: "https://fcm.googleapis.com/fcm/send/abc-123", keys: { p256dh: "BNcRdreALRFX", auth: "tBHItJI5svbpez7KI4CCXg" } };
const subscribe = (body: unknown) => POST(jsonRequest("/api/push", "POST", body, { "user-agent": "TestBrowser/1.0" }));
const unsubscribe = (body: unknown) => DELETE(jsonRequest("/api/push", "DELETE", body));

beforeEach(() => {
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "BPublicKey";
  process.env.VAPID_PRIVATE_KEY = "private";
  state.user = { id: ALICE };
  state.rateLimitOk = true;
  state.admin = fakeSupabase({});
});

describe("POST /api/push", () => {
  it("requires a signed-in user", async () => {
    state.user = null;
    expect((await subscribe(SUB)).status).toBe(401);
    expect(state.admin.calls).toHaveLength(0);
  });

  it("saves the subscription for the verified user, ignoring a forged owner", async () => {
    const res = await subscribe({ ...SUB, user_id: BOB });
    expect(res.status).toBe(201);
    const upsert = state.admin.calls.find((c) => c.method === "upsert");
    expect(upsert?.args).toEqual([
      { user_id: ALICE, endpoint: SUB.endpoint, p256dh: SUB.keys.p256dh, auth: SUB.keys.auth, user_agent: "TestBrowser/1.0" },
      { onConflict: "endpoint" },
    ]);
  });

  it("rejects non-https endpoints and malformed keys", async () => {
    expect((await subscribe({ ...SUB, endpoint: "http://evil.test/x" })).status).toBe(422);
    expect((await subscribe({ ...SUB, keys: { p256dh: "not base64!", auth: "x" } })).status).toBe(422);
    expect((await subscribe({ endpoint: SUB.endpoint })).status).toBe(422);
    expect(state.admin.calls).toHaveLength(0);
  });

  it("refuses when the server has no VAPID keys", async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    expect((await subscribe(SUB)).status).toBe(400);
  });

  it("is rate limited", async () => {
    state.rateLimitOk = false;
    expect((await subscribe(SUB)).status).toBe(429);
  });
});

describe("DELETE /api/push", () => {
  it("only deletes the caller's own subscription", async () => {
    const res = await unsubscribe({ endpoint: SUB.endpoint });
    expect(res.status).toBe(200);
    expect(state.admin.calls).toContainEqual({ table: "push_subscriptions", method: "eq", args: ["endpoint", SUB.endpoint] });
    expect(state.admin.calls).toContainEqual({ table: "push_subscriptions", method: "eq", args: ["user_id", ALICE] });
  });

  it("requires a signed-in user", async () => {
    state.user = null;
    expect((await unsubscribe({ endpoint: SUB.endpoint })).status).toBe(401);
  });
});
