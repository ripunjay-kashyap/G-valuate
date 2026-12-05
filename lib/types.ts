export type RiskLevel = "high" | "medium" | "low";

export type LivenessResult = "passed" | "refused" | "suspicious" | "unclear";

export type Scenario = "demo-scam" | "demo-safe" | "live";

export interface RedFlag {
  label: string;
  quote: string;
}

export interface VerifyRequest {
  transcript: string;
  frames: string[];
  scenario: Scenario;
}

export interface Verdict {
  isScam: boolean;
  riskLevel: RiskLevel;
  headline: string;
  plainEnglishReason: string;
  redFlags: RedFlag[];
  claimedIdentity: string;
  livenessResult: LivenessResult;
  analyzedBy: "gemini+rules" | "rules";
}
