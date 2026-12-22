import { describe, expect, it } from "vitest";
import {
  CAMPAIGNS,
  PROMPT_CATEGORIES,
  PROMPT_ID_PATTERN,
  PROMPTS,
  activeCampaign,
  campaignPrompts,
  dailyPrompt,
  getPrompt,
  promptsIn,
  type Campaign,
} from "@/lib/prompts";

describe("prompt catalogue", () => {
  it("has unique, URL-safe ids that fit the database column", () => {
    const ids = PROMPTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(PROMPT_ID_PATTERN);
  });

  it("keeps every prompt within the 200-character database limit", () => {
    for (const p of PROMPTS) expect(p.text.length).toBeLessThanOrEqual(200);
  });

  it("covers all seven categories", () => {
    expect(PROMPT_CATEGORIES.map((c) => c.id)).toEqual([
      "personal", "honest", "friends", "confessions", "growth", "funny", "year-end",
    ]);
    for (const c of PROMPT_CATEGORIES) expect(promptsIn(c.id).length).toBeGreaterThanOrEqual(5);
  });

  it("resolves only known ids", () => {
    expect(getPrompt("admire-about-me")?.text).toBe("What is one thing you admire about me?");
    expect(getPrompt("nope")).toBeNull();
    expect(getPrompt("../etc")).toBeNull();
    expect(getPrompt(null)).toBeNull();
    expect(getPrompt("constructor")).toBeNull();
  });
});

describe("daily prompt", () => {
  it("is stable within a UTC day and changes the next day", () => {
    const morning = dailyPrompt(new Date("2026-12-22T01:00:00Z"));
    const night = dailyPrompt(new Date("2026-12-22T23:59:00Z"));
    const tomorrow = dailyPrompt(new Date("2026-12-23T01:00:00Z"));
    expect(night).toEqual(morning);
    expect(tomorrow).not.toEqual(morning);
  });

  it("leaves year-end prompts to the campaign", () => {
    for (let d = 0; d < 60; d++) {
      expect(dailyPrompt(new Date(Date.UTC(2026, 0, 1 + d))).category).not.toBe("year-end");
    }
  });
});

describe("seasonal campaign", () => {
  const yir = CAMPAIGNS.find((c) => c.id === "year-in-review-2026")!;

  it("ships the Year in Review prompts", () => {
    expect(yir.title).toBe("Before the Year Ends, Tell Me Something.");
    expect(campaignPrompts(yir).map((p) => p.text)).toEqual([
      "What did you always want to tell me but never had the courage to?",
      "What is one thing you admire about me?",
      "Have I disappointed you in any way?",
      "What is your favourite memory with me?",
      "What advice would you give me going into 2027?",
      "What do you think I should leave behind in 2026?",
    ]);
  });

  it("only references prompts that exist", () => {
    for (const c of CAMPAIGNS) expect(campaignPrompts(c)).toHaveLength(c.promptIds.length);
  });

  it("is active only inside its window", () => {
    expect(activeCampaign(new Date("2026-12-22T12:00:00Z"))?.id).toBe("year-in-review-2026");
    expect(activeCampaign(new Date("2026-11-30T23:59:59Z"))).toBeNull();
    expect(activeCampaign(new Date("2027-01-08T00:00:00Z"))).toBeNull();
  });

  it("can be switched off or replaced by configuration", () => {
    const off: Campaign = { ...yir, enabled: false };
    const next: Campaign = { ...yir, id: "spring-2027", startsAt: "2027-03-01T00:00:00Z", endsAt: "2027-04-01T00:00:00Z" };
    expect(activeCampaign(new Date("2026-12-22T12:00:00Z"), [off])).toBeNull();
    expect(activeCampaign(new Date("2027-03-10T00:00:00Z"), [off, next])?.id).toBe("spring-2027");
  });
});
