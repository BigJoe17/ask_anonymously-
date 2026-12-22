import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  LIMITS,
  RESERVED_USERNAMES,
  normalizeText,
  sendMessageSchema,
  updateProfileSchema,
  usernameSchema,
} from "@/lib/validation/schemas";

describe("usernameSchema", () => {
  it("lowercases and trims valid usernames", () => {
    expect(usernameSchema.parse("  Jane_Doe99 ")).toBe("jane_doe99");
  });

  it.each(["ab", "a".repeat(21), "has space", "emoji😀", "dash-name", "dot.name"])("rejects %j", (value) => {
    expect(usernameSchema.safeParse(value).success).toBe(false);
  });

  it("rejects reserved names", () => {
    expect(usernameSchema.safeParse("Admin").success).toBe(false);
    expect(usernameSchema.safeParse("settings").success).toBe(false);
  });

  it("keeps the reserved list in sync with the database function", () => {
    const sql = readFileSync(
      path.resolve(import.meta.dirname, "../../supabase/migrations/20261221000000_core_schema.sql"),
      "utf8",
    );
    const block = sql.match(/is_reserved_username[\s\S]*?array\[([\s\S]*?)\]/)?.[1] ?? "";
    const fromSql = new Set([...block.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));
    expect(fromSql).toEqual(RESERVED_USERNAMES);
  });
});

describe("normalizeText", () => {
  it("strips control and bidi-override characters and trims", () => {
    expect(normalizeText("  hi\u0000\u202Ethere\u200B  ")).toBe("hithere");
  });

  it("normalises newlines and caps blank-line runs", () => {
    expect(normalizeText("a\r\n\r\n\r\n\r\n\r\nb")).toBe("a\n\n\nb");
  });
});

describe("sendMessageSchema", () => {
  const base = { username: "alice", content: "hello", mode: "anonymous" as const };

  it("accepts a valid anonymous message", () => {
    expect(sendMessageSchema.parse(base)).toMatchObject({ username: "alice", content: "hello", mode: "anonymous" });
  });

  it("rejects whitespace-only and over-long content", () => {
    expect(sendMessageSchema.safeParse({ ...base, content: "   \n " }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ ...base, content: "a".repeat(LIMITS.messageMax + 1) }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ ...base, content: "a".repeat(LIMITS.messageMax) }).success).toBe(true);
  });

  it("rejects unknown sender modes", () => {
    expect(sendMessageSchema.safeParse({ ...base, mode: "admin" }).success).toBe(false);
  });

  it("strips client-supplied identity fields", () => {
    const parsed = sendMessageSchema.parse({ ...base, senderId: "x", recipientId: "y", sender_id: "z" });
    expect(parsed).not.toHaveProperty("senderId");
    expect(parsed).not.toHaveProperty("recipientId");
    expect(parsed).not.toHaveProperty("sender_id");
  });
});

describe("updateProfileSchema", () => {
  it("requires at least one field", () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
  });

  it("enforces bio length", () => {
    expect(updateProfileSchema.safeParse({ bio: "a".repeat(LIMITS.bioMax + 1) }).success).toBe(false);
  });

  it("does not accept protected columns", () => {
    const parsed = updateProfileSchema.parse({ bio: "hi", id: "someone-else", created_at: "x" });
    expect(parsed).toEqual({ bio: "hi" });
  });
});
