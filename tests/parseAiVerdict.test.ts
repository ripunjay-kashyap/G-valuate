import { describe, expect, it } from "vitest";
import { MAX_RED_FLAGS, parseAiVerdict } from "../lib/verdict";

describe("parseAiVerdict (model output is untrusted)", () => {
  it("accepts a well-formed reply", () => {
    const reply = {
      isScam: true,
      riskLevel: "high",
      headline: "FAKE POLICE CALL",
      plainEnglishReason: "Police never arrest people on video calls.",
      redFlags: [{ label: "Said digital arrest", quote: "You are under digital arrest" }],
      claimedIdentity: "Inspector Verma, CBI",
      livenessResult: "refused",
    };
    expect(parseAiVerdict(JSON.stringify(reply))).toEqual(reply);
  });

  it("rejects anything that is not a verdict", () => {
    expect(() => parseAiVerdict("not json")).toThrow();
    expect(() => parseAiVerdict("[]")).toThrow(/not a verdict/);
    expect(() => parseAiVerdict('{"isScam":"yes"}')).toThrow(/not a verdict/);
  });

  it("falls back to cautious values for unknown or missing fields", () => {
    const v = parseAiVerdict('{"isScam":false,"riskLevel":"none","livenessResult":"great"}');
    expect(v.riskLevel).toBe("medium");
    expect(v.livenessResult).toBe("unclear");
    expect(v.redFlags).toEqual([]);
    expect(v.plainEnglishReason).toBe("");
  });

  it("cuts long text and caps the number of red flags", () => {
    const redFlags = Array.from({ length: 20 }, (_, i) => ({ label: `Flag ${i}`, quote: "q".repeat(1000) }));
    const v = parseAiVerdict(JSON.stringify({ isScam: true, plainEnglishReason: "r".repeat(5000), redFlags }));
    expect(v.plainEnglishReason).toHaveLength(400);
    expect(v.redFlags).toHaveLength(MAX_RED_FLAGS);
    expect(v.redFlags[0].quote).toHaveLength(200);
  });

  it("drops malformed red flags and keeps the valid ones", () => {
    const redFlags = [null, 5, "text", { quote: "no label" }, { label: " Real\n flag ", quote: 7 }];
    expect(parseAiVerdict(JSON.stringify({ isScam: true, redFlags })).redFlags).toEqual([
      { label: "Real flag", quote: "" },
    ]);
  });
});
