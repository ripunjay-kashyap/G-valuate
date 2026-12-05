import { describe, expect, it } from "vitest";
import { FAMILY_CALL, SCAM_CALL } from "../lib/demoScripts";
import { extractClaimedIdentity, rulesVerdict, scanTranscript } from "../lib/redFlags";

const scamTranscript = [...SCAM_CALL.opening, ...SCAM_CALL.replyToCheck].join("\n");
const familyTranscript = [...FAMILY_CALL.opening, ...FAMILY_CALL.replyToCheck].join("\n");

describe("rulesVerdict", () => {
  it("flags the full digital-arrest demo call as a fake police call", () => {
    const v = rulesVerdict(scamTranscript);
    expect(v.isScam).toBe(true);
    expect(v.riskLevel).toBe("high");
    expect(v.headline).toContain("FAKE POLICE CALL");
    expect(v.livenessResult).toBe("refused");
    expect(v.plainEnglishReason).toMatch(/never arrest anyone on a video call/);
  });

  it("does not flag a normal family call", () => {
    const v = rulesVerdict(familyTranscript);
    expect(v.isScam).toBe(false);
    expect(v.riskLevel).toBe("low");
    expect(v.redFlags).toHaveLength(0);
  });

  it("treats 'digital arrest' alone as a scam", () => {
    expect(rulesVerdict("You are under digital arrest.").isScam).toBe(true);
  });

  it("treats a police claim plus a money demand as a scam", () => {
    expect(rulesVerdict("I am from the police. Transfer the money to a safe account.").isScam).toBe(true);
  });

  it("gives a caution, not a scam verdict, for a single warning sign", () => {
    const v = rulesVerdict("Please reply urgently when you get a chance.");
    expect(v.isScam).toBe(false);
    expect(v.riskLevel).toBe("medium");
  });

  it("works on lower-case speech-to-text output without punctuation", () => {
    expect(rulesVerdict("this is cbi you are under digital arrest do not hang up").isScam).toBe(true);
  });
});

describe("scanTranscript", () => {
  it("quotes the caller's sentence for each red flag", () => {
    const hit = scanTranscript("Hello. Do not tell anyone in your family. Bye.").find((h) => h.id === "secrecy");
    expect(hit?.quote).toBe("Do not tell anyone in your family.");
  });
});

describe("extractClaimedIdentity", () => {
  it("extracts the claimed rank and name", () => {
    expect(extractClaimedIdentity("This is inspector rajesh verma from CBI")).toBe("Inspector Rajesh Verma");
  });
  it("returns empty string when nobody is claimed", () => {
    expect(extractClaimedIdentity("hi ma")).toBe("");
  });
});
