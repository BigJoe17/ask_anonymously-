import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonRequest, type Call } from "../support/fake-supabase";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const MESSAGE = "33333333-3333-4333-8333-333333333333";

// --- Module mocks -----------------------------------------------------------------
const state = vi.hoisted(() => ({
  admin: null as unknown as ReturnType<typeof import("../support/fake-supabase").fakeSupabase>,
  user: null as null | { id: string },
  userClient: null as unknown as ReturnType<typeof import("../support/fake-supabase").fakeSupabase>,
  rateLimitOk: true,
  rateLimitChecks: [] as Array<[string, string]>,
  afterTasks: [] as Array<() => unknown>,
  pushes: [] as Array<[string, unknown]>,
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => state.admin.client }));
vi.mock("@/lib/auth/api", () => ({
  getApiContext: async () => ({ supabase: state.userClient.client, user: state.user }),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimits: async (checks: Array<[string, string]>) => {
    state.rateLimitChecks.push(...checks);
    return state.rateLimitOk;
  },
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), cacheTag: vi.fn(), cacheLife: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => unknown) => state.afterTasks.push(task),
}));
vi.mock("@/lib/push/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push/send")>()),
  sendPushToUser: async (userId: string, payload: unknown) => {
    state.pushes.push([userId, payload]);
    return { sent: 1, removed: 0 };
  },
}));

const { POST: sendMessage, GET: listMessages } = await import("@/app/api/messages/route");
const messageRoute = await import("@/app/api/messages/[id]/route");
const replyRoute = await import("@/app/api/messages/[id]/reply/route");
const { POST: report } = await import("@/app/api/reports/route");
const { POST: block } = await import("@/app/api/blocks/route");

const rpcCalls = (calls: Call[], name: string) => calls.filter((c) => c.rpc === name).map((c) => c.args[0] as Record<string, unknown>);
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
  delete process.env.TURNSTILE_SECRET_KEY;
  delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  state.user = null;
  state.rateLimitOk = true;
  state.rateLimitChecks = [];
  state.afterTasks = [];
  state.pushes = [];
  state.admin = fakeSupabase({
    tables: { profiles: { data: { id: ALICE }, error: null } },
    rpc: { submit_message: { data: MESSAGE, error: null } },
  });
  state.userClient = fakeSupabase({});
});

const send = (body: unknown, headers: Record<string, string> = { "x-forwarded-for": "203.0.113.7" }) =>
  sendMessage(jsonRequest("/api/messages", "POST", body, headers));

