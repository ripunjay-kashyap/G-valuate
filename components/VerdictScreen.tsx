"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { buildEvidenceReport, familyAlertMessage } from "@/lib/evidence";
import type { Verdict } from "@/lib/types";
import {
  ChevronIcon,
  CopyIcon,
  DownloadIcon,
  GlobeIcon,
  MessageIcon,
  PhoneIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "./Icons";

interface Props {
  verdict: Verdict;
  transcript: string;
  onRestart: () => void;
}

/** One row of an iOS-style grouped list. Renders as a link or a button. */
function Row({
  icon,
  tint,
  title,
  subtitle,
  href,
  onClick,
  external,
}: {
  icon: ReactNode;
  tint: string;
  title: string;
  subtitle?: string;
  href?: string;
  onClick?: () => void;
  external?: boolean;
}) {
  const inner = (
    <>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white ${tint}`}>{icon}</span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[17px] font-semibold leading-tight text-[#1c1c1e]">{title}</span>
        {subtitle && <span className="block text-[13px] text-[#6e6e73]">{subtitle}</span>}
      </span>
      <ChevronIcon size={18} className="text-[#c7c7cc]" />
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3 active:bg-[#e5e5ea]";
  return href ? (
    <a href={href} className={cls} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

const Group = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section>
    {title && <h3 className="mb-1.5 px-4 text-[13px] font-medium uppercase tracking-wide text-[#6e6e73]">{title}</h3>}
    <div className="divide-y divide-[#e5e5ea] overflow-hidden rounded-[14px] bg-white">{children}</div>
  </section>
);

/** Header colours per verdict; each pair meets WCAG AA contrast for the large headline. */
function headerStyle(verdict: Verdict): string {
  if (verdict.isScam) return "bg-[#ff3b30] text-white";
  if (verdict.riskLevel === "medium") return "bg-[#ff9500] text-[#1c1c1e]";
  return "bg-[#0071e3] text-white";
}

/** Full-screen result: the verdict, rescue actions first, then the reasons and the evidence for the police. */
export default function VerdictScreen({ verdict, transcript, onRestart }: Props) {
  const [copied, setCopied] = useState(false);
  const [checkedAt] = useState(() => new Date());
  const titleId = useId();
  const reasonId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const report = buildEvidenceReport(verdict, transcript, checkedAt);
  const HeaderIcon = verdict.isScam || verdict.riskLevel === "medium" ? ShieldAlertIcon : ShieldCheckIcon;

  // Move focus to the verdict, so keyboard and screen-reader users land on it straight away.
  useEffect(() => titleRef.current?.focus(), []);

  function downloadEvidence() {
    const url = URL.createObjectURL(new Blob([report], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `scam-call-evidence-${checkedAt.toISOString().slice(0, 16).replace(":", "")}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000); // some browsers read the file after click() returns
  }

  async function copyEvidence() {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
    } catch {
      downloadEvidence(); // clipboard blocked: save the file instead, so the evidence is not lost
    }
  }

  const callRow = (
    <Row
      icon={<PhoneIcon size={19} />}
      tint="bg-[#34c759]"
      title="Call 1930"
      subtitle="National Cyber Crime Helpline"
      href="tel:1930"
    />
  );

  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={reasonId}
      className="absolute inset-0 z-30 flex flex-col bg-[#f2f2f7] text-[#1c1c1e]"
    >
      <div className={`${headerStyle(verdict)} px-5 pb-5 pt-14`}>
        <HeaderIcon size={40} strokeWidth={2.2} />
        <h2
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
          className="mt-2 text-[26px] font-bold leading-[1.15] tracking-tight outline-none"
        >
          {verdict.headline}
        </h2>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-8 pt-4">
        {verdict.isScam && (
          <Group>
            {callRow}
            <Row
              icon={<MessageIcon size={19} />}
              tint="bg-[#25d366]"
              title="Alert my family"
              subtitle="Send a WhatsApp message"
              href={`https://wa.me/?text=${encodeURIComponent(familyAlertMessage(verdict))}`}
              external
            />
          </Group>
        )}

        <Group title={verdict.isScam ? "Why this is a scam" : "What we found"}>
          <div className="px-4 py-3">
            <p id={reasonId} className="text-[16px] font-medium leading-snug">
              {verdict.plainEnglishReason}
            </p>
          </div>
          {verdict.redFlags.slice(0, 3).map((flag, i) => (
            <div key={`${i}-${flag.label}`} className="flex gap-3 px-4 py-3">
              <span aria-hidden="true" className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-[#ff3b30]" />
              <div className="min-w-0">
                <p className="text-[15px] font-semibold leading-snug">{flag.label}</p>
                {flag.quote && <p className="text-[14px] leading-snug text-[#6e6e73]">&ldquo;{flag.quote}&rdquo;</p>}
              </div>
            </div>
          ))}
        </Group>

        {verdict.isScam ? (
          <Group title="Evidence for the police">
            <Row
              icon={<CopyIcon size={18} />}
              tint="bg-[#8e8e93]"
              title={copied ? "Copied" : "Copy evidence"}
              subtitle="Threats, caller identity and time"
              onClick={copyEvidence}
            />
            <Row
              icon={<DownloadIcon size={18} />}
              tint="bg-[#0071e3]"
              title="Save evidence"
              subtitle="As a text file"
              onClick={downloadEvidence}
            />
            <Row
              icon={<GlobeIcon size={18} />}
              tint="bg-[#5856d6]"
              title="Report online"
              subtitle="cybercrime.gov.in"
              href="https://cybercrime.gov.in"
              external
            />
          </Group>
        ) : (
          <Group title="If you are still unsure">{callRow}</Group>
        )}

        <button
          type="button"
          onClick={onRestart}
          className="w-full rounded-[14px] bg-white py-3.5 text-[17px] font-semibold text-[#0071e3]"
        >
          Done
        </button>
        <p className="text-center text-[12px] text-[#6e6e73]">
          Checked by {verdict.analyzedBy === "gemini+rules" ? "Gemini AI + safety rules" : "safety rules (AI offline)"}
        </p>
      </div>
    </div>
  );
}
