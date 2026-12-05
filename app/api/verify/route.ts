import { parseApiKeys } from "@/lib/apiKeys";
import { analyzeWithGemini, mergeVerdicts } from "@/lib/gemini";
import { rulesVerdict } from "@/lib/redFlags";
import { isRateLimited, MAX_BODY_BYTES, parseVerifyRequest } from "@/lib/validate";

export const maxDuration = 30;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return json({ error: "Request too large." }, 413);
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (isRateLimited(ip)) return json({ error: "Too many checks. Please wait a minute." }, 429);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  const parsed = parseVerifyRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  // Rules always run first, so the person still gets protected if the AI is unavailable.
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