describe("POST /api/messages: anonymous messaging", () => {
  it("submits without any sender and resolves the recipient by username", async () => {
    const res = await send({ username: "alice", content: "hi there", mode: "anonymous" });
    expect(res.status).toBe(201);
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args).toMatchObject({ p_recipient_id: ALICE, p_sender_id: null, p_sender_mode: "anonymous", p_content: "hi there" });
  });

  it("stays anonymous even when the visitor is signed in", async () => {
    state.user = { id: BOB };
    await send({ username: "alice", content: "secret", mode: "anonymous" });
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args.p_sender_id).toBeNull();
  });

  it("ignores client-supplied recipient and sender ids", async () => {
    await send({ username: "alice", content: "x", mode: "anonymous", recipientId: BOB, senderId: BOB });
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args.p_recipient_id).toBe(ALICE);
    expect(args.p_sender_id).toBeNull();
  });

  it("never stores the raw IP address", async () => {
    await send({ username: "alice", content: "x", mode: "anonymous" });
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(JSON.stringify(args)).not.toContain("203.0.113.7");
    expect(typeof args.p_ip_hash).toBe("string");
  });

  it("returns 404 for unknown usernames", async () => {
    state.admin = fakeSupabase({ tables: { profiles: { data: null, error: null } } });
    const res = await send({ username: "nobody", content: "x", mode: "anonymous" });
    expect(res.status).toBe(404);
    expect(rpcCalls(state.admin.calls, "submit_message")).toHaveLength(0);
  });

  it("validates content length", async () => {
    expect((await send({ username: "alice", content: "", mode: "anonymous" })).status).toBe(422);
    expect((await send({ username: "alice", content: "a".repeat(501), mode: "anonymous" })).status).toBe(422);
  });

  it("silently accepts but drops honeypot submissions", async () => {
    const res = await send({ username: "alice", content: "buy now", mode: "anonymous", website: "spam.example" });
    expect(res.status).toBe(201);
    expect(rpcCalls(state.admin.calls, "submit_message")).toHaveLength(0);
  });

  it("rejects spam before touching the database", async () => {
    const res = await send({ username: "alice", content: "https://a.com https://b.com", mode: "anonymous" });
    expect(res.status).toBe(400);
    expect(rpcCalls(state.admin.calls, "submit_message")).toHaveLength(0);
  });

  it("returns 429 with Retry-After when rate limited", async () => {
    state.rateLimitOk = false;
    const res = await send({ username: "alice", content: "x", mode: "anonymous" });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(rpcCalls(state.admin.calls, "submit_message")).toHaveLength(0);
  });

  it("rate limits per IP, per IP+recipient and per recipient", async () => {
    await send({ username: "alice", content: "x", mode: "anonymous" });
    const names = state.rateLimitChecks.map(([name]) => name);
    expect(names).toEqual(
      expect.arrayContaining(["sendPerIpMinute", "sendPerIpHour", "sendPerIpRecipientHour", "receivePerRecipientMinute"]),
    );
    expect(JSON.stringify(state.rateLimitChecks)).not.toContain("203.0.113.7");
  });

  it("requires a CAPTCHA token when Turnstile is configured", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "site";
    const res = await send({ username: "alice", content: "x", mode: "anonymous" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("captcha_failed");
  });

  it("maps database rules to safe messages", async () => {
    state.admin = fakeSupabase({
      tables: { profiles: { data: { id: ALICE }, error: null } },
      rpc: { submit_message: { data: null, error: { message: "recipient_paused" } } },
    });
    const res = await send({ username: "alice", content: "x", mode: "anonymous" });
    expect(res.status).toBe(403);
    expect((await res.json()).error.message).toMatch(/isn't accepting messages/);
  });

  it("hides unexpected database errors", async () => {
    state.admin = fakeSupabase({
      tables: { profiles: { data: { id: ALICE }, error: null } },
      rpc: { submit_message: { data: null, error: { message: 'relation "secret_internal" does not exist' } } },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await send({ username: "alice", content: "x", mode: "anonymous" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret_internal");
  });

  it("responds identically when the sender is blocked", async () => {
    state.admin = fakeSupabase({
      tables: { profiles: { data: { id: ALICE }, error: null } },
      rpc: { submit_message: { data: null, error: null } },
    });
    const res = await send({ username: "alice", content: "x", mode: "anonymous" });
    expect(res.status).toBe(201);
  });
});

describe("POST /api/messages: identified messaging", () => {
  it("requires authentication", async () => {
    const res = await send({ username: "alice", content: "hi", mode: "identified" });
    expect(res.status).toBe(401);
    expect(rpcCalls(state.admin.calls, "submit_message")).toHaveLength(0);
  });

  it("uses the verified session as the sender", async () => {
    state.user = { id: BOB };
    const res = await send({ username: "alice", content: "hi", mode: "identified", senderId: ALICE });
    expect(res.status).toBe(201);
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args).toMatchObject({ p_sender_id: BOB, p_sender_mode: "identified" });
    expect(args.p_block_identifiers).toContain(`user:${BOB}`);
  });
});

describe("inbox access", () => {
  it("rejects anonymous visitors from listing messages", async () => {
    const res = await listMessages(jsonRequest("/api/messages", "GET"));
    expect(res.status).toBe(401);
    expect(state.userClient.calls).toHaveLength(0);
  });

  it("rejects anonymous visitors from reading a message", async () => {
    const res = await messageRoute.GET(jsonRequest(`/api/messages/${MESSAGE}`, "GET"), params(MESSAGE));
    expect(res.status).toBe(401);
  });

  it("scopes inbox queries to the signed-in recipient", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({ tables: { messages: { data: [], error: null } } });
    const res = await listMessages(jsonRequest("/api/messages?filter=unread", "GET"));
    expect(res.status).toBe(200);
    const eqs = state.userClient.calls.filter((c) => c.method === "eq").map((c) => c.args);
    expect(eqs).toContainEqual(["recipient_id", ALICE]);
    expect(eqs).toContainEqual(["is_read", false]);
  });

  it("returns 404 (not 403) for messages outside the user's inbox", async () => {
    state.user = { id: BOB };
    state.userClient = fakeSupabase({ tables: { messages: { data: null, error: null } } });
    const res = await messageRoute.GET(jsonRequest(`/api/messages/${MESSAGE}`, "GET"), params(MESSAGE));
    expect(res.status).toBe(404);
  });

  it("rejects malformed ids without querying", async () => {
    state.user = { id: ALICE };
    const res = await messageRoute.GET(jsonRequest("/api/messages/not-a-uuid", "GET"), params("not-a-uuid"));
    expect(res.status).toBe(404);
    expect(state.userClient.calls).toHaveLength(0);
  });
});

describe("message deletion", () => {
  it("requires authentication", async () => {
    const res = await messageRoute.DELETE(jsonRequest(`/api/messages/${MESSAGE}`, "DELETE"), params(MESSAGE));
    expect(res.status).toBe(401);
  });

  it("returns 404 when RLS deletes nothing (not the recipient)", async () => {
    state.user = { id: BOB };
    state.userClient = fakeSupabase({ tables: { messages: { data: [], error: null } } });
    const res = await messageRoute.DELETE(jsonRequest(`/api/messages/${MESSAGE}`, "DELETE"), params(MESSAGE));
    expect(res.status).toBe(404);
  });

  it("deletes the recipient's own message", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({
      tables: { messages: { data: [{ id: MESSAGE }], error: null }, profiles: { data: { username: "alice" }, error: null } },
    });
    const res = await messageRoute.DELETE(jsonRequest(`/api/messages/${MESSAGE}`, "DELETE"), params(MESSAGE));
    expect(res.status).toBe(200);
    const eqs = state.userClient.calls.filter((c) => c.table === "messages" && c.method === "eq").map((c) => c.args);
    expect(eqs).toContainEqual(["recipient_id", ALICE]);
  });
});

describe("reply permissions", () => {
  it("requires authentication", async () => {
    const res = await replyRoute.POST(jsonRequest(`/api/messages/${MESSAGE}/reply`, "POST", { content: "hi" }), params(MESSAGE));
    expect(res.status).toBe(401);
  });

  it("refuses to reply to a message outside the user's inbox", async () => {
    state.user = { id: BOB };
    state.userClient = fakeSupabase({ tables: { messages: { data: null, error: null } } });
    const res = await replyRoute.POST(jsonRequest(`/api/messages/${MESSAGE}/reply`, "POST", { content: "hi" }), params(MESSAGE));
    expect(res.status).toBe(404);
    expect(state.userClient.calls.some((c) => c.table === "replies")).toBe(false);
  });

  const REPLY_ROW = { id: "r1", content: "Purple", is_public: true, created_at: "x", updated_at: "x" };
  /** Answers replies calls by the latest write (update or insert) in the chain. */
  const repliesTable =
    (results: { update: unknown[]; insert?: unknown }) =>
    (calls: Call[]) => {
      const writes = calls.filter((c) => c.method === "update" || c.method === "insert");
      const last = writes.at(-1)?.method;
      if (last === "insert") return results.insert as { data: unknown; error: unknown };
      const nthUpdate = writes.filter((c) => c.method === "update").length - 1;
      return { data: results.update[nthUpdate] ?? null, error: null };
    };
  const postReply = (body: unknown) =>
    replyRoute.POST(jsonRequest(`/api/messages/${MESSAGE}/reply`, "POST", body), params(MESSAGE));
  const setup = (replies: ReturnType<typeof repliesTable>) => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({
      tables: {
        messages: { data: { id: MESSAGE }, error: null },
        replies,
        profiles: { data: { username: "alice" }, error: null },
      },
    });
  };
  const writes = () =>
    state.userClient.calls.filter((c) => c.table === "replies" && (c.method === "update" || c.method === "insert"));

  it("never upserts: an upsert's DO UPDATE touches columns clients can't update", async () => {
    setup(repliesTable({ update: [REPLY_ROW] }));
    await postReply({ content: "Purple" });
    expect(state.userClient.calls.some((c) => c.method === "upsert")).toBe(false);
  });

  it("inserts a first reply as the verified user, ignoring a forged user_id", async () => {
    setup(repliesTable({ update: [null], insert: { data: REPLY_ROW, error: null } }));
    const res = await postReply({ content: "Purple", user_id: BOB });
    expect(res.status).toBe(201);
    expect(writes().map((c) => [c.method, c.args[0]])).toEqual([
      ["update", { content: "Purple", is_public: false }],
      ["insert", { message_id: MESSAGE, user_id: ALICE, content: "Purple", is_public: false }],
    ]);
  });

  it("edits an existing reply with only content and is_public", async () => {
    setup(repliesTable({ update: [REPLY_ROW] }));
    const res = await postReply({ content: "Purple", isPublic: false });
    expect(res.status).toBe(201);
    expect(writes().map((c) => [c.method, c.args[0]])).toEqual([["update", { content: "Purple", is_public: false }]]);
    const filters = state.userClient.calls.filter((c) => c.table === "replies" && c.method === "eq").map((c) => c.args);
    expect(filters).toEqual([["message_id", MESSAGE], ["user_id", ALICE]]);
  });

  it("recovers from a double-submit race by updating the winner's row", async () => {
    setup(
      repliesTable({
        update: [null, REPLY_ROW],
        insert: { data: null, error: { code: "23505", message: "duplicate key" } },
      }),
    );
    const res = await postReply({ content: "Purple" });
    expect(res.status).toBe(201);
    expect(writes().map((c) => c.method)).toEqual(["update", "insert", "update"]);
  });
});

