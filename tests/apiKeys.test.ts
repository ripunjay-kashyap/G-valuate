import { describe, expect, it } from "vitest";
import { isQuotaError, keysInRotation, parseApiKeys } from "../lib/apiKeys";

describe("parseApiKeys", () => {
  it("merges GEMINI_API_KEYS and GEMINI_API_KEY, trimming and de-duplicating", () => {
    expect(parseApiKeys({ GEMINI_API_KEYS: " a, b ,,c", GEMINI_API_KEY: "b" })).toEqual(["a", "b", "c"]);
  });
  it("accepts a comma-separated list in GEMINI_API_KEY too", () => {
    expect(parseApiKeys({ GEMINI_API_KEY: "a,b, c" })).toEqual(["a", "b", "c"]);
  });
  it("works with only the single key", () => {
    expect(parseApiKeys({ GEMINI_API_KEY: "x" })).toEqual(["x"]);
  });
  it("returns nothing when no keys are set", () => {
    expect(parseApiKeys({})).toEqual([]);
  });
});

describe("keysInRotation", () => {
  it("starts from a different key on each call and keeps every key", () => {
    const keys = ["a", "b", "c"];
    const starts = [0, 1, 2, 3].map(() => keysInRotation(keys)[0]);
    expect(new Set(starts).size).toBe(3);
    expect([...keysInRotation(keys)].sort()).toEqual(keys);
  });
  it("handles no keys", () => {
    expect(keysInRotation([])).toEqual([]);
  });
});

describe("isQuotaError", () => {
  it("detects 429 / quota errors", () => {
    expect(isQuotaError(Object.assign(new Error("x"), { status: 429 }))).toBe(true);
    expect(isQuotaError(new Error('{"code":429,"status":"RESOURCE_EXHAUSTED"}'))).toBe(true);
  });
  it("does not treat timeouts as quota errors", () => {
    expect(isQuotaError(new Error('{"code":504,"status":"DEADLINE_EXCEEDED"}'))).toBe(false);
  });
});
