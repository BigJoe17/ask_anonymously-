import { describe, expect, it } from "vitest";
import { checkLinks, detectAbuse, normalizeForMatching } from "@/lib/security/content-safety";

describe("checkLinks", () => {
  it.each([
    ["script schemes", "click javascript:alert(document.cookie)"],
    ["data URLs", "data:text/html;base64,PHNjcmlwdD4="],
    ["non-http schemes", "ftp://files.example.com/x"],
    ["bare IP hosts", "http://198.51.100.4/login"],
    ["IPv6 hosts", "http://[2001:db8::1]/"],
    ["credentials in the URL", "https://paypal.com@evil.example/"],
    ["punycode look-alikes", "https://xn--pypal-4ve.com/"],
    ["URL shorteners", "check this bit.ly/3xYz"],
    ["executables", "https://example.com/free-robux.apk"],
  ])("rejects %s", (_label, content) => {
    expect(checkLinks(content).ok).toBe(false);
  });

  it.each([
    "no links here",
    "my song is on https://open.spotify.com/track/abc",
    "see youtube.com/watch?v=dQw4w9WgXcQ",
    "it's 3.14 and version 2.0.1",
    "email me later lol",
  ])("allows %j", (content) => {
    expect(checkLinks(content)).toEqual({ ok: true });
  });
});

describe("detectAbuse", () => {
  it.each([
    "kys",
    "k.y.s loser",
    "just go die",
    "you should kill yourself",
    "I know where you live",
    "you're a stupid b1tch".replace("1", "i"),
    "send nudes",
    "fuuuuck you",
  ])("flags %j", (content) => {
    expect(detectAbuse(content).flagged).toBe(true);
  });

  it.each([
    "you killed it on stage!",
    "I'd die for your playlist",
    "what's your favourite skill?",
    "this is so fucking good, congrats",
    "my brother is skiing this weekend",
    "class of 2026!",
  ])("does not flag %j", (content) => {
    expect(detectAbuse(content).flagged).toBe(false);
  });
});

describe("normalizeForMatching", () => {
  it("undoes common filter dodges", () => {
    expect(normalizeForMatching("K Y S")).toBe("kys");
    expect(normalizeForMatching("h3ll0")).toBe("hello");
    expect(normalizeForMatching("niiiice")).toBe("niice");
  });
});
