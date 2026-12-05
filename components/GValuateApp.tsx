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
import { drawCaller, type CallerState } from "@/lib/drawCaller";
import { CHALLENGE_AUDIO, CHALLENGE_TEXT, FAMILY_CALL, LIVE_SCAMMER_LINES, SCAM_CALL } from "@/lib/demoScripts";
import { rulesVerdict } from "@/lib/redFlags";
import type { Scenario, Verdict } from "@/lib/types";
import { CheckIcon, PhoneDownIcon, PhoneIcon, ShieldIcon, VideoIcon } from "./Icons";
import VerdictScreen from "./VerdictScreen";

type Mode = "demo-scam" | "demo-safe" | "live-voice" | "live-camera" | "live-screen";
type Phase = "incoming" | "oncall" | "checking" | "verdict";

const MODES: { id: Mode; label: string }[] = [
  { id: "demo-scam", label: "Scam demo" },
  { id: "demo-safe", label: "Family demo" },
  { id: "live-voice", label: "Voice" },
  { id: "live-camera", label: "Camera" },
  { id: "live-screen", label: "Screen" },
];

const noopSubscribe = () => () => {};
const VOICE_CHALLENGE_TEXT =
  "Fraud Shield is checking this call. If you are a real officer, tell us your name, your police station, and a landline number we can call you back on.";
