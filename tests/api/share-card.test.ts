import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../support/fake-supabase";
import { NextRequest } from "next/server";

const ALICE = "11111111-1111-4111-8111-111111111111";
const MESSAGE = "33333333-3333-4333-8333-333333333333";

const state = vi.hoisted(() => ({
  user: null as null | { id: string },
  userClient: null as unknown as ReturnType<typeof import("../support/fake-supabase").fakeSupabase>,
  rateLimitOk: true,
  rateLimitChecks: [] as Array<[string, string]>,
  rendered: [] as Array<{ content: unknown; format: string; init: unknown }>,
}));

vi.mock("@/lib/auth/api", () => ({
  getApiContext: async () => ({ supabase: state.userClient.client, user: state.user }),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimits: async (checks: Array<[string, string]>) => {
    state.rateLimitChecks.push(...checks);
    return state.rateLimitOk;
  },
}));
vi.mock("@/lib/share/answer-card", () => ({
  renderAnswerCard: (content: unknown, format: string, init?: ResponseInit) => {
    state.rendered.push({ content, format, init });
    return new Response("png", { headers: { "content-type": "image/png", ...(init?.headers as object) } });
  },
}));

const { GET } = await import("@/app/api/messages/[id]/card/route");

const get = (id: string, query = "") =>
  GET(new NextRequest(new URL(`/api/messages/${id}/card${query}`, "http://localhost:3000")), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  state.user = { id: ALICE };
  state.rateLimitOk = true;
  state.rateLimitChecks = [];
  state.rendered = [];
  state.userClient = fakeSupabase({
    tables: {
      messages: { data: { content: "Favourite colour?", reply: [{ content: "Purple!" }] }, error: null },
      profiles: { data: { username: "alice" }, error: null },
    },
  });
});

describe("GET /api/messages/[id]/card", () => {
  it("requires sign-in", async () => {
    state.user = null;
    const res = await get(MESSAGE);
    expect(res.status).toBe(401);
    expect(state.rendered).toHaveLength(0);
  });

  it("404s on a malformed id without touching the database", async () => {
    const res = await get("not-a-uuid");
    expect(res.status).toBe(404);
    expect(state.userClient.client.from).not.toHaveBeenCalled();
  });

  it("is rate limited per user", async () => {
    state.rateLimitOk = false;
    const res = await get(MESSAGE);
    expect(res.status).toBe(429);
    expect(state.rateLimitChecks).toEqual([["shareCard", ALICE]]);
    expect(state.rendered).toHaveLength(0);
  });

  it("only looks up messages in the viewer's own inbox", async () => {
    await get(MESSAGE);
    const filters = state.userClient.calls.filter((c) => c.table === "messages" && c.method === "eq").map((c) => c.args);
    expect(filters).toContainEqual(["id", MESSAGE]);
    expect(filters).toContainEqual(["recipient_id", ALICE]);
  });

  it("404s when the message isn't yours (RLS returns nothing)", async () => {
    state.userClient = fakeSupabase({
      tables: { messages: { data: null, error: null }, profiles: { data: { username: "alice" }, error: null } },
    });
    const res = await get(MESSAGE);
    expect(res.status).toBe(404);
    expect(state.rendered).toHaveLength(0);
  });

  it("renders the question only by default, as a private story image", async () => {
    const res = await get(MESSAGE);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(state.rendered).toEqual([
      expect.objectContaining({
        format: "story",
        content: { question: "Favourite colour?", answer: null, username: "alice" },
      }),
    ]);
  });

  it("adds the reply with ?answer=1, and never passes sender details", async () => {
    await get(MESSAGE, "?answer=1");
    expect(state.rendered[0].content).toEqual({ question: "Favourite colour?", answer: "Purple!", username: "alice" });
  });

  it("handles ?answer=1 on an unanswered message", async () => {
    state.userClient = fakeSupabase({
      tables: {
        messages: { data: { content: "Hi", reply: null }, error: null },
        profiles: { data: { username: "alice" }, error: null },
      },
    });
    const res = await get(MESSAGE, "?answer=1");
    expect(res.status).toBe(200);
    expect(state.rendered[0].content).toEqual({ question: "Hi", answer: null, username: "alice" });
  });
});