describe("safety endpoints", () => {
  it("require authentication", async () => {
    expect((await report(jsonRequest("/api/reports", "POST", { messageId: MESSAGE, reason: "spam" }))).status).toBe(401);
    expect((await block(jsonRequest("/api/blocks", "POST", { messageId: MESSAGE }))).status).toBe(401);
  });

  it("files reports as the verified user", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({ tables: { reports: { data: null, error: null } } });
    const res = await report(jsonRequest("/api/reports", "POST", { messageId: MESSAGE, reason: "harassment", reporterId: BOB }));
    expect(res.status).toBe(201);
    const insert = state.userClient.calls.find((c) => c.table === "reports" && c.method === "insert");
    expect(insert?.args[0]).toEqual({ message_id: MESSAGE, reporter_id: ALICE, reason: "harassment", details: "" });
  });

  it("returns 404 when reporting someone else's message", async () => {
    state.user = { id: BOB };
    state.userClient = fakeSupabase({ tables: { reports: { data: null, error: { code: "42501", message: "rls" } } } });
    const res = await report(jsonRequest("/api/reports", "POST", { messageId: MESSAGE, reason: "spam" }));
    expect(res.status).toBe(404);
  });

  it("only blocks senders of messages in the user's own inbox", async () => {
    state.user = { id: BOB };
    state.admin = fakeSupabase({ tables: { messages: { data: null, error: null } } });
    const res = await block(jsonRequest("/api/blocks", "POST", { messageId: MESSAGE }));
    expect(res.status).toBe(404);
    const eqs = state.admin.calls.filter((c) => c.table === "messages" && c.method === "eq").map((c) => c.args);
    expect(eqs).toContainEqual(["recipient_id", BOB]);
    expect(state.admin.calls.some((c) => c.table === "blocks")).toBe(false);
  });
});

