/**
 * Gemini API keys from several Google Cloud projects, so one project's free-tier
 * quota running out does not stop the app. Set GEMINI_API_KEYS="key1,key2,key3";
 * GEMINI_API_KEY is also accepted, as one key or a comma-separated list.
 */
export function parseApiKeys(env: Record<string, string | undefined>): string[] {
  // Either variable may hold one key or a comma-separated list.
  const all = [env.GEMINI_API_KEYS ?? "", env.GEMINI_API_KEY ?? ""]
    .flatMap((v) => v.split(","))
    .map((k) => k.trim())
    .filter(Boolean);
  return [...new Set(all)];
}

let cursor = 0;

/** Returns the keys starting from a different one each call (round-robin), so load is spread across projects. */
export function keysInRotation(keys: string[]): string[] {
  if (keys.length === 0) return [];
  const start = cursor++ % keys.length;
  return [...keys.slice(start), ...keys.slice(0, start)];
}

/** True when the error means "this project is out of quota" — worth retrying with another key. */
export function isQuotaError(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  if (status === 429) return true;
  const message = err instanceof Error ? err.message : String(err);
  return /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(message);
}