// The phone is laid out at a real iPhone size (360x780 screen) and scaled as a whole to fit the window,
// so text and the caller keep their proportions on any screen.
const PHONE_W = 388, PHONE_H = 808;
const subscribeResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
const phoneScale = () => {
  const byHeight = (window.innerHeight - 92) / PHONE_H;
  // From 768px the phone gets the left 40% column of the 1152px-wide layout (minus padding and gap).
  const column = (Math.min(window.innerWidth, 1152) - 40 - 32) * 0.4;
  const byWidth = (window.innerWidth >= 768 ? column : window.innerWidth - 24) / PHONE_W;
  return Math.round(Math.max(0.4, Math.min(1.2, byHeight, byWidth)) * 100) / 100;
};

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
  const [step, setStep] = useState(0);
  const [callStart, setCallStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [error, setError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const listenerRef = useRef<ReturnType<typeof createListener>>(null);
  const runRef = useRef(0);
  const transcriptRef = useRef("");
  const callerRef = useRef<CallerState>({ kind: "officer", talking: false, glitch: false, waving: false });

  const isDemo = mode === "demo-scam" || mode === "demo-safe";
  const script = mode === "demo-safe" ? FAMILY_CALL : SCAM_CALL;

  const canListen = useSyncExternalStore(noopSubscribe, speechRecognitionSupported, () => true);
  const scale = useSyncExternalStore(subscribeResize, phoneScale, () => 1);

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

  // Keep the newest caller line in view inside the transcript box (never scrolls the page).
  useEffect(() => {
    const el = linesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript]);

  // Call timer, like the phone's own call screen.
  useEffect(() => {
    if (callStart === null || phase === "verdict") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [callStart, phase]);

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
      // Voice call on speaker next to this device: we only need the microphone (speech recognition asks for it).
      if (!canListen) {
        setError("Voice listening needs Chrome or Edge. You can still type what the caller says.");
      }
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
        const f = !voiceOnly && videoRef.current && captureFrame(videoRef.current);
        if (f) frames.push(f);
      }
      await wait(voiceOnly ? 4500 : 3500);
      listenerRef.current?.stop();
    }
    if (run !== runRef.current) return;

    setStep(2);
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

  const elapsed = callStart && now ? Math.max(0, Math.floor((now - callStart) / 1000)) : 0;
  const timer = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;
  const lines = transcript
    .split("\n")
    .map((l) => l.replace(/^Caller:\s*/, "").trim())
    .filter(Boolean);
  const STEPS = ["Asking the caller to prove they are real", "Watching and listening to the reply", "Checking with Gemini AI"];

  return (
    <div className="min-h-screen bg-[#f2f2f7] text-[#1c1c1e]">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 pt-4 pb-1">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-[14px] bg-gradient-to-b from-[#0a84ff] to-[#0040dd] text-white shadow-md">
            <ShieldIcon size={26} />
          </div>
          <div>
            <h1 className="text-[22px] font-bold leading-tight tracking-tight">G-valuate</h1>
            <p className="text-[15px] text-[#6e6e73]">Fraud Shield for &ldquo;digital arrest&rdquo; video calls</p>
          </div>
        </div>
        <nav aria-label="Choose demo or live mode" className="flex rounded-[10px] bg-[#e3e3e8] p-[3px]">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => switchMode(m.id)}
              aria-pressed={mode === m.id}
              className={`rounded-[8px] px-3.5 py-1.5 text-[14px] font-medium transition-all ${
                mode === m.id ? "bg-white text-[#1c1c1e] shadow-sm" : "text-[#3a3a3c] hover:text-black"
              }`}
            >
              {m.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-5 pt-3 pb-5 md:grid-cols-[2fr_3fr] md:items-start">
        {/* iPhone */}
        <section aria-label="Phone screen" className="mx-auto md:sticky md:top-3" style={{ zoom: scale }}>
          <div className="rounded-[3.4rem] bg-[#3a3a3c] p-[3px] shadow-[0_30px_60px_-15px_rgba(0,0,0,0.35)]">
            <div className="rounded-[3.25rem] bg-black p-[11px]">
              <div className="relative h-[780px] w-[360px] overflow-hidden rounded-[2.6rem] bg-black text-white">
                {isDemo ? (
                  <canvas ref={canvasRef} width={360} height={780} className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
                )}
                {mode === "live-voice" && phase !== "incoming" && (
                  <div className="absolute inset-0 flex flex-col items-center bg-gradient-to-b from-[#1c2b4a] to-[#0b1020] pt-36">
                    <span className="relative grid h-28 w-28 place-items-center rounded-full bg-[#0a84ff]/25">
                      <span className="absolute inset-0 animate-ping rounded-full bg-[#0a84ff]/20" />
                      <PhoneIcon size={44} />
                    </span>
                    <p className="mt-6 text-[20px] font-semibold">Listening to the call</p>
                    <p className="mt-1 text-[14px] text-white/60">Keep the phone on speaker, close by</p>
                  </div>
                )}

                {/* Status bar + Dynamic Island */}
                <div className="absolute inset-x-0 top-0 z-30 flex h-12 items-center justify-between px-7 pt-1 text-[15px] font-semibold">
                  <span>9:41</span>
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="flex items-end gap-[2px]">
                      {[4, 6, 8, 10].map((h) => (
                        <span key={h} className="w-[3px] rounded-sm bg-white" style={{ height: h }} />
                      ))}
                    </span>
                    <span className="ml-1 h-[11px] w-[22px] rounded-[3px] border border-white/60 p-[1.5px]">
                      <span className="block h-full w-3/4 rounded-[1px] bg-white" />
                    </span>
                  </span>
                </div>
                <div className="absolute left-1/2 top-[11px] z-30 h-[30px] w-[100px] -translate-x-1/2 rounded-full bg-black" />

                {/* Incoming call */}
                {phase === "incoming" && (
                  <div className="absolute inset-0 z-20 flex flex-col bg-black/45 px-6 pb-10 pt-20 text-center backdrop-blur-2xl">
                    {isDemo ? (
                      <>
                        <p className="text-[15px] text-white/70">Video call</p>
                        <p className="mt-1 text-[34px] font-semibold leading-tight tracking-tight">{script.callerName}</p>
                        <p className="mt-1 text-[15px] text-white/70">{script.callerSubtitle.replace(" · Video call", "")}</p>
                        <div className="mt-auto grid grid-cols-2 gap-6 px-4">
                          <button onClick={reset} className="flex flex-col items-center gap-2" aria-label="Decline call">
                            <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-[#ff3b30]">
                              <PhoneDownIcon size={30} />
                            </span>
                            <span className="text-[13px]">Decline</span>
                          </button>
                          <button onClick={answerDemoCall} className="flex flex-col items-center gap-2" aria-label="Accept call">
                            <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-[#34c759]">
                              <VideoIcon size={30} />
                            </span>
                            <span className="text-[13px]">Accept</span>
                          </button>
                        </div>
                        <p className="mt-6 text-[12px] text-white/50">Simulated call · turn your sound on</p>
                      </>
                    ) : (
                      <>
                        <div className="mx-auto mt-6 grid h-16 w-16 place-items-center rounded-[18px] bg-gradient-to-b from-[#0a84ff] to-[#0040dd]">
                          <ShieldIcon size={34} />
                        </div>
                        <p className="mt-5 text-[26px] font-semibold leading-tight tracking-tight">
                          {mode === "live-voice" ? "Got a suspicious call?" : mode === "live-screen" ? "Share the video call" : "Point the camera at the call"}
                        </p>
                        <p className="mt-3 text-[16px] leading-snug text-white/75">
                          {mode === "live-voice"
                            ? "Put the phone call on speaker and keep it next to this device. Fraud Shield will listen to what the caller says."
                            : "Put the call on speaker. Fraud Shield will watch the caller and listen to what they say."}
                        </p>
                        <button
                          onClick={startLive}
                          className="mt-auto w-full rounded-[14px] bg-[#0a84ff] py-4 text-[17px] font-semibold active:opacity-80"
                        >
                          {mode === "live-voice" ? "Start Listening" : mode === "live-screen" ? "Share Screen" : "Start Camera"}
                        </button>
                        {error && (
                          <p role="alert" className="mt-3 rounded-xl bg-[#ff3b30]/90 p-3 text-[14px]">
                            {error}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* On call / checking */}
                {(phase === "oncall" || phase === "checking") && (
                  <>
                    <div className="absolute left-1/2 top-12 z-20 flex max-w-[86%] -translate-x-1/2 items-center gap-2 rounded-full bg-black/40 py-1.5 pl-3.5 pr-3 backdrop-blur-xl">
                      <p className="truncate text-[14px] font-semibold">{isDemo ? script.callerName : mode === "live-voice" ? "Phone call on speaker" : canListen ? "Camera and mic on" : "Camera on"}</p>
                      <span className="text-[13px] tabular-nums text-white/75">{timer}</span>
                    </div>

                    <div className="absolute inset-x-3 bottom-3 z-20 space-y-2.5">
                      {caption && (
                        <p aria-live="polite" className="rounded-[16px] bg-black/55 px-3.5 py-2 text-[15px] leading-snug backdrop-blur-xl">
                          <span className="line-clamp-3">{caption}</span>
                        </p>
                      )}
                      <div className="rounded-[22px] bg-[#1c1c1e]/80 p-2.5 backdrop-blur-2xl">
                        <div className="mb-2 flex items-center justify-between px-1">
                          <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#30d158]">
                            <ShieldIcon size={15} /> Fraud Shield is on
                          </span>
                          {phase === "oncall" && (
                            <button
                              onClick={reset}
                              className="flex items-center gap-1 rounded-full bg-[#ff3b30] px-3 py-1 text-[13px] font-semibold"
                              aria-label="End call"
                            >
                              <PhoneDownIcon size={14} /> End
                            </button>
                          )}
                        </div>
                        {phase === "oncall" ? (
                          <button
                            onClick={runCheck}
                            className="w-full rounded-[16px] bg-[#ffd60a] px-4 py-2.5 text-[#1c1c1e] shadow-lg transition active:scale-[0.98]"
                          >
                            <span className="block text-[21px] font-extrabold leading-tight tracking-tight">Is this call real?</span>
                            <span className="block text-[13px] font-semibold opacity-75">Tap to check now</span>
                          </button>
                        ) : (
                          <ol role="status" aria-live="polite" className="space-y-2 px-1 py-0.5">
                            {STEPS.map((label, i) => (
                              <li key={label} className={`flex items-center gap-3 text-[15px] ${i > step ? "text-white/40" : ""}`}>
                                <span className="grid h-6 w-6 shrink-0 place-items-center">
                                  {i < step ? (
                                    <span className="grid h-6 w-6 place-items-center rounded-full bg-[#30d158] text-black">
                                      <CheckIcon size={15} strokeWidth={3} />
                                    </span>
                                  ) : i === step ? (
                                    <span className="h-5 w-5 animate-spin rounded-full border-[2.5px] border-white/25 border-t-white" />
                                  ) : (
                                    <span className="h-2 w-2 rounded-full bg-white/30" />
                                  )}
                                </span>
                                {label}
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {phase === "verdict" && verdict && (
                  <VerdictScreen verdict={verdict} transcript={transcript} onRestart={reset} />
                )}

                <div className="absolute bottom-2 left-1/2 z-40 h-[5px] w-[130px] -translate-x-1/2 rounded-full bg-white/70" />
              </div>
            </div>
          </div>
        </section>

        {/* Side panel */}
        <aside className="space-y-5">
          <div className="rounded-[20px] bg-white p-5 shadow-sm">
            <h2 className="text-[20px] font-bold tracking-tight">How it works</h2>
            <ol className="mt-3 space-y-3">
              {(isDemo
                ? [
                    "Accept the call and listen to the caller.",
                    "Tap the yellow “Is this call real?” button.",
                    "Fraud Shield asks the caller out loud to wave a hand and give a call-back number, then watches and listens.",
                    "Gemini AI and safety rules give a plain-English answer, with one-tap help.",
                  ]
                : [
                    mode === "live-voice"
                      ? "Put the phone call on speaker and keep this device next to it."
                      : mode === "live-screen"
                        ? "Open the video call in another window (for example WhatsApp Web) and share it."
                        : "Point this device's camera at the phone showing the video call. Put the call on speaker.",
                    "Let the caller talk. Their words appear in the transcript.",
                    mode === "live-voice"
                      ? "Tap “Is this call real?”. Fraud Shield asks the caller out loud for a number to call back."
                      : "Tap “Is this call real?”. Fraud Shield challenges the caller out loud.",
                    "A scammer refuses and threatens. Fraud Shield tells you to hang up and helps you report.",
                  ]
              ).map((t, i) => (
                <li key={t} className="flex gap-3 text-[16px] leading-snug text-[#3a3a3c]">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0a84ff] text-[13px] font-semibold text-white">
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>
          </div>

          {!isDemo && (
            <div className="rounded-[20px] bg-white p-5 shadow-sm">
              <h2 className="text-[20px] font-bold tracking-tight">Try it yourself</h2>
              <p className="mt-1 text-[15px] text-[#6e6e73]">Read these lines aloud as the scammer.</p>
              <ul className="mt-3 space-y-2">
                {LIVE_SCAMMER_LINES.map((l) => (
                  <li key={l} className="rounded-[14px] bg-[#f2f2f7] px-3.5 py-2.5 text-[15px] leading-snug">
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-[20px] bg-white p-5 shadow-sm">
            <div className="flex items-baseline justify-between">
              <label htmlFor="transcript" className="text-[20px] font-bold tracking-tight">
                What the caller said
              </label>
              {(phase === "oncall" || phase === "checking") && (
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#ff3b30]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#ff3b30]" /> Live
                </span>
              )}
            </div>
            {isDemo ? (
              <div ref={linesRef} className="mt-3 flex max-h-64 min-h-24 flex-col gap-2 overflow-y-auto scroll-smooth" aria-live="polite">
                {lines.length === 0 && <p className="text-[15px] text-[#8e8e93]">The call transcript will appear here.</p>}
                {lines.map((l, i) => (
                  <p key={i} className="max-w-[90%] rounded-[18px] rounded-bl-[6px] bg-[#e9e9eb] px-3.5 py-2 text-[15px] leading-snug">
                    {l}
                  </p>
                ))}
              </div>
            ) : (
              <>
                {!canListen && (
                  <p className="mt-2 text-[14px] text-[#c93400]">
                    Voice listening needs Chrome or Edge. You can type what the caller says instead.
                  </p>
                )}
                <textarea
                  id="transcript"
                  value={transcript}
                  onChange={(e) => setTranscriptText(e.target.value)}
                  placeholder="Listening… or type the caller's words here."
                  className="mt-3 h-44 w-full resize-none rounded-[14px] bg-[#f2f2f7] p-3.5 text-[15px] outline-none focus:ring-2 focus:ring-[#0a84ff]"
                />
              </>
            )}
          </div>

          <p className="px-1 text-[14px] leading-snug text-[#6e6e73]">
            Real Indian police, CBI and courts never arrest anyone on a video call. If in doubt, hang up and call{" "}
            <a href="tel:1930" className="font-semibold text-[#0a84ff]">
              1930
            </a>
            .
          </p>
        </aside>
      </main>
    </div>
  );
}
