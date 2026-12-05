"use client";

import { useState } from "react";
import { buildEvidenceReport, familyAlertMessage } from "@/lib/evidence";
import type { Verdict } from "@/lib/types";

interface Props {
  verdict: Verdict;
  transcript: string;
  onRestart: () => void;
}

export default function VerdictScreen({ verdict, transcript, onRestart }: Props) {
  const [copied, setCopied] = useState(false);
  const [checkedAt] = useState(() => new Date());
  const report = buildEvidenceReport(verdict, transcript, checkedAt);

  const tone = verdict.isScam
    ? "bg-red-700"
    : verdict.riskLevel === "medium"
      ? "bg-amber-600"
      : "bg-slate-800";

  async function copyEvidence() {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function downloadEvidence() {
    const url = URL.createObjectURL(new Blob([report], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `scam-call-evidence-${checkedAt.toISOString().slice(0, 16).replace(":", "")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const bigAction = "flex w-full items-center justify-center rounded-2xl px-4 py-4 text-xl font-extrabold";

  return (
    <div role="alert" className={`absolute inset-0 flex flex-col gap-4 overflow-y-auto p-5 ${tone}`}>
      <h2 className="text-3xl font-black leading-tight">{verdict.headline}</h2>

      {verdict.isScam && (
        <a href="tel:1930" className={`${bigAction} bg-white text-red-700`}>
          📞 Call 1930 Cyber Helpline
        </a>
      )}
      {verdict.isScam && (
        <a
          href={`https://wa.me/?text=${encodeURIComponent(familyAlertMessage(verdict))}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${bigAction} bg-green-600 text-white`}
        >
          💬 Alert my family on WhatsApp
        </a>
      )}

      <div className="rounded-2xl bg-white p-4 text-slate-900">
        <p className="text-lg font-semibold leading-snug">{verdict.plainEnglishReason}</p>
        {verdict.redFlags.length > 0 && (
          <ul className="mt-3 space-y-2 text-base">
            {verdict.redFlags.slice(0, 3).map((f) => (
              <li key={f.label} className="border-l-4 border-red-600 pl-2">
                <span className="font-semibold">{f.label}</span>
                {f.quote && <span className="block text-sm text-slate-600">&ldquo;{f.quote}&rdquo;</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {!verdict.isScam && (
        <a href="tel:1930" className={`${bigAction} bg-white text-red-700`}>
          📞 Call 1930 Cyber Helpline
        </a>
      )}

      {verdict.isScam && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={copyEvidence} className="rounded-2xl bg-slate-950/70 px-3 py-3 font-bold">
              {copied ? "✅ Copied" : "📋 Copy evidence"}
            </button>
            <button onClick={downloadEvidence} className="rounded-2xl bg-slate-950/70 px-3 py-3 font-bold">
              ⬇️ Save evidence
            </button>
          </div>
          <a
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="text-center text-base font-semibold underline"
          >
            Report online at cybercrime.gov.in
          </a>
        </>
      )}

      <button onClick={onRestart} className="mt-auto rounded-2xl border-2 border-white/60 py-3 font-bold">
        Start over
      </button>
      <p className="text-center text-xs opacity-80">
        Checked by {verdict.analyzedBy === "gemini+rules" ? "Gemini AI + safety rules" : "safety rules (AI offline)"}
      </p>
    </div>
  );
}
