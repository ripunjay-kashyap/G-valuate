import { describe, expect, it } from "vitest";
import { isRateLimited, MAX_FRAMES, parseVerifyRequest } from "../lib/validate";

const frame = "data:image/jpeg;base64,AAAA";

describe("parseVerifyRequest", () => {
  it("accepts a valid request", () => {
    const r = parseVerifyRequest({ transcript: " hello ", frames: [frame], scenario: "demo-scam" });
    expect(r).toEqual({ ok: true, value: { transcript: "hello", frames: [frame], scenario: "demo-scam" } });
  });

  it("rejects non-objects", () => {
    expect(parseVerifyRequest(null).ok).toBe(false);
    expect(parseVerifyRequest("x").ok).toBe(false);
  });

  it("rejects too many frames", () => {
    const r = parseVerifyRequest({ transcript: "x", frames: Array(MAX_FRAMES + 1).fill(frame) });
    expect(r.ok).toBe(false);
  });

  it("rejects frames that are not JPEG data URLs", () => {
    expect(parseVerifyRequest({ transcript: "x", frames: ["https://evil.example/a.jpg"] }).ok).toBe(false);
  });

  it("rejects an empty request", () => {
    expect(parseVerifyRequest({ transcript: "   ", frames: [] }).ok).toBe(false);
  });

  it("defaults unknown scenarios to live", () => {
    const r = parseVerifyRequest({ transcript: "x", frames: [], scenario: "hack" });
    expect(r.ok && r.value.scenario).toBe("live");
  });
});

describe("isRateLimited", () => {
  it("blocks after the limit within the window", () => {
    const now = 1_000;
    for (let i = 0; i < 3; i++) expect(isRateLimited("ip-test", 3, 60_000, now)).toBe(false);
    expect(isRateLimited("ip-test", 3, 60_000, now)).toBe(true);
    expect(isRateLimited("ip-test", 3, 60_000, now + 61_000)).toBe(false);
  });
});
