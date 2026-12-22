import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, jsonRequest } from "../support/fake-supabase";

const ALICE = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
  user: null as null | { id: string },
  userClient: null as unknown as ReturnType<typeof import("../support/fake-supabase").fakeSupabase>,
  invalidated: [] as string[],
}));

vi.mock("@/lib/auth/api", () => ({
  getApiContext: async () => ({ supabase: state.userClient.client, user: state.user }),
}));
vi.mock("@/lib/security/rate-limit", () => ({ checkRateLimits: async () => true }));
vi.mock("next/cache", () => ({
  revalidateTag: (tag: string) => state.invalidated.push(tag),
  cacheTag: vi.fn(),
  cacheLife: vi.fn(),
}));

const { PATCH } = await import("@/app/api/profile/route");

const PROFILE = {
  username: "alice",
  display_name: "Alice",
  bio: "",
  avatar_url: null,
  accepting_messages: true,
  allow_anonymous: true,
  allow_identified: true,
  show_answers: false,
  featured_prompts: ["admire-about-me", "rate-me"],
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  state.user = { id: ALICE };
  state.invalidated = [];
  state.userClient = fakeSupabase({ tables: { profiles: { data: PROFILE, error: null } } });
});

const patch = (body: unknown) => PATCH(jsonRequest("/api/profile", "PATCH", body));
const updates = () => state.userClient.calls.filter((c) => c.method === "update").map((c) => c.args[0]);

describe("PATCH /api/profile: questions on the main link", () => {
  it("requires sign-in", async () => {
    state.user = null;
    expect((await patch({ featuredPrompts: [] })).status).toBe(401);
  });

  it("saves pinned questions in order and refreshes the public profile", async () => {
    const res = await patch({ featuredPrompts: ["admire-about-me", "rate-me"] });
    expect(res.status).toBe(200);
    expect(updates()).toEqual([{ featured_prompts: ["admire-about-me", "rate-me"] }]);
    expect((await res.json()).data.featuredPrompts).toEqual(["admire-about-me", "rate-me"]);
    expect(state.invalidated).toContain("profile:alice");
    const eqs = state.userClient.calls.filter((c) => c.method === "eq").map((c) => c.args);
    expect(eqs).toContainEqual(["id", ALICE]);
  });

  it("allows clearing them", async () => {
    expect((await patch({ featuredPrompts: [] })).status).toBe(200);
    expect(updates()).toEqual([{ featured_prompts: [] }]);
  });

  it("rejects questions that aren't in the catalogue", async () => {
    const res = await patch({ featuredPrompts: ["admire-about-me", "say-something-mean"] });
    expect(res.status).toBe(422);
    expect(updates()).toHaveLength(0);
  });

  it("rejects free text, duplicates and more than six", async () => {
    const seven = ["rate-me", "red-flag", "crush-on-me", "zombie-apocalypse", "advice-for-me", "spirit-snack", "jealous"];
    for (const featuredPrompts of [["Tell me I'm ugly"], ["rate-me", "rate-me"], seven]) {
      expect((await patch({ featuredPrompts })).status, JSON.stringify(featuredPrompts)).toBe(422);
    }
    expect(updates()).toHaveLength(0);
  });
});
