import { parseApiKeys } from "@/lib/apiKeys";
import { analyzeWithGemini } from "@/lib/gemini";
import { rulesVerdict } from "@/lib/redFlags";
import { clientKey, MAX_BODY_BYTES, parseVerifyRequest, RateLimiter } from "@/lib/validate";
import { mergeVerdicts } from "@/lib/verdict";

export const maxDuration = 30;

const limiter = new RateLimiter();

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * POST /api/verify: checks one call.
 * Body: { transcript: string, frames: JPEG data URLs (at most 3), scenario }.
 * Always answers with a Verdict: the safety rules run first and the AI can only make the result stricter.
 */
export async function POST(req: Request) {
  // Requiring JSON forces a CORS preflight, so other websites cannot spend this app's AI quota.
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Content-Type must be application/json." }, 415);
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return json({ error: "Request too large." }, 413);
  }
  if (limiter.isLimited(clientKey(req.headers))) {
    return json({ error: "Too many checks. Please wait a minute." }, 429);
  }

  // Check the real size too: a chunked upload has no Content-Length.
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength > MAX_BODY_BYTES) return json({ error: "Request too large." }, 413);

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  const parsed = parseVerifyRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  // Rules always run first, so the person is still protected if the AI is unavailable.
  const rules = rulesVerdict(parsed.value.transcript);

  const apiKeys = parseApiKeys(process.env);
  if (apiKeys.length === 0) return json(rules);

  try {
    const ai = await analyzeWithGemini(parsed.value, apiKeys);
    return json(mergeVerdicts(rules, ai));
  } catch (err) {
    console.error("Gemini analysis failed, using rules only:", err instanceof Error ? err.message : err);
    return json(rules);
  }
}
