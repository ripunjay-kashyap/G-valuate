import type { Scenario, VerifyRequest } from "./types";

export const MAX_FRAMES = 3;
export const MAX_FRAME_CHARS = 400_000; // ~300 KB JPEG as base64
export const MAX_TRANSCRIPT_CHARS = 6_000;
export const MAX_BODY_BYTES = 1_600_000;

const FRAME_PREFIX = "data:image/jpeg;base64,";
const SCENARIOS: Scenario[] = ["demo-scam", "demo-safe", "live"];

export type ParseResult = { ok: true; value: VerifyRequest } | { ok: false; error: string };

export function parseVerifyRequest(body: unknown): ParseResult {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Body must be a JSON object." };
  const { transcript, frames, scenario } = body as Record<string, unknown>;

  if (typeof transcript !== "string") return { ok: false, error: "transcript must be a string." };
  if (transcript.length > MAX_TRANSCRIPT_CHARS) return { ok: false, error: "transcript is too long." };

  if (!Array.isArray(frames)) return { ok: false, error: "frames must be an array." };
  if (frames.length > MAX_FRAMES) return { ok: false, error: `At most ${MAX_FRAMES} frames are allowed.` };
  for (const frame of frames) {
    if (typeof frame !== "string" || !frame.startsWith(FRAME_PREFIX)) {
      return { ok: false, error: "Each frame must be a JPEG data URL." };
    }
    if (frame.length > MAX_FRAME_CHARS) return { ok: false, error: "A frame is too large." };
  }

  const cleanTranscript = transcript.trim();
  if (!cleanTranscript && frames.length === 0) {
    return { ok: false, error: "Send a transcript or at least one frame." };
  }

  const safeScenario: Scenario = SCENARIOS.includes(scenario as Scenario) ? (scenario as Scenario) : "live";

  return { ok: true, value: { transcript: cleanTranscript, frames: frames as string[], scenario: safeScenario } };
}

/** Small in-memory limiter: enough to stop casual quota draining of a public demo. */
const hits = new Map<string, number[]>();
export function isRateLimited(key: string, limit = 15, windowMs = 60_000, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > limit;
}
