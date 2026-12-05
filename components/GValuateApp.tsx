"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  captureFrame,
  createListener,
  playClip,
  speechRecognitionSupported,
  stopSpeaking,
  wait,
} from "@/lib/browser";
import { drawCaller, type CallerState } from "@/lib/drawCaller";
import { CHALLENGE_AUDIO, CHALLENGE_TEXT, FAMILY_CALL, LIVE_SCAMMER_LINES, SCAM_CALL } from "@/lib/demoScripts";
import { rulesVerdict } from "@/lib/redFlags";
import type { Scenario, Verdict } from "@/lib/types";
import VerdictScreen from "./VerdictScreen";

type Mode = "demo-scam" | "demo-safe" | "live-camera" | "live-screen";
type Phase = "incoming" | "oncall" | "checking" | "verdict";

const MODES: { id: Mode; label: string }[] = [
  { id: "demo-scam", label: "Demo: Fake CBI call" },
  { id: "demo-safe", label: "Demo: Real family call" },
  { id: "live-camera", label: "Live: Camera" },
  { id: "live-screen", label: "Live: Share screen" },
];

const noopSubscribe = () => () => {};

/** Pre-generated Gemini TTS clip for each kind of verdict (the on-screen text stays detailed). */
function verdictClip(v: Verdict): string {
  if (v.isScam) return v.headline.includes("POLICE") ? "/audio/verdict-police.m4a" : "/audio/verdict-scam.m4a";
  return v.riskLevel === "medium" ? "/audio/verdict-caution.m4a" : "/audio/verdict-clear.m4a";
}

/** Browser-voice fallback if a clip cannot play. */
function verdictSpeech(v: Verdict): string {
  return v.isScam
    ? `${v.headline} Do not send any money. Do not share any OTP. Call 1930 for help.`
    : `${v.headline} ${v.plainEnglishReason}`;
}

