import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeWithGemini, MODELS, type ModelCall } from "../lib/gemini";
import type { VerifyRequest } from "../lib/types";
import type { AiVerdict } from "../lib/verdict";

const req: VerifyRequest = { transcript: "Hello, this is CBI.", frames: [], scenario: "live" };
const verdict: AiVerdict = {
  isScam: true,
  riskLevel: "high",
  headline: "FAKE POLICE CALL",
  plainEnglishReason: "Real police never arrest anyone on a video call.",
  redFlags: [],
  claimedIdentity: "CBI",
  livenessResult: "unclear",
};
const quotaError = Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 });

describe("analyzeWithGemini (retry and fallback)", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("moves to the next API key when a project is out of quota", async () => {
    const call = vi.fn<ModelCall>().mockRejectedValueOnce(quotaError).mockResolvedValueOnce(verdict);
    await expect(analyzeWithGemini(req, ["key-1", "key-2"], call)).resolves.toEqual(verdict);
    const [[firstModel, , firstKey], [secondModel, , secondKey]] = call.mock.calls;
    expect(secondModel).toBe(firstModel);
    expect(secondKey).not.toBe(firstKey);
  });

  it("moves to the fallback model when the primary times out", async () => {
    const call = vi.fn<ModelCall>().mockRejectedValueOnce(new Error("DEADLINE_EXCEEDED")).mockResolvedValueOnce(verdict);
    await expect(analyzeWithGemini(req, ["key-1", "key-2"], call)).resolves.toEqual(verdict);
    expect(call.mock.calls.map(([model]) => model)).toEqual([MODELS[0], MODELS[1]]);
  });

  it("throws when every model fails, so the route answers with the rules", async () => {
    const call = vi.fn<ModelCall>().mockRejectedValue(new Error("service down"));
    await expect(analyzeWithGemini(req, ["key-1"], call)).rejects.toThrow("service down");
    expect(call).toHaveBeenCalledTimes(MODELS.length);
  });

  it("never calls the model without an API key", async () => {
    const call = vi.fn<ModelCall>();
    await expect(analyzeWithGemini(req, [], call)).rejects.toThrow(/No Gemini API keys/);
    expect(call).not.toHaveBeenCalled();
  });
});
