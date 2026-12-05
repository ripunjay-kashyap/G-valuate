import type { RedFlag, RiskLevel, Verdict } from "./types";

/**
 * Deterministic red-flag rules for the "digital arrest" / fake police hook.
 * These always run, so the app still gives a safe answer if the AI call fails.
 */
interface Rule {
  id: string;
  label: string;
  pattern: RegExp;
}

export const RULES: Rule[] = [
  {
    id: "digital_arrest",
    label: "Said you are under \"digital arrest\" (this does not exist in Indian law)",
    pattern: /digital(ly)?[\s-]+arrest/i,
  },
  {
    id: "stay_on_call",
    label: "Told you not to hang up or to stay on camera",
    pattern:
      /(don'?t|do not|never|must not)\s+(hang\s*up|disconnect|cut (the|this) call|end (the|this) call|switch off)|stay on (the )?(call|camera|video|line)|if you disconnect/i,
  },
  {
    id: "secrecy",
    label: "Asked you to keep it secret from family",
    pattern:
      /(don'?t|do not|never)\s+tell\s+(anyone|anybody|your (family|son|daughter|wife|husband|children))|keep (this|it) (secret|confidential)|confidential investigation/i,
  },
  {
    id: "money",
    label: "Asked you to move money to \"verify\" or \"protect\" it",
    pattern:
      /(transfer|send|deposit|pay|move)\b.{0,50}\b(money|savings|amount|rupees|funds|account|upi)|verification account|safe account|rbi (verification )?account|secure account/i,
  },
  {
    id: "threat",
    label: "Threatened you with arrest, jail or a criminal case",
    pattern:
      /arrest warrant|(you will be|you are being|we will) (arrested|arrest you)|\bjail\b|\bfir\b|case (is |has been )?(registered|filed)|money laundering|(drugs?|illegal|suspicious) parcel|aadhaar.{0,30}(misused|linked to)|police will come/i,
  },
  {
    id: "personal_data",
    label: "Asked for an OTP, PIN, Aadhaar or bank details",
    pattern: /\botp\b|\bpin\b|\bcvv\b|aadhaar number|bank details|card number|net ?banking password/i,
  },
  {
    id: "refuses_check",
    label: "Refused to prove who they are",
    pattern:
      /(i will not|i won'?t|not going to)\s+(do|show|wave|prove)|don'?t waste (my|our) time|how dare you|no time for (this|games)|no need to verify/i,
  },
  {
    id: "urgency",
    label: "Rushed you with a deadline",
    pattern: /\bimmediately\b|right now|within \d+ (minutes|hours)|in (ten|\d+) minutes|last warning|\burgent(ly)?\b/i,
  },
  {
    id: "authority",
    label: "Claimed to be police, CBI or another government agency",
    pattern:
      /\bcbi\b|\bpolice\b|crime branch|cyber (crime|cell)|\bncb\b|narcotics|\bcustoms\b|enforcement directorate|\brbi\b|\btrai\b|income tax|\binspector\b|\bofficer\b/i,
  },
];

const IDENTITY_PATTERN =
  /\b(inspector|sub[- ]inspector|officer|dsp|acp|dcp|commissioner|constable)\s+([a-z]+(?:\s+[a-z]+)?)/i;

function sentenceAround(text: string, index: number): string {
  const before = Math.max(
    text.lastIndexOf(".", index - 1),
    text.lastIndexOf("!", index - 1),
    text.lastIndexOf("?", index - 1),
    text.lastIndexOf("\n", index - 1),
  );
  const ends = [".", "!", "?", "\n"]
    .map((c) => text.indexOf(c, index))
    .filter((i) => i !== -1);
  const end = ends.length ? Math.min(...ends) + 1 : text.length;
  return text.slice(before + 1, end).trim().slice(0, 160);
}

export interface FlagHit extends RedFlag {
  id: string;
}

export function scanTranscript(transcript: string): FlagHit[] {
  const hits: FlagHit[] = [];
  for (const rule of RULES) {
    const match = rule.pattern.exec(transcript);
    if (match) {
      hits.push({ id: rule.id, label: rule.label, quote: sentenceAround(transcript, match.index) });
    }
  }
  return hits;
}

export function extractClaimedIdentity(transcript: string): string {
  const match = IDENTITY_PATTERN.exec(transcript);
  if (!match) return "";
  return match[0]
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export const POLICE_FACT =
  "Real Indian police, CBI and courts never arrest anyone on a video call, and never ask you to send money to \"verify\" it.";

export function scamHeadline(claimsAuthority: boolean): string {
  return claimsAuthority
    ? "STOP. THIS IS A FAKE POLICE CALL. HANG UP NOW."
    : "STOP. THIS IS A SCAM CALL. HANG UP NOW.";
}

export const CAUTION_HEADLINE = "BE CAREFUL. DO NOT SEND MONEY OR SHARE ANY OTP.";
export const CLEAR_HEADLINE = "NO DANGER SIGNS FOUND YET.";

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function rulesVerdict(transcript: string): Verdict {
  const hits = scanTranscript(transcript);
  const has = (id: string) => hits.some((h) => h.id === id);
  const authority = has("authority");
  const pressure = authority || has("threat");

  const severe =
    has("digital_arrest") ||
    (has("money") && pressure) ||
    (has("stay_on_call") && pressure) ||
    (has("personal_data") && pressure);

  const warningSigns = hits.filter((h) => h.id !== "authority");
  const isScam = severe || warningSigns.length >= 3;
  const riskLevel: RiskLevel = isScam ? "high" : warningSigns.length >= 1 ? "medium" : "low";

  let headline = CLEAR_HEADLINE;
  let plainEnglishReason =
    "We did not hear any scam tricks. Still, never send money or share an OTP on a call. If you are unsure, hang up and call back on a number you already trust.";

  if (isScam) {
    headline = scamHeadline(authority);
    const tricks = warningSigns.slice(0, 3).map((h) => lowerFirst(h.label));
    plainEnglishReason = `${authority ? POLICE_FACT + " " : ""}This caller ${tricks.join("; ")}.`;
  } else if (riskLevel === "medium") {
    headline = CAUTION_HEADLINE;
    plainEnglishReason = `We noticed a warning sign: ${lowerFirst(warningSigns[0].label)}. Hang up and call back on a number you trust before doing anything.`;
  }

  return {
    isScam,
    riskLevel,
    headline,
    plainEnglishReason,
    redFlags: warningSigns.map(({ label, quote }) => ({ label, quote })),
    claimedIdentity: extractClaimedIdentity(transcript),
    livenessResult: has("refuses_check") ? "refused" : "unclear",
    analyzedBy: "rules",
  };
}
