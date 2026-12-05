import { CAUTION_HEADLINE, CLEAR_HEADLINE, POLICE_FACT, scamHeadline } from "./redFlags";
import type { LivenessResult, RedFlag, RiskLevel, Verdict } from "./types";

/** What the AI model returns, before it is merged with the safety rules. */
export interface AiVerdict {
  isScam: boolean;
  riskLevel: RiskLevel;
  headline: string;
  plainEnglishReason: string;
  redFlags: RedFlag[];
  claimedIdentity: string;
  livenessResult: LivenessResult;
}

export const MAX_RED_FLAGS = 6;
const RISK_LEVELS: readonly RiskLevel[] = ["high", "medium", "low"];
const LIVENESS_RESULTS: readonly LivenessResult[] = ["passed", "refused", "suspicious", "unclear"];

/** A single-line string cut to `max` characters, or "" for anything that is not a string. */
function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Parses the model's JSON reply. Model output is untrusted: unknown values fall back to the
 * cautious choice and long strings are cut, so a bad reply cannot crash or flood the verdict screen.
 */
export function parseAiVerdict(json: string): AiVerdict {
  const raw: unknown = JSON.parse(json);
  if (typeof raw !== "object" || raw === null || typeof (raw as { isScam?: unknown }).isScam !== "boolean") {
    throw new Error("AI reply is not a verdict");
  }
  const reply = raw as Record<string, unknown>;
  const flags: unknown[] = Array.isArray(reply.redFlags) ? reply.redFlags : [];

  return {
    isScam: reply.isScam as boolean,
    riskLevel: oneOf(reply.riskLevel, RISK_LEVELS, "medium"),
    headline: cleanText(reply.headline, 120),
    plainEnglishReason: cleanText(reply.plainEnglishReason, 400),
    redFlags: flags
      .map((flag) => {
        const f = (typeof flag === "object" && flag !== null ? flag : {}) as Record<string, unknown>;
        return { label: cleanText(f.label, 160), quote: cleanText(f.quote, 200) };
      })
      .filter((f) => f.label)
      .slice(0, MAX_RED_FLAGS),
    claimedIdentity: cleanText(reply.claimedIdentity, 100),
    livenessResult: oneOf(reply.livenessResult, LIVENESS_RESULTS, "unclear"),
  };
}

const RISK_ORDER: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2 };
const AUTHORITY_PATTERN = /police|cbi|officer|inspector|customs|rbi|court|cyber/i;

/** Lower-case words only, so the same sentence quoted by the AI and by the rules compares equal. */
const normalise = (text: string) =>
  text.toLowerCase().replace(/^caller:\s*/, "").replace(/[^a-z0-9 ]/g, "").trim();

/** AI and rules often quote the same sentence: keep the first flag for each quote. */
function dedupeFlags(flags: RedFlag[]): RedFlag[] {
  const seen: string[] = [];
  return flags.filter((flag) => {
    const quote = normalise(flag.quote);
    if (quote && seen.some((s) => s.includes(quote) || quote.includes(s))) return false;
    const key = quote || normalise(flag.label);
    if (key) seen.push(key);
    return true;
  });
}

/**
 * Merge policy: the rules can only make the verdict stricter, never softer, because a missed
 * scam costs far more than a false alarm. Headlines are fixed text, so the app never vouches
 * that a caller is genuine, whatever the model (or a prompt injection in the transcript) says.
 */
export function mergeVerdicts(rules: Verdict, ai: AiVerdict): Verdict {
  const isScam = rules.isScam || ai.isScam;
  const riskLevel = RISK_ORDER[ai.riskLevel] >= RISK_ORDER[rules.riskLevel] ? ai.riskLevel : rules.riskLevel;
  const claimsAuthority = AUTHORITY_PATTERN.test(`${ai.claimedIdentity} ${rules.claimedIdentity}`);

  let reason = ai.plainEnglishReason || rules.plainEnglishReason;
  if (isScam && claimsAuthority && !/never/i.test(reason)) reason = `${POLICE_FACT} ${reason}`;
  if (isScam && !ai.isScam) reason = rules.plainEnglishReason;

  return {
    isScam,
    riskLevel: isScam ? "high" : riskLevel,
    headline: isScam ? scamHeadline(claimsAuthority) : riskLevel === "medium" ? CAUTION_HEADLINE : CLEAR_HEADLINE,
    plainEnglishReason: reason,
    redFlags: dedupeFlags([...ai.redFlags, ...rules.redFlags]).slice(0, MAX_RED_FLAGS),
    claimedIdentity: ai.claimedIdentity || rules.claimedIdentity,
    livenessResult: rules.livenessResult === "refused" ? "refused" : ai.livenessResult,
    analyzedBy: "gemini+rules",
  };
}