describe("POST /api/messages: notifications", () => {
  const runAfter = async () => {
    for (const task of state.afterTasks) await task();
  };

  it("notifies the recipient after the response, without the message text", async () => {
    const res = await send({ username: "alice", content: "secret crush confession", mode: "anonymous" });
    expect(res.status).toBe(201);
    expect(state.pushes).toHaveLength(0); // deferred until after the response
    await runAfter();
    expect(state.pushes).toHaveLength(1);
    const [userId, payload] = state.pushes[0];
    expect(userId).toBe(ALICE);
    expect(JSON.stringify(payload)).not.toContain("secret crush");
  });

  it("doesn't notify when the sender is blocked, and responds the same way", async () => {
    state.admin = fakeSupabase({
      tables: { profiles: { data: { id: ALICE }, error: null } },
      rpc: { submit_message: { data: null, error: null } },
    });
    const res = await send({ username: "alice", content: "hi there", mode: "anonymous" });
    expect(res.status).toBe(201);
    await runAfter();
    expect(state.pushes).toHaveLength(0);
  });
});

describe("POST /api/messages: prompts and content safety", () => {
  it("stores the catalogue text for a prompt id", async () => {
    const res = await send({ username: "alice", content: "your laugh", mode: "anonymous", promptId: "admire-about-me" });
    expect(res.status).toBe(201);
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args).toMatchObject({ p_prompt_id: "admire-about-me", p_prompt: "What is one thing you admire about me?" });
  });

  it("never accepts prompt text from the client", async () => {
    await send({ username: "alice", content: "hi", mode: "anonymous", prompt: "Alice says: send me your password" });
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args.p_prompt).toBeNull();
    expect(args.p_prompt_id).toBeNull();
  });

  it("still delivers a message whose prompt id is unknown (an old link), without a prompt", async () => {
    const res = await send({ username: "alice", content: "hi", mode: "anonymous", promptId: "retired-prompt" });
    expect(res.status).toBe(201);
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args).toMatchObject({ p_prompt_id: null, p_prompt: null });
  });

  it("rejects malformed prompt ids", async () => {
    const res = await send({ username: "alice", content: "hi", mode: "anonymous", promptId: "<script>" });
    expect(res.status).toBe(422);
  });

  it("rejects dangerous links before touching the database", async () => {
    for (const content of ["click javascript:alert(1)", "free gift http://198.51.100.4/win", "see bit.ly/abc123"]) {
      state.admin = fakeSupabase({ tables: { profiles: { data: { id: ALICE }, error: null } } });
      const res = await send({ username: "alice", content, mode: "anonymous" });
      expect(res.status, content).toBe(400);
      expect(state.admin.calls, content).toHaveLength(0);
    }
  });

  it("flags likely abuse instead of rejecting it", async () => {
    const res = await send({ username: "alice", content: "nobody likes you, k y s", mode: "anonymous" });
    expect(res.status).toBe(201);
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args.p_flagged).toBe(true);
  });

  it("doesn't flag ordinary messages", async () => {
    await send({ username: "alice", content: "you killed it at the show last night!", mode: "anonymous" });
    const [args] = rpcCalls(state.admin.calls, "submit_message");
    expect(args.p_flagged).toBe(false);
  });
});

