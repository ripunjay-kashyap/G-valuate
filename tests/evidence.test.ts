import { describe, expect, it } from "vitest";
import { buildEvidenceReport, familyAlertMessage } from "../lib/evidence";
import { rulesVerdict } from "../lib/redFlags";

const transcript =
  "This is Inspector Rajesh Verma from CBI.\nYou are under digital arrest. Do not tell anyone in your family.";
const verdict = rulesVerdict(transcript);

describe("buildEvidenceReport", () => {
  const report = buildEvidenceReport(verdict, transcript, new Date("2026-12-05T08:00:00Z"));

  it("records the time in IST, the claimed identity and the result", () => {
    expect(report).toMatch(/5\/12\/2026.*IST/);
    expect(report).toContain("Caller claimed to be: Inspector Rajesh Verma");
    expect(report).toContain(`Result: ${verdict.headline}`);
  });

  it("quotes the caller's words for each red flag and keeps the full transcript", () => {
    expect(report).toContain('"You are under digital arrest."');
    expect(report).toContain('"Do not tell anyone in your family."');
    expect(report).toContain(transcript);
  });

  it("tells the person where to report", () => {
    expect(report).toContain("Call 1930");
    expect(report).toContain("https://cybercrime.gov.in");
    expect(report).toContain("https://sancharsaathi.gov.in");
  });
});

describe("familyAlertMessage", () => {
  it("names who the caller claimed to be", () => {
    expect(familyAlertMessage(verdict)).toBe(
      "URGENT: I just got a suspicious call. The caller said they are Inspector Rajesh Verma. My Fraud Shield app says it is a scam. Please call me now.",
    );
  });

  it("leaves the identity out when the caller gave none", () => {
    expect(familyAlertMessage({ ...verdict, claimedIdentity: "" })).not.toContain("The caller said");
  });
});
