import { GoogleGenAI, Type } from "@google/genai";
import { isQuotaError, keysInRotation } from "./apiKeys";
import { CAUTION_HEADLINE, CLEAR_HEADLINE, POLICE_FACT, scamHeadline } from "./redFlags";
import type { LivenessResult, RedFlag, RiskLevel, Verdict, VerifyRequest } from "./types";

// Primary model, then a fallback used when the primary is rate-limited or unavailable.
const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.5-flash",
  process.env.GEMINI_FALLBACK_MODEL || "gemini-3.1-flash-lite",
];

const SYSTEM_PROMPT = `You are Fraud Shield, protecting elderly and non-tech-savvy people in India during a live video call.
The person may be the target of a "digital arrest" scam: fraudsters pose as police, CBI, customs, RBI or courts on a video call,
claim the victim is linked to a crime, keep them on camera for hours, forbid them from telling family, and demand money be moved to a "verification" or "safe" account.

Facts you must rely on:
- Indian police, CBI and courts NEVER arrest anyone over a video call. "Digital arrest" does not exist in Indian law.
- No government agency asks people to transfer money to verify it, or asks for OTPs, PINs or Aadhaar numbers on a call.
- A caller who refuses a simple check (waving a hand, giving a call-back number via 112) while pressuring the victim is a strong scam sign.

You get: (1) the call transcript as heard by the app, including the caller's reply to a verification challenge, and
(2) up to 3 video frames taken while the caller was asked to slowly wave an open hand across their face.
If there are no frames, it was a voice-only phone call: the caller was asked for their name, police station and a landline to call back. Judge on the words only.

Judge mainly on WHAT THE CALLER SAYS AND DEMANDS. Video is a secondary signal: note visible warping or glitches when the hand crosses the face,
obviously staged "police station" backdrops, or a caller who does not perform the check. Do not claim certainty about deepfakes.
A normal family or friend call with no pressure, threats or money/OTP requests is NOT a scam.

Write for a frightened grandparent: short, calm, plain English, no percentages, no jargon.
- headline: max 10 words, ALL CAPS.
- plainEnglishReason: 1-2 short sentences.
- redFlags: each label is a short plain sentence; quote is the caller's exact words (or a short visual description).
- claimedIdentity: name, rank and agency the caller claimed, or "".`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isScam: { type: Type.BOOLEAN },
    riskLevel: { type: Type.STRING, enum: ["high", "medium", "low"] },
    headline: { type: Type.STRING },
    plainEnglishReason: { type: Type.STRING },
    redFlags: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { label: { type: Type.STRING }, quote: { type: Type.STRING } },
        required: ["label", "quote"],
      },
    },
    claimedIdentity: { type: Type.STRING },
    livenessResult: { type: Type.STRING, enum: ["passed", "refused", "suspicious", "unclear"] },
  },
  required: ["isScam", "riskLevel", "headline", "plainEnglishReason", "redFlags", "claimedIdentity", "livenessResult"],
};

interface GeminiVerdict {
  isScam: boolean;
  riskLevel: RiskLevel;
  headline: string;
  plainEnglishReason: string;
  redFlags: RedFlag[];
  claimedIdentity: string;
  livenessResult: LivenessResult;
}

/**
 * Tries the primary model on each API key (rotating), moving to the next key only when a
 * project is out of quota. Any other failure (timeout, overload) moves on to the fallback model.
 */
export async function analyzeWithGemini(req: VerifyRequest, apiKeys: string[]): Promise<GeminiVerdict> {
  let lastError: unknown = new Error("No Gemini API keys configured");
  for (const model of MODELS) {
    const keys = keysInRotation(apiKeys);
    for (const [i, key] of keys.entries()) {
      try {
        return await callModel(model, req, key);
      } catch (err) {
        lastError = err;
        const quota = isQuotaError(err);
        console.error(
          `Gemini ${model} failed on key ${i + 1}/${keys.length}${quota ? " (quota)" : ""}:`,
          err instanceof Error ? err.message.slice(0, 200) : err,
        );
        if (!quota) break;
      }
    }
  }
  throw lastError;
}

async function callModel(model: string, req: VerifyRequest, apiKey: string): Promise<GeminiVerdict> {
  const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  const note =
    req.scenario === "live"
      ? "Frames come from a live camera or screen share of the call."
      : "Frames come from a simulated demo call rendered by the app.";

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          { text: `${note}\n\nCALL TRANSCRIPT:\n${req.transcript || "(no speech captured)"}` },
          ...req.frames.map((f) => ({
            inlineData: { mimeType: "image/jpeg", data: f.slice(f.indexOf(",") + 1) },
          })),
        ],
      },
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.2,
      httpOptions: { timeout: 10_000 },
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");
  return JSON.parse(text) as GeminiVerdict;
}

const RISK_ORDER: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2 };

/** Rules can only make the verdict stricter, never softer: a missed scam is worse than a false alarm. */
export function mergeVerdicts(rules: Verdict, ai: GeminiVerdict): Verdict {
  const isScam = rules.isScam || ai.isScam;
  const riskLevel = RISK_ORDER[ai.riskLevel] >= RISK_ORDER[rules.riskLevel] ? ai.riskLevel : rules.riskLevel;
  const claimsAuthority = /police|cbi|officer|inspector|customs|rbi|court|cyber/i.test(
    `${ai.claimedIdentity} ${rules.claimedIdentity}`,
  );

  const seen = new Set<string>();
  const norm = (t: string) => t.toLowerCase().replace(/^caller:\s*/, "").replace(/[^a-z0-9 ]/g, "").trim();
  const redFlags = [...ai.redFlags, ...rules.redFlags].filter((f) => {
    // Skip a flag whose quote overlaps one already shown (AI and rules often catch the same sentence).
    const q = norm(f.quote);
    if ([...seen].some((s) => q && (s.includes(q) || q.includes(s)))) return false;
    seen.add(q || norm(f.label));
    return true;
  });

  let reason = ai.plainEnglishReason || rules.plainEnglishReason;
  if (isScam && claimsAuthority && !/never/i.test(reason)) reason = `${POLICE_FACT} ${reason}`;
  if (isScam && !ai.isScam) reason = rules.plainEnglishReason;

  return {
    isScam,
    riskLevel: isScam ? "high" : riskLevel,
    // Fixed headlines: the app never vouches that a caller is genuine.
    headline: isScam ? scamHeadline(claimsAuthority) : riskLevel === "medium" ? CAUTION_HEADLINE : CLEAR_HEADLINE,
    plainEnglishReason: reason,
    redFlags: redFlags.slice(0, 6),
    claimedIdentity: ai.claimedIdentity || rules.claimedIdentity,
    livenessResult: rules.livenessResult === "refused" ? "refused" : ai.livenessResult,
    analyzedBy: "gemini+rules",
  };
}
