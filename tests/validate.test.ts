import { describe, expect, it } from "vitest";
import { clientKey, MAX_FRAMES, parseVerifyRequest, RateLimiter } from "../lib/validate";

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
    expect(parseVerifyRequest({ transcript: "x", frames: ["data:image/png;base64,AAAA"] }).ok).toBe(false);
  });

  it("rejects a JPEG data URL whose payload is not base64", () => {
    expect(parseVerifyRequest({ transcript: "x", frames: ["data:image/jpeg;base64,<script>"] }).ok).toBe(false);
    expect(parseVerifyRequest({ transcript: "x", frames: ["data:image/jpeg;base64,"] }).ok).toBe(false);
  });

  it("rejects an over-long transcript and oversized frames", () => {
    expect(parseVerifyRequest({ transcript: "x".repeat(6_001), frames: [] }).ok).toBe(false);
    expect(parseVerifyRequest({ transcript: "x", frames: [`data:image/jpeg;base64,${"A".repeat(400_000)}`] }).ok).toBe(false);
  });

  it("rejects an empty request", () => {
    expect(parseVerifyRequest({ transcript: "   ", frames: [] }).ok).toBe(false);
  });

  it("defaults unknown scenarios to live", () => {
    const r = parseVerifyRequest({ transcript: "x", frames: [], scenario: "hack" });
    expect(r.ok && r.value.scenario).toBe("live");
  });
});

describe("RateLimiter", () => {
  it("blocks after the limit within the window, then lets the client back in", () => {
    const limiter = new RateLimiter(3, 60_000);
    const now = 1_000;
    for (let i = 0; i < 3; i++) expect(limiter.isLimited("ip-test", now)).toBe(false);
    expect(limiter.isLimited("ip-test", now)).toBe(true);
    expect(limiter.isLimited("ip-test", now + 61_000)).toBe(false);
  });

  it("keeps memory bounded by forgetting idle clients", () => {
    const limiter = new RateLimiter(3, 60_000, 100);
    for (let i = 0; i < 100; i++) limiter.isLimited(`old-${i}`, 0);
    expect(limiter.size).toBe(100);
    limiter.isLimited("new-client", 120_000);
    expect(limiter.size).toBe(1);
  });
});

describe("clientKey", () => {
  it("prefers the platform-set x-real-ip, then the first x-forwarded-for address", () => {
    expect(clientKey(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(clientKey(new Headers({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientKey(new Headers())).toBe("local");
  });
});
