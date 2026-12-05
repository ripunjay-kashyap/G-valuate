import { describe, expect, it } from "vitest";
import { mergeVerdicts } from "../lib/verdict";
import { rulesVerdict } from "../lib/redFlags";

describe("mergeVerdicts", () => {
  it("never lets the AI soften a scam caught by the rules", () => {
    const rules = rulesVerdict("This is CBI. You are under digital arrest.");
    const merged = mergeVerdicts(rules, {
      isScam: false,
      riskLevel: "low",
      headline: "LOOKS FINE",
      plainEnglishReason: "Seems ok.",
      redFlags: [],
      claimedIdentity: "",
      livenessResult: "passed",
    });
    expect(merged.isScam).toBe(true);
    expect(merged.riskLevel).toBe("high");
    expect(merged.headline).toContain("HANG UP NOW");
    expect(merged.analyzedBy).toBe("gemini+rules");
  });

  it("keeps the AI's calm verdict when nothing suspicious was said", () => {
    const merged = mergeVerdicts(rulesVerdict("Hi Ma, how are you?"), {
      isScam: false,
      riskLevel: "low",
      headline: "NO DANGER SIGNS FOUND",
      plainEnglishReason: "This sounds like a normal family call.",
      redFlags: [],
      claimedIdentity: "",
      livenessResult: "passed",
    });
    expect(merged.isScam).toBe(false);
    expect(merged.headline).toBe("NO DANGER SIGNS FOUND YET.");
    expect(merged.livenessResult).toBe("passed");
  });

  it("shows a sentence only once when the AI and the rules both quote it", () => {
    const rules = rulesVerdict("You are under digital arrest.");
    const merged = mergeVerdicts(rules, {
      isScam: true,
      riskLevel: "high",
      headline: "SCAM",
      plainEnglishReason: "This is a scam.",
      redFlags: [{ label: "Digital arrest threat", quote: "Caller: You are under digital arrest." }],
      claimedIdentity: "",
      livenessResult: "unclear",
    });
    expect(merged.redFlags).toEqual([{ label: "Digital arrest threat", quote: "Caller: You are under digital arrest." }]);
  });
});
