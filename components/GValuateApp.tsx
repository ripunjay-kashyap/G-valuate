"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  captureFrame,
  createListener,
  playClip,
  speak,
  speechRecognitionSupported,
  stopSpeaking,
  wait,
} from "@/lib/browser";
import {
  formatCallTimer,
  isDemoMode,
  MODES,
  phoneScaleFor,
  verdictClip,
  verdictSpeech,
  VOICE_CHALLENGE_TEXT,
  type Mode,
  type Phase,
} from "@/lib/callFlow";
import { CHALLENGE_AUDIO, CHALLENGE_TEXT, FAMILY_CALL, SCAM_CALL } from "@/lib/demoScripts";
import { drawCaller, type CallerState } from "@/lib/drawCaller";
import { rulesVerdict } from "@/lib/redFlags";
import type { Scenario, Verdict } from "@/lib/types";
import CallControls from "./CallControls";
import { PhoneIcon } from "./Icons";
import IncomingCall from "./IncomingCall";
import PhoneFrame from "./PhoneFrame";
import SidePanel from "./SidePanel";
import VerdictScreen from "./VerdictScreen";

/** Longest wait for the server before the on-device safety rules answer instead. */
const VERIFY_TIMEOUT_MS = 25_000;

// Browser state is read through useSyncExternalStore, so the server render and hydration agree.
const noopSubscribe = () => () => {};
const subscribeResize = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};
const phoneScale = () => phoneScaleFor(window.innerWidth, window.innerHeight);
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

/**
 * The check is a small state machine: incoming → oncall (caller talks) → checking
 * (challenge, capture, verify) → verdict. `runRef` is bumped whenever the flow is cancelled,
 * so async steps that are still running notice and stop.
 */
