import type { Verdict } from "./types";

export function buildEvidenceReport(verdict: Verdict, transcript: string, when: Date): string {
  const lines = [
    "SUSPECTED SCAM CALL - EVIDENCE SUMMARY",
    "Prepared by G-valuate (Fraud Shield) for the 1930 helpline / cybercrime.gov.in",
    "",
    `Date and time: ${when.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`,
    `Result: ${verdict.headline}`,
    `Caller claimed to be: ${verdict.claimedIdentity || "Not stated"}`,
    `Face check result: ${verdict.livenessResult}`,
    "",
    "Why this is a scam:",
    verdict.plainEnglishReason,
    "",
    "Red flags with the caller's words:",
    ...(verdict.redFlags.length
      ? verdict.redFlags.map((f, i) => `${i + 1}. ${f.label}${f.quote ? ` - "${f.quote}"` : ""}`)
      : ["None recorded"]),
    "",
    "Call transcript (as heard by the app):",
    transcript || "(no transcript)",
    "",
    "Next steps: Call 1930 (National Cyber Crime Helpline) and report at https://cybercrime.gov.in",
    "Report the caller's number on Chakshu: https://sancharsaathi.gov.in",
  ];
  return lines.join("\n");
}

export function familyAlertMessage(verdict: Verdict): string {
  return [
    "URGENT: I just got a suspicious call.",
    verdict.claimedIdentity ? `The caller said they are ${verdict.claimedIdentity}.` : "",
    "My Fraud Shield app says it is a scam. Please call me now.",
  ]
    .filter(Boolean)
    .join(" ");
}
