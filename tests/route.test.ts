import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/verify/route";
import { analyzeWithGemini } from "@/lib/gemini";
import type { Verdict } from "@/lib/types";
import { MAX_BODY_BYTES } from "@/lib/validate";

vi.mock("@/lib/gemini", () => ({ analyzeWithGemini: vi.fn() }));

const scamCall = {
  transcript: "This is Inspector Verma from CBI. You are under digital arrest. Do not hang up.",
  frames: [],
  scenario: "live",
};

let clientNumber = 0;
/** Each request comes from a new client IP unless one is given, so the rate limiter does not interfere. */
function request(body: string, { contentType = "application/json", ip = `10.0.0.${++clientNumber}` } = {}) {
  return new Request("http://localhost/api/verify", {
    method: "POST",
    headers: { "content-type": contentType, "x-real-ip": ip },
    body,
  });
}
const send = (body: unknown, options?: Parameters<typeof request>[1]) => POST(request(JSON.stringify(body), options));

describe("POST /api/verify", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEYS", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("answers with the safety rules when no AI key is configured", async () => {
    const res = await send(scamCall);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const verdict: Verdict = await res.json();
    expect(verdict.isScam).toBe(true);
    expect(verdict.headline).toContain("FAKE POLICE CALL");
    expect(verdict.analyzedBy).toBe("rules");
    expect(analyzeWithGemini).not.toHaveBeenCalled();
  });

  it("merges the AI verdict with the rules when a key is configured", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.mocked(analyzeWithGemini).mockResolvedValueOnce({
      isScam: true,
      riskLevel: "high",
      headline: "FAKE OFFICER",
      plainEnglishReason: "The caller refused the check and demanded secrecy.",
      redFlags: [],
      claimedIdentity: "Inspector Verma, CBI",
      livenessResult: "refused",
    });
    const verdict: Verdict = await (await send(scamCall)).json();
    expect(verdict.analyzedBy).toBe("gemini+rules");
    expect(verdict.claimedIdentity).toBe("Inspector Verma, CBI");
    expect(vi.mocked(analyzeWithGemini).mock.calls[0][1]).toEqual(["test-key"]);
  });

  it("still protects the person with the rules when the AI fails", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.mocked(analyzeWithGemini).mockRejectedValueOnce(new Error("DEADLINE_EXCEEDED"));
    const res = await send(scamCall);
    expect(res.status).toBe(200);
    const verdict: Verdict = await res.json();
    expect(verdict.isScam).toBe(true);
    expect(verdict.analyzedBy).toBe("rules");
  });

  it("rejects a body that is not sent as JSON (blocks cross-site form posts)", async () => {
    expect((await send(scamCall, { contentType: "text/plain" })).status).toBe(415);
  });

  it("rejects malformed JSON", async () => {
    expect((await POST(request("{not json"))).status).toBe(400);
  });

  it("rejects a request that fails validation", async () => {
    const res = await send({ transcript: 42, frames: [] });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/transcript/);
  });

  it("rejects an oversized body even without a Content-Length header", async () => {
    expect((await POST(request("x".repeat(MAX_BODY_BYTES + 1)))).status).toBe(413);
  });

  it("rate-limits one client that sends too many checks", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 16; i++) statuses.push((await send(scamCall, { ip: "10.9.9.9" })).status);
    expect(statuses.slice(0, 15).every((s) => s === 200)).toBe(true);
    expect(statuses[15]).toBe(429);
    expect((await send(scamCall)).status).toBe(200); // other people are not affected
  });
});