export default function GValuateApp() {
  const [mode, setMode] = useState<Mode>("demo-scam");
  const [phase, setPhase] = useState<Phase>("incoming");
  const [transcript, setTranscript] = useState("");
  const [caption, setCaption] = useState("");
  const [step, setStep] = useState(0);
  const [callStart, setCallStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const listenerRef = useRef<ReturnType<typeof createListener>>(null);
  const runRef = useRef(0);
  const transcriptRef = useRef("");
  const callerRef = useRef<CallerState>({ kind: "officer", talking: false, glitch: false, waving: false });

  const isDemo = isDemoMode(mode);
  const script = mode === "demo-safe" ? FAMILY_CALL : SCAM_CALL;

  const canListen = useSyncExternalStore(noopSubscribe, speechRecognitionSupported, () => true);
  const scale = useSyncExternalStore(subscribeResize, phoneScale, () => 1);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);

  const setTranscriptText = (text: string) => {
    transcriptRef.current = text;
    setTranscript(text);
  };
  const appendLine = (line: string) => {
    setTranscriptText(transcriptRef.current ? `${transcriptRef.current}\n${line}` : line);
  };

  const stopEverything = useCallback(() => {
    runRef.current++;
    stopSpeaking();
    listenerRef.current?.stop();
    listenerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    callerRef.current = { ...callerRef.current, talking: false, glitch: false, waving: false };
  }, []);

  const reset = useCallback(() => {
    stopEverything();
    setPhase("incoming");
    setTranscriptText("");
    setCaption("");
    setStep(0);
    setCallStart(null);
    setVerdict(null);
    setError("");
  }, [stopEverything]);

  useEffect(() => stopEverything, [stopEverything]);

  // Call timer, like the phone's own call screen.
  useEffect(() => {
    if (callStart === null || phase === "verdict") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [callStart, phase]);

  // Demo-mode video: animate the simulated caller. Paused while the verdict covers the screen.
  const animateCaller = isDemo && phase !== "verdict";
  useEffect(() => {
    if (!animateCaller) return;
    callerRef.current.kind = script.kind;
    callerRef.current.calm = reducedMotion;
    let frame = 0;
    const loop = (t: number) => {
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) drawCaller(ctx, ctx.canvas.width, ctx.canvas.height, t, callerRef.current);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [animateCaller, script.kind, reducedMotion]);

  function switchMode(next: Mode) {
    reset();
    setMode(next);
  }

  async function sayAsCaller(line: string, clip: string, run: number) {
    if (run !== runRef.current) return;
    callerRef.current.talking = true;
    setCaption(line);
    appendLine(`Caller: ${line}`);
    await playClip(clip, line, script.kind);
    callerRef.current.talking = false;
    await wait(250);
  }

  async function answerDemoCall() {
    setPhase("oncall");
    setCallStart(Date.now());
    const run = runRef.current;
    for (const [i, line] of script.opening.entries()) {
      if (run !== runRef.current) return;
      await sayAsCaller(line, `/audio/${script.audioPrefix}-${i}.m4a`, run);
    }
  }

  function startListening() {
    if (!speechRecognitionSupported()) return;
    listenerRef.current ??= createListener(
      (text) => text && appendLine(text),
      (interim) => setCaption(interim),
    );
    listenerRef.current?.start();
  }

  async function startLive() {
    setError("");
    if (mode === "live-voice") {
      // Voice call on speaker next to this device: only the microphone is needed (speech recognition asks for it).
      if (!canListen) setError("Voice listening needs Chrome or Edge. You can still type what the caller says.");
      startListening();
      setPhase("oncall");
      setCallStart(Date.now());
      return;
    }
    try {
      const stream =
        mode === "live-screen"
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      startListening();
      setPhase("oncall");
      setCallStart(Date.now());
    } catch {
      setError(
        mode === "live-screen"
          ? "Screen sharing was blocked or is not supported here. Try Chrome on a laptop, or use Live: Camera."
          : "Camera access was blocked. Please allow the camera, or use a Demo call.",
      );
    }
  }

  /** Demo: the simulated caller answers the challenge while 3 frames are captured from the canvas. */
  async function captureDemoReply(run: number): Promise<string[]> {
    const frames: string[] = [];
    const officer = script.kind === "officer";
    callerRef.current.glitch = officer;
    callerRef.current.waving = !officer;
    const grab = (async () => {
      for (let i = 0; i < 3; i++) {
        await wait(900);
        const frame = canvasRef.current && captureFrame(canvasRef.current);
        if (frame) frames.push(frame);
      }
    })();
    for (const [i, line] of script.replyToCheck.entries()) {
      await sayAsCaller(line, `/audio/${script.audioPrefix}-reply-${i}.m4a`, run);
    }
    await grab;
    callerRef.current.glitch = false;
    callerRef.current.waving = false;
    return frames;
  }

  /** Live: listen to the real caller's reply and capture 3 frames (none for a voice-only call). */
  async function captureLiveReply(voiceOnly: boolean): Promise<string[]> {
    const frames: string[] = [];
    startListening();
    for (let i = 0; i < 3; i++) {
      await wait(1500);
      const frame = !voiceOnly && videoRef.current && captureFrame(videoRef.current);
      if (frame) frames.push(frame);
    }
    await wait(voiceOnly ? 4500 : 3500);
    listenerRef.current?.stop();
    return frames;
  }

  /** Asks the server for a verdict; if it fails or is too slow, the on-device rules answer. */
  async function verify(frames: string[]): Promise<Verdict> {
    const scenario: Scenario = isDemoMode(mode) ? mode : "live";
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: transcriptRef.current, frames, scenario }),
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
      return (await res.json()) as Verdict;
    } catch (e) {
      console.error(e);
      return rulesVerdict(transcriptRef.current); // offline fallback keeps the person protected
    }
  }

  async function runCheck() {
    const run = ++runRef.current; // also stops the demo script mid-sentence
    stopSpeaking();
    listenerRef.current?.stop(); // don't transcribe our own challenge
    setPhase("checking");
    setError("");
    setStep(0);
    const voiceOnly = mode === "live-voice";
    setCaption(voiceOnly ? VOICE_CHALLENGE_TEXT : CHALLENGE_TEXT);
    callerRef.current.talking = false;
    if (voiceOnly) await speak(VOICE_CHALLENGE_TEXT, "app");
    else await playClip(CHALLENGE_AUDIO, CHALLENGE_TEXT, "app", 1.15);
    if (run !== runRef.current) return;

    setStep(1);
    const frames = isDemo ? await captureDemoReply(run) : await captureLiveReply(voiceOnly);
    if (run !== runRef.current) return;

    setStep(2);
    const result = await verify(frames);
    if (run !== runRef.current) return;

    setVerdict(result);
    setPhase("verdict");
    setCaption("");
    await playClip(verdictClip(result), verdictSpeech(result), "app");
  }

  const elapsed = callStart && now ? Math.max(0, Math.floor((now - callStart) / 1000)) : 0;
  const onCall = phase === "oncall" || phase === "checking";
  const callTitle = isDemo
    ? script.callerName
    : mode === "live-voice"
      ? "Phone call on speaker"
      : canListen
        ? "Camera and mic on"
        : "Camera on";

  return (
    <div className="min-h-screen bg-[#f2f2f7] text-[#1c1c1e]">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 pt-4 pb-1">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG, nothing to optimise */}
          <img src="/logo.svg" alt="" width={48} height={48} className="h-12 w-12 rounded-[14px] shadow-md" />
          <div>
            <h1 className="text-[22px] font-bold leading-tight tracking-tight">G-valuate</h1>
            <p className="text-[15px] text-[#6e6e73]">Fraud Shield for &ldquo;digital arrest&rdquo; video calls</p>
          </div>
        </div>
        <div role="group" aria-label="Choose demo or live mode" className="flex rounded-[10px] bg-[#e3e3e8] p-[3px]">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => switchMode(m.id)}
              aria-pressed={mode === m.id}
              className={`rounded-[8px] px-3.5 py-1.5 text-[14px] font-medium transition-all ${
                mode === m.id ? "bg-white text-[#1c1c1e] shadow-sm" : "text-[#3a3a3c] hover:text-black"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-5 pt-3 pb-5 md:grid-cols-[2fr_3fr] md:items-start">
        <PhoneFrame
          scale={scale}
          background={
            <>
              {isDemo ? (
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={780}
                  role="img"
                  aria-label={`Simulated video call from ${script.callerName}`}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  aria-label="Live view of the call being checked"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              {mode === "live-voice" && phase !== "incoming" && <VoiceCallScreen />}
            </>
          }
        >
          {phase === "incoming" && (
            <IncomingCall
              mode={mode}
              script={script}
              error={error}
              onAccept={answerDemoCall}
              onDecline={reset}
              onStartLive={startLive}
            />
          )}
          {onCall && (
            <CallControls
              title={callTitle}
              timer={formatCallTimer(elapsed)}
              caption={caption}
              checking={phase === "checking"}
              step={step}
              onEnd={reset}
              onCheck={runCheck}
            />
          )}
          {phase === "verdict" && verdict && <VerdictScreen verdict={verdict} transcript={transcript} onRestart={reset} />}
        </PhoneFrame>

        <SidePanel
          mode={mode}
          live={onCall}
          transcript={transcript}
          canListen={canListen}
          onTranscriptChange={setTranscriptText}
        />
      </main>
    </div>
  );
}

/** Voice mode has no video: show that the app is listening to the call on speaker. */
function VoiceCallScreen() {
  return (
    <div className="absolute inset-0 flex flex-col items-center bg-gradient-to-b from-[#1c2b4a] to-[#0b1020] pt-36">
      <span aria-hidden="true" className="relative grid h-28 w-28 place-items-center rounded-full bg-[#0a84ff]/25">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#0a84ff]/20" />
        <PhoneIcon size={44} />
      </span>
      <p className="mt-6 text-[20px] font-semibold">Listening to the call</p>
      <p className="mt-1 text-[14px] text-white/70">Keep the phone on speaker, close by</p>
    </div>
  );
}