export default function GValuateApp() {
  const [mode, setMode] = useState<Mode>("demo-scam");
  const [phase, setPhase] = useState<Phase>("incoming");
  const [transcript, setTranscript] = useState("");
  const [caption, setCaption] = useState("");
  const [status, setStatus] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const listenerRef = useRef<ReturnType<typeof createListener>>(null);
  const runRef = useRef(0);
  const transcriptRef = useRef("");
  const callerRef = useRef<CallerState>({ kind: "officer", talking: false, glitch: false, waving: false });

  const isDemo = mode === "demo-scam" || mode === "demo-safe";
  const script = mode === "demo-safe" ? FAMILY_CALL : SCAM_CALL;

  const canListen = useSyncExternalStore(noopSubscribe, speechRecognitionSupported, () => true);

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
    setStatus("");
    setVerdict(null);
    setError("");
  }, [stopEverything]);

  useEffect(() => stopEverything, [stopEverything]);

  // Demo-mode video: animate the simulated caller on a canvas.
  useEffect(() => {
    if (!isDemo) return;
    callerRef.current.kind = script.kind;
    let frame = 0;
    const loop = (t: number) => {
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) drawCaller(ctx, ctx.canvas.width, ctx.canvas.height, t, callerRef.current);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [isDemo, script.kind]);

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
    } catch {
      setError(
        mode === "live-screen"
          ? "Screen sharing was blocked or is not supported here. Try Chrome on a laptop, or use Live: Camera."
          : "Camera access was blocked. Please allow the camera, or use a Demo call.",
      );
    }
  }

  async function runCheck() {
    const run = ++runRef.current; // also stops the demo script mid-sentence
    stopSpeaking();
    listenerRef.current?.stop(); // don't transcribe our own challenge
    setPhase("checking");
    setError("");
    setStatus("Asking the caller to prove they are real…");
    setCaption(CHALLENGE_TEXT);
    callerRef.current.talking = false;
    await playClip(CHALLENGE_AUDIO, CHALLENGE_TEXT, "app", 1.15);
    if (run !== runRef.current) return;

    setStatus("Watching and listening to the caller…");
    const frames: string[] = [];

    if (isDemo) {
      const officer = script.kind === "officer";
      callerRef.current.glitch = officer;
      callerRef.current.waving = !officer;
      const grab = (async () => {
        for (let i = 0; i < 3; i++) {
          await wait(900);
          const f = canvasRef.current && captureFrame(canvasRef.current);
          if (f) frames.push(f);
        }
      })();
      for (const [i, line] of script.replyToCheck.entries()) {
        await sayAsCaller(line, `/audio/${script.audioPrefix}-reply-${i}.m4a`, run);
      }
      await grab;
      callerRef.current.glitch = false;
      callerRef.current.waving = false;
    } else {
      startListening();
      for (let i = 0; i < 3; i++) {
        await wait(1500);
        const f = videoRef.current && captureFrame(videoRef.current);
        if (f) frames.push(f);
      }
      await wait(3500);
      listenerRef.current?.stop();
    }
    if (run !== runRef.current) return;

    setStatus("Checking the call with Fraud Shield AI…");
    const scenario: Scenario = isDemo ? mode : "live";
    let result: Verdict;
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: transcriptRef.current, frames, scenario }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
      result = await res.json();
    } catch (e) {
      console.error(e);
      result = rulesVerdict(transcriptRef.current); // offline fallback keeps the person protected
    }
    if (run !== runRef.current) return;

    setVerdict(result);
    setPhase("verdict");
    setCaption("");
    await playClip(verdictClip(result), verdictSpeech(result), "app");
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              G-valuate <span className="text-amber-400">Fraud Shield</span>
            </h1>
            <p className="text-sm text-slate-400">Breaks the &ldquo;digital arrest&rdquo; video-call scam while it is happening.</p>
          </div>
          <nav aria-label="Choose demo or live mode" className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => switchMode(m.id)}
                aria-pressed={mode === m.id}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                  mode === m.id
                    ? "border-amber-400 bg-amber-400 text-slate-950"
                    : "border-slate-700 text-slate-300 hover:border-slate-500"
                }`}
              >
                {m.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 py-6 lg:grid-cols-[400px_1fr]">
        {/* Phone frame */}
        <section
          aria-label="Phone screen"
          className="relative mx-auto h-[780px] max-h-[88vh] w-full max-w-[400px] overflow-hidden rounded-[2.5rem] border-[10px] border-slate-800 bg-black shadow-2xl"
        >
          {isDemo ? (
            <canvas ref={canvasRef} width={360} height={720} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
          )}

          {phase !== "verdict" && (
            <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent p-4">
              <p className="text-lg font-semibold">{isDemo ? script.callerName : "Call being watched"}</p>
              <p className="text-sm text-slate-300">
                {isDemo ? script.callerSubtitle : canListen ? "Camera + microphone listening" : "Camera on"}
              </p>
            </div>
          )}

          {phase === "incoming" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-black/75 p-6 text-center backdrop-blur-sm">
              {isDemo ? (
                <>
                  <p className="text-sm uppercase tracking-widest text-slate-400">Incoming video call</p>
                  <p className="text-3xl font-bold">{script.callerName}</p>
                  <p className="text-slate-300">{script.callerSubtitle}</p>
                  <div className="mt-6 flex gap-10">
                    <button
                      onClick={reset}
                      className="h-20 w-20 rounded-full bg-red-600 text-sm font-bold"
                      aria-label="Decline call"
                    >
                      Decline
                    </button>
                    <button
                      onClick={answerDemoCall}
                      className="h-20 w-20 animate-pulse rounded-full bg-green-600 text-sm font-bold"
                      aria-label="Answer call"
                    >
                      Answer
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">Turn your sound on. This is a simulated call.</p>
                </>
              ) : (
                <>
                  <p className="text-2xl font-bold">
                    {mode === "live-screen" ? "Share the window with the video call" : "Point this camera at the phone call"}
                  </p>
                  <p className="text-slate-300">
                    Put the call on speaker. Fraud Shield will watch the caller and listen to what they say.
                  </p>
                  <button
                    onClick={startLive}
                    className="w-full rounded-2xl bg-amber-400 px-6 py-5 text-xl font-extrabold text-slate-950"
                  >
                    {mode === "live-screen" ? "SHARE SCREEN" : "START CAMERA"}
                  </button>
                </>
              )}
              {error && (
                <p role="alert" className="rounded-lg bg-red-900/70 p-3 text-sm">
                  {error}
                </p>
              )}
            </div>
          )}

          {(phase === "oncall" || phase === "checking") && (
            <div className="absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black via-black/85 to-transparent p-4 pt-16">
              {caption && (
                <p className="rounded-xl bg-black/70 p-3 text-lg leading-snug" aria-live="polite">
                  {caption}
                </p>
              )}
              {phase === "oncall" ? (
                <button
                  onClick={runCheck}
                  className="w-full rounded-3xl bg-yellow-300 px-4 py-6 text-2xl font-black leading-tight text-slate-950 shadow-lg ring-4 ring-yellow-100 focus:outline-none focus-visible:ring-8"
                >
                  IS THIS CALL REAL?
                  <span className="block text-xl">CHECK NOW</span>
                </button>
              ) : (
                <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-2xl bg-slate-900 p-4">
                  <span className="h-6 w-6 shrink-0 animate-spin rounded-full border-4 border-amber-400 border-t-transparent" />
                  <span className="text-lg font-semibold">{status}</span>
                </div>
              )}
            </div>
          )}

          {phase === "verdict" && verdict && (
            <VerdictScreen verdict={verdict} transcript={transcript} onRestart={reset} />
          )}
        </section>

        {/* Presenter / helper panel */}
        <aside className="space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-2 text-lg font-bold text-amber-400">How it works</h2>
            <ol className="list-decimal space-y-1 pl-5 text-slate-300">
              {isDemo ? (
                <>
                  <li>Press <b>Answer</b> and listen to the caller.</li>
                  <li>Press the yellow <b>IS THIS CALL REAL? CHECK NOW</b> button.</li>
                  <li>Fraud Shield challenges the caller out loud, watches the face and listens to the reply.</li>
                  <li>Gemini AI and safety rules give a plain-English verdict with rescue actions.</li>
                </>
              ) : (
                <>
                  <li>
                    {mode === "live-screen"
                      ? "Open a video call in another window (for example WhatsApp Web) and share it."
                      : "Point this device's camera at the phone showing the video call, with the call on speaker."}
                  </li>
                  <li>Let the caller talk. Their words appear in the transcript below.</li>
                  <li>Press <b>CHECK NOW</b>. Fraud Shield asks the caller to wave a hand and give a call-back number.</li>
                  <li>A scammer refuses and threatens. Fraud Shield tells you to hang up and helps you report.</li>
                </>
              )}
            </ol>
          </div>

          {!isDemo && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="mb-2 text-lg font-bold">Try it: read these lines as the scammer</h2>
              <ul className="space-y-1 text-slate-300">
                {LIVE_SCAMMER_LINES.map((l) => (
                  <li key={l}>&ldquo;{l}&rdquo;</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <label htmlFor="transcript" className="mb-2 block text-lg font-bold">
              What the caller said
            </label>
            {!isDemo && !canListen && (
              <p className="mb-2 text-sm text-amber-300">
                Voice listening needs Chrome or Edge. You can type what the caller is saying instead.
              </p>
            )}
            <textarea
              id="transcript"
              value={transcript}
              readOnly={isDemo}
              onChange={(e) => setTranscriptText(e.target.value)}
              placeholder={isDemo ? "The call transcript will appear here." : "Listening… or type the caller's words here."}
              className="h-48 w-full resize-none rounded-xl border border-slate-700 bg-slate-950 p-3 text-slate-200"
            />
          </div>

          <p className="text-sm text-slate-500">
            Real Indian police, CBI and courts never arrest anyone on a video call. If in doubt, hang up and call{" "}
            <a href="tel:1930" className="font-semibold text-amber-400 underline">
              1930
            </a>
            .
          </p>
        </aside>
      </main>
    </div>
  );
}
