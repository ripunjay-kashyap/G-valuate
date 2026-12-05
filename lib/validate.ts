import type { Scenario, VerifyRequest } from "./types";

export const MAX_FRAMES = 3;
export const MAX_FRAME_CHARS = 400_000; // ~300 KB JPEG as base64
export const MAX_TRANSCRIPT_CHARS = 6_000;
export const MAX_BODY_BYTES = 1_600_000;

const FRAME_PREFIX = "data:image/jpeg;base64,";
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const SCENARIOS: readonly Scenario[] = ["demo-scam", "demo-safe", "live"];

export type ParseResult = { ok: true; value: VerifyRequest } | { ok: false; error: string };

const fail = (error: string): ParseResult => ({ ok: false, error });

/** Strict check of the untrusted request body: types, counts, sizes and the JPEG data-URL format. */
export function parseVerifyRequest(body: unknown): ParseResult {
  if (typeof body !== "object" || body === null) return fail("Body must be a JSON object.");
  const { transcript, frames, scenario } = body as Record<string, unknown>;

  if (typeof transcript !== "string") return fail("transcript must be a string.");
  if (transcript.length > MAX_TRANSCRIPT_CHARS) return fail("transcript is too long.");

  if (!Array.isArray(frames)) return fail("frames must be an array.");
  if (frames.length > MAX_FRAMES) return fail(`At most ${MAX_FRAMES} frames are allowed.`);
  for (const frame of frames) {
    if (typeof frame !== "string" || !frame.startsWith(FRAME_PREFIX)) return fail("Each frame must be a JPEG data URL.");
    if (frame.length > MAX_FRAME_CHARS) return fail("A frame is too large.");
    if (!BASE64.test(frame.slice(FRAME_PREFIX.length))) return fail("Each frame must be a JPEG data URL.");
  }

  const cleanTranscript = transcript.trim();
  if (!cleanTranscript && frames.length === 0) return fail("Send a transcript or at least one frame.");

  const safeScenario: Scenario = SCENARIOS.includes(scenario as Scenario) ? (scenario as Scenario) : "live";
  return { ok: true, value: { transcript: cleanTranscript, frames: frames as string[], scenario: safeScenario } };
}

/**
 * The caller's IP, used only as the rate-limit key. On Vercel `x-real-ip` is set by the platform
 * and `x-forwarded-for` is overwritten, so clients cannot pick their own key.
 */
export function clientKey(headers: Headers): string {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/**
 * Sliding-window limiter per client, enough to stop casual draining of a public demo's AI quota.
 * Memory is bounded: each client keeps at most `limit + 1` timestamps, and idle clients are
 * forgotten once more than `maxClients` are tracked.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxClients: number;

  constructor(limit = 15, windowMs = 60_000, maxClients = 5_000) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxClients = maxClients;
  }

  /** Number of clients currently tracked. */
  get size(): number {
    return this.hits.size;
  }

  /** Records a request and returns true when the client is over the limit. */
  isLimited(key: string, now = Date.now()): boolean {
    if (this.hits.size >= this.maxClients) this.forgetIdle(now);
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    recent.push(now);
    this.hits.set(key, recent.slice(-(this.limit + 1)));
    return recent.length > this.limit;
  }

  private forgetIdle(now: number) {
    for (const [key, times] of this.hits) {
      if (now - times[times.length - 1] >= this.windowMs) this.hits.delete(key);
    }
  }
}
