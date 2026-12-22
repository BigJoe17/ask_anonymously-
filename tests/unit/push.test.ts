import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../support/fake-supabase";

const ALICE = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
  admin: null as unknown as ReturnType<typeof import("../support/fake-supabase").fakeSupabase>,
  sent: [] as Array<{ endpoint: string; body: string; options: Record<string, unknown> }>,
  failFor: new Map<string, number>(),
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => state.admin.client }));
vi.mock("web-push", () => {
  class WebPushError extends Error {
    constructor(public statusCode: number) {
      super(`push failed ${statusCode}`);
    }
  }
  return {
    WebPushError,
    default: {
      sendNotification: vi.fn(async (sub: { endpoint: string }, body: string, options: Record<string, unknown>) => {
        const status = state.failFor.get(sub.endpoint);
        if (status) throw new WebPushError(status);
        state.sent.push({ endpoint: sub.endpoint, body, options });
        return { statusCode: 201 };
      }),
    },
  };
});

const { newMessagePush, sendPushToUser } = await import("@/lib/push/send");

const sub = (id: string) => ({ id, endpoint: `https://push.example.com/${id}`, p256dh: "BKey", auth: "auth" });

beforeEach(() => {
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "BPublicKey";
  process.env.VAPID_PRIVATE_KEY = "private";
  process.env.VAPID_SUBJECT = "mailto:test@example.com";
  state.sent = [];
  state.failFor = new Map();
  state.admin = fakeSupabase({ tables: { push_subscriptions: { data: [sub("a"), sub("b"), sub("c")], error: null } } });
});

describe("newMessagePush", () => {
  it("never reveals the message or the sender", () => {
    for (const mode of ["anonymous", "identified"] as const) {
      const payload = newMessagePush(mode);
      expect(payload.url).toBe("/inbox");
      expect(Object.keys(payload).sort()).toEqual(["body", "tag", "title", "url"]);
    }
  });
});

describe("sendPushToUser", () => {
  it("does nothing when push isn't configured", async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    expect(await sendPushToUser(ALICE, newMessagePush("anonymous"))).toEqual({ sent: 0, removed: 0 });
    expect(state.admin.calls).toHaveLength(0);
  });

  it("sends to every device of the recipient with the VAPID identity", async () => {
    const res = await sendPushToUser(ALICE, newMessagePush("anonymous"));
    expect(res).toEqual({ sent: 3, removed: 0 });
    expect(state.admin.calls).toContainEqual({ table: "push_subscriptions", method: "eq", args: ["user_id", ALICE] });
    expect(JSON.parse(state.sent[0].body)).toEqual(newMessagePush("anonymous"));
    expect(state.sent[0].options.vapidDetails).toEqual({
      publicKey: "BPublicKey",
      privateKey: "private",
      subject: "mailto:test@example.com",
    });
  });

  it("deletes subscriptions the push service says are gone, and keeps the rest", async () => {
    state.failFor.set("https://push.example.com/a", 410).set("https://push.example.com/b", 500);
    const res = await sendPushToUser(ALICE, newMessagePush("identified"));
    expect(res).toEqual({ sent: 1, removed: 1 });
    expect(state.admin.calls).toContainEqual({ table: "push_subscriptions", method: "in", args: ["id", ["a"]] });
    expect(state.admin.calls.some((c) => c.method === "delete")).toBe(true);
  });

  it("never throws, even when the database fails", async () => {
    state.admin = fakeSupabase({ tables: { push_subscriptions: { data: null, error: { message: "down" } } } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(sendPushToUser(ALICE, newMessagePush("anonymous"))).resolves.toEqual({ sent: 0, removed: 0 });
  });
});
