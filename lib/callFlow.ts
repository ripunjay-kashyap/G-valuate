import type { Verdict } from "./types";

/** Pure helpers for the call screen, kept out of the React component so they can be unit-tested. */

export type Mode = "demo-scam" | "demo-safe" | "live-voice" | "live-camera" | "live-screen";
export type LiveMode = Exclude<Mode, "demo-scam" | "demo-safe">;
export type Phase = "incoming" | "oncall" | "checking" | "verdict";

export const MODES: readonly { id: Mode; label: string }[] = [
  { id: "demo-scam", label: "Scam demo" },
  { id: "demo-safe", label: "Family demo" },
  { id: "live-voice", label: "Voice" },
  { id: "live-camera", label: "Camera" },
  { id: "live-screen", label: "Screen" },
];

export const isDemoMode = (mode: Mode): mode is "demo-scam" | "demo-safe" =>
  mode === "demo-scam" || mode === "demo-safe";

export const CHECK_STEPS = [
  "Asking the caller to prove they are real",
  "Watching and listening to the reply",
  "Deciding if the call is safe",
] as const;

/** Spoken into a voice-only call, where there is no face to check. */
export const VOICE_CHALLENGE_TEXT =
  "Fraud Shield is checking this call. If you are a real officer, tell us your name, your police station, and a landline number we can call you back on.";

/** Call timer text (mm:ss), like the phone's own call screen. */
export function formatCallTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Outer size of the phone frame: a 360x780 screen plus the bezel. */
export const PHONE_W = 388;
export const PHONE_H = 808;

/**
 * Zoom for the phone so it fits the window, keeping text and the caller in proportion.
 * From 768px wide the phone gets the left 40% column of the 1152px layout (minus padding and gap).
 */
export function phoneScaleFor(innerWidth: number, innerHeight: number): number {
  const byHeight = (innerHeight - 92) / PHONE_H;
  const column = (Math.min(innerWidth, 1152) - 40 - 32) * 0.4;
  const byWidth = (innerWidth >= 768 ? column : innerWidth - 24) / PHONE_W;
  return Math.round(Math.max(0.4, Math.min(1.2, byHeight, byWidth)) * 100) / 100;
}

/** Pre-recorded voice clip for each kind of verdict (the screen shows the full detail). */
export function verdictClip(v: Verdict): string {
  if (v.isScam) return v.headline.includes("POLICE") ? "/audio/verdict-police.m4a" : "/audio/verdict-scam.m4a";
  return v.riskLevel === "medium" ? "/audio/verdict-caution.m4a" : "/audio/verdict-clear.m4a";
}

/** What the browser voice says if the clip cannot play. */
export function verdictSpeech(v: Verdict): string {
  return v.isScam
    ? `${v.headline} Do not send any money. Do not share any OTP. Call 1930 for help.`
    : `${v.headline} ${v.plainEnglishReason}`;
}

/** Transcript lines shown as chat bubbles: no "Caller:" label, no blank lines. */
export function transcriptLines(transcript: string): string[] {
  return transcript
    .split("\n")
    .map((line) => line.replace(/^\s*Caller:\s*/, "").trim())
    .filter(Boolean);
}
