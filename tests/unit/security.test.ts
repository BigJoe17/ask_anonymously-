import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth/redirect";
import {
  anonymousBlockIdentifier,
  contentFingerprint,
  hmac,
  userBlockIdentifier,
} from "@/lib/security/hashing";
import { checkSpam } from "@/lib/security/spam";

const DB_IDENTIFIER_FORMAT = /^(user|anon):[A-Za-z0-9_-]{1,128}$/;

describe("hashing", () => {
  it("produces block identifiers that satisfy the database constraint", () => {
    expect(anonymousBlockIdentifier("iphash", "9b2c0c0e-0000-4000-8000-000000000000")).toMatch(DB_IDENTIFIER_FORMAT);
    expect(userBlockIdentifier("9b2c0c0e-0000-4000-8000-000000000000")).toMatch(DB_IDENTIFIER_FORMAT);
  });

  it("scopes anonymous identifiers to the recipient so they can't be correlated", () => {
    expect(anonymousBlockIdentifier("same-ip", "recipient-a")).not.toBe(anonymousBlockIdentifier("same-ip", "recipient-b"));
  });

  it("does not embed the input in the hash", () => {
    const out = hmac("secret", "ip:203.0.113.7");
    expect(out).not.toContain("203.0.113.7");
    expect(hmac("other-secret", "ip:203.0.113.7")).not.toBe(out);
  });

  it("treats trivially varied content as duplicate", () => {
    expect(contentFingerprint("Hello   World!!")).toBe(contentFingerprint("hello world"));
    expect(contentFingerprint("hello world")).not.toBe(contentFingerprint("hello there"));
  });
});

describe("checkSpam", () => {
  it("allows ordinary messages, including one link", () => {
    expect(checkSpam("what's your favourite song?").spam).toBe(false);
    expect(checkSpam("check out https://example.com it's great").spam).toBe(false);
  });

  it("flags multiple links", () => {
    expect(checkSpam("https://a.com and https://b.com").spam).toBe(true);
  });

  it("flags long character runs and word repetition", () => {
    expect(checkSpam("a".repeat(40)).spam).toBe(true);
    expect(checkSpam(Array(20).fill("buy").join(" ")).spam).toBe(true);
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/inbox", "/inbox"],
    ["https://evil.com", "/dashboard"],
    ["//evil.com", "/dashboard"],
    ["/\\evil.com", "/dashboard"],
    [null, "/dashboard"],
  ])("%j → %j", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});
