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
vi.mock("@/lib/share/answer-card", () => {
  const png = (init?: ResponseInit) =>
    new Response("png", { headers: { "content-type": "image/png", ...(init?.headers as object) } });
  return {
    renderAnswerCard: (content: unknown, format: string, init?: ResponseInit) => {
      state.rendered.push({ content, format, init });
      return png(init);
    },
    renderInviteCard: (content: unknown, init?: ResponseInit) => {
      state.rendered.push({ content, format: "invite", init });
      return png(init);
    },
    renderPromptCard: (content: unknown, theme: string, init?: ResponseInit) => {
      state.rendered.push({ content, format: `prompt:${theme}`, init });
      return png(init);
    },
    parseCardTheme: (v: string | null) => (v === "night" || v === "sun" ? v : "lilac"),
  };
});

const { GET } = await import("@/app/api/messages/[id]/card/route");
const { GET: getPosterRoute } = await import("@/app/api/profile/card/route");
const getPoster = (query = "") =>
  getPosterRoute(new NextRequest(new URL(`/api/profile/card${query}`, "http://localhost:3000")));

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
      profiles: { data: { username: "alice", link: "http://localhost:3000/u/alice" }, error: null },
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
      tables: { messages: { data: null, error: null }, profiles: { data: { username: "alice", link: "http://localhost:3000/u/alice" }, error: null } },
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
        content: { prompt: null, question: "Favourite colour?", answer: null, username: "alice", link: "http://localhost:3000/u/alice" },
      }),
    ]);
  });

  it("adds the reply with ?answer=1, and never passes sender details", async () => {
    await get(MESSAGE, "?answer=1");
    expect(state.rendered[0].content).toEqual({ prompt: null, question: "Favourite colour?", answer: "Purple!", username: "alice", link: "http://localhost:3000/u/alice" });
  });

  it("shows the prompt the sender was answering above their message", async () => {
    state.userClient = fakeSupabase({
      tables: {
        messages: {
          data: { content: "Your laugh", prompt: "What do you admire about me?", reply: [{ content: "Aww thank you" }] },
          error: null,
        },
        profiles: { data: { username: "alice", link: "http://localhost:3000/u/alice" }, error: null },
      },
    });
    await get(MESSAGE, "?answer=1");
    expect(state.rendered[0].content).toEqual({
      prompt: "What do you admire about me?",
      question: "Your laugh",
      answer: "Aww thank you",
      username: "alice",
      link: "http://localhost:3000/u/alice",
    });
    const selects = state.userClient.calls.filter((c) => c.table === "messages" && c.method === "select").map((c) => c.args[0]);
    expect(String(selects[0])).toContain("prompt");
  });

  it("handles ?answer=1 on an unanswered message", async () => {
    state.userClient = fakeSupabase({
      tables: {
        messages: { data: { content: "Hi", reply: null }, error: null },
        profiles: { data: { username: "alice", link: "http://localhost:3000/u/alice" }, error: null },
      },
    });
    const res = await get(MESSAGE, "?answer=1");
    expect(res.status).toBe(200);
    expect(state.rendered[0].content).toEqual({ prompt: null, question: "Hi", answer: null, username: "alice", link: "http://localhost:3000/u/alice" });
  });
});

describe("GET /api/profile/card", () => {
  beforeEach(() => {
    state.userClient = fakeSupabase({
      tables: { profiles: { data: { username: "alice", display_name: "" }, error: null } },
    });
  });

  it("requires sign-in", async () => {
    state.user = null;
    expect((await getPoster()).status).toBe(401);
    expect(state.rendered).toHaveLength(0);
  });

  it("is rate limited per user", async () => {
    state.rateLimitOk = false;
    expect((await getPoster()).status).toBe(429);
    expect(state.rateLimitChecks).toEqual([["shareCard", ALICE]]);
  });

  it("renders the viewer's own poster, falling back to the username for the name", async () => {
    const res = await getPoster();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(state.rendered).toEqual([
      expect.objectContaining({
        format: "invite",
        content: { username: "alice", displayName: "alice", link: "http://localhost:3000/u/alice" },
      }),
    ]);
    const filters = state.userClient.calls.filter((c) => c.method === "eq").map((c) => c.args);
    expect(filters).toEqual([["id", ALICE]]);
  });
});

describe("card options", () => {
  it("passes the chosen theme through and can leave the handle off", async () => {
    const res = await get(MESSAGE, "?answer=1&theme=night&handle=0");
    expect(res.status).toBe(200);
    expect(state.rendered[0].content).toEqual({
      prompt: null,
      question: "Favourite colour?",
      answer: "Purple!",
      username: null,
      link: "http://localhost:3000",
    });
  });

  it("renders a prompt poster whose QR opens the profile on that prompt", async () => {
    state.userClient = fakeSupabase({
      tables: { profiles: { data: { username: "alice", display_name: "Alice" }, error: null } },
    });
    const res = await getPoster("?prompt=admire-about-me&theme=sun");
    expect(res.status).toBe(200);
    expect(state.rendered[0].format).toBe("prompt:sun");
    expect(state.rendered[0].content).toMatchObject({
      displayName: "Alice",
      link: "http://localhost:3000/u/alice?p=admire-about-me",
      prompt: "What is one thing you admire about me?",
    });
  });

  it("rejects prompts that aren't in the catalogue, before rate limiting or rendering", async () => {
    const res = await getPoster("?prompt=made-up-prompt");
    expect(res.status).toBe(404);
    expect(state.rateLimitChecks).toEqual([]);
    expect(state.rendered).toHaveLength(0);
  });
});