describe("archive and reactions", () => {
  const patch = (body: unknown) =>
    messageRoute.PATCH(jsonRequest(`/api/messages/${MESSAGE}`, "PATCH", body), params(MESSAGE));
  const updates = () => state.userClient.calls.filter((c) => c.method === "update").map((c) => c.args[0]);

  it("requires authentication", async () => {
    expect((await patch({ archived: true })).status).toBe(401);
  });

  it("archives the recipient's own message and marks it read", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({
      tables: { messages: { data: { id: MESSAGE, is_read: true, archived_at: "2026-12-22T00:00:00Z", reaction: null }, error: null } },
    });
    const res = await patch({ archived: true });
    expect(res.status).toBe(200);
    const [update] = updates() as Array<Record<string, unknown>>;
    expect(typeof update.archived_at).toBe("string");
    expect(update.is_read).toBe(true);
    const eqs = state.userClient.calls.filter((c) => c.method === "eq").map((c) => c.args);
    expect(eqs).toContainEqual(["recipient_id", ALICE]);
  });

  it("restores an archived message", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({
      tables: { messages: { data: { id: MESSAGE, is_read: true, archived_at: null, reaction: null }, error: null } },
    });
    await patch({ archived: false });
    expect(updates()).toEqual([{ archived_at: null }]);
  });

  it("sets and clears a reaction", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({
      tables: { messages: { data: { id: MESSAGE, is_read: true, archived_at: null, reaction: "fire" }, error: null } },
    });
    expect((await patch({ reaction: "fire" })).status).toBe(200);
    expect((await patch({ reaction: null })).status).toBe(200);
    expect(updates()).toEqual([{ reaction: "fire" }, { reaction: null }]);
  });

  it("rejects unknown reactions and empty updates", async () => {
    state.user = { id: ALICE };
    expect((await patch({ reaction: "poop" })).status).toBe(422);
    expect((await patch({})).status).toBe(422);
    expect(updates()).toHaveLength(0);
  });

  it("never lets the client set server-owned columns", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({
      tables: { messages: { data: { id: MESSAGE, is_read: true, archived_at: null, reaction: null }, error: null } },
    });
    await patch({ isRead: true, is_flagged: false, prompt: "x", recipient_id: BOB });
    expect(updates()).toEqual([{ is_read: true }]);
  });

  it("returns 404 when the message isn't in the user's inbox", async () => {
    state.user = { id: BOB };
    state.userClient = fakeSupabase({ tables: { messages: { data: null, error: null } } });
    expect((await patch({ reaction: "love" })).status).toBe(404);
  });

  it("hides archived messages from the inbox and lists them under the archive filter", async () => {
    state.user = { id: ALICE };
    state.userClient = fakeSupabase({ tables: { messages: { data: [], error: null } } });
    await listMessages(jsonRequest("/api/messages", "GET"));
    await listMessages(jsonRequest("/api/messages?filter=archived", "GET"));
    const filters = state.userClient.calls.filter((c) => c.method === "is" || c.method === "not").map((c) => [c.method, ...c.args]);
    expect(filters).toEqual([
      ["is", "archived_at", null],
      ["not", "archived_at", "is", null],
    ]);
  });
});
