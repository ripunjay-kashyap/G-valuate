"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { isDemoMode, transcriptLines, type LiveMode, type Mode } from "@/lib/callFlow";
import { LIVE_SCAMMER_LINES } from "@/lib/demoScripts";

const DEMO_STEPS = [
  "Accept the call and listen to the caller.",
  "Tap the yellow “Is this call real?” button.",
  "Fraud Shield asks the caller out loud to wave a hand and give a call-back number, then watches and listens.",
  "You get a clear answer: hang up, or it looks safe. Help is one tap away.",
];

function liveSteps(mode: LiveMode): string[] {
  const voice = mode === "live-voice";
  return [
    voice
      ? "Put the phone call on speaker and keep this device next to it."
      : mode === "live-screen"
        ? "Open the video call in another window (for example WhatsApp Web) and share it."
        : "Point this device's camera at the phone showing the video call. Put the call on speaker.",
    "Let the caller talk. Their words appear in the transcript.",
    voice
      ? "Tap “Is this call real?”. Fraud Shield asks the caller out loud for a number to call back."
      : "Tap “Is this call real?”. Fraud Shield challenges the caller out loud.",
    "A scammer refuses and threatens. Fraud Shield tells you to hang up and helps you report.",
  ];
}

const Card = ({ children }: { children: ReactNode }) => (
  <div className="rounded-[20px] bg-white p-5 shadow-sm">{children}</div>
);

interface Props {
  mode: Mode;
  /** True while a call is being listened to or checked. */
  live: boolean;
  transcript: string;
  canListen: boolean;
  onTranscriptChange: (text: string) => void;
}

/** Right-hand column: how it works, lines to read as the scammer (live modes) and the call transcript. */
export default function SidePanel({ mode, live, transcript, canListen, onTranscriptChange }: Props) {
  return (
    <aside className="space-y-5" aria-label="How it works and call transcript">
      <Card>
        <h2 className="text-[20px] font-bold tracking-tight">How it works</h2>
        <ol className="mt-3 space-y-3">
          {(isDemoMode(mode) ? DEMO_STEPS : liveSteps(mode)).map((text, i) => (
            <li key={text} className="flex gap-3 text-[16px] leading-snug text-[#3a3a3c]">
              <span
                aria-hidden="true"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0071e3] text-[13px] font-semibold text-white"
              >
                {i + 1}
              </span>
              {text}
            </li>
          ))}
        </ol>
      </Card>

      {!isDemoMode(mode) && (
        <Card>
          <h2 className="text-[20px] font-bold tracking-tight">Try it yourself</h2>
          <p className="mt-1 text-[15px] text-[#6e6e73]">Read these lines aloud as the scammer.</p>
          <ul className="mt-3 space-y-2">
            {LIVE_SCAMMER_LINES.map((line) => (
              <li key={line} className="rounded-[14px] bg-[#f2f2f7] px-3.5 py-2.5 text-[15px] leading-snug">
                {line}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <TranscriptCard
        editable={!isDemoMode(mode)}
        live={live}
        transcript={transcript}
        canListen={canListen}
        onChange={onTranscriptChange}
      />

      <p className="px-1 text-[14px] leading-snug text-[#6e6e73]">
        Real Indian police, CBI and courts never arrest anyone on a video call. If in doubt, hang up and call{" "}
        <a href="tel:1930" className="font-semibold text-[#0071e3]">
          1930
        </a>
        .
      </p>
    </aside>
  );
}

interface TranscriptProps {
  /** Live modes let the person type what the caller says (for browsers without speech recognition). */
  editable: boolean;
  live: boolean;
  transcript: string;
  canListen: boolean;
  onChange: (text: string) => void;
}

function TranscriptCard({ editable, live, transcript, canListen, onChange }: TranscriptProps) {
  const linesRef = useRef<HTMLDivElement>(null);
  const lines = transcriptLines(transcript);

  // Keep the newest caller line in view inside the box (never scrolls the page).
  useEffect(() => {
    const el = linesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript]);

  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 id="transcript-title" className="text-[20px] font-bold tracking-tight">
          What the caller said
        </h2>
        {live && (
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#d70015]">
            <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-[#ff3b30]" /> Live
          </span>
        )}
      </div>
      {editable ? (
        <>
          {!canListen && (
            <p className="mt-2 text-[14px] text-[#c93400]">
              Voice listening needs Chrome or Edge. You can type what the caller says instead.
            </p>
          )}
          <textarea
            aria-labelledby="transcript-title"
            value={transcript}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Listening… or type the caller's words here."
            className="mt-3 h-44 w-full resize-none rounded-[14px] bg-[#f2f2f7] p-3.5 text-[15px] outline-none placeholder:text-[#6e6e73] focus:ring-2 focus:ring-[#0071e3]"
          />
        </>
      ) : (
        <div
          ref={linesRef}
          role="log"
          aria-labelledby="transcript-title"
          className="mt-3 flex max-h-64 min-h-24 flex-col gap-2 overflow-y-auto scroll-smooth"
        >
          {lines.length === 0 && <p className="text-[15px] text-[#6e6e73]">The call transcript will appear here.</p>}
          {lines.map((line, i) => (
            <p key={i} className="max-w-[90%] rounded-[18px] rounded-bl-[6px] bg-[#e9e9eb] px-3.5 py-2 text-[15px] leading-snug">
              {line}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
