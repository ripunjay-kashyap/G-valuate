import { CHECK_STEPS } from "@/lib/callFlow";
import { CheckIcon, PhoneDownIcon, ShieldIcon } from "./Icons";

interface Props {
  /** Who is on the call, shown in the pill at the top. */
  title: string;
  timer: string;
  /** Live subtitle: the caller's current words or the spoken challenge. */
  caption: string;
  checking: boolean;
  /** Index of the check step in progress (see CHECK_STEPS). */
  step: number;
  onEnd: () => void;
  onCheck: () => void;
}

/** In-call overlay: caller pill and timer, subtitles, and the big "Is this call real?" button or the check's progress. */
export default function CallControls({ title, timer, caption, checking, step, onEnd, onCheck }: Props) {
  return (
    <>
      <div className="absolute left-1/2 top-12 z-20 flex max-w-[86%] -translate-x-1/2 items-center gap-2 rounded-full bg-black/40 py-1.5 pl-3.5 pr-3 backdrop-blur-xl">
        <p className="truncate text-[14px] font-semibold">{title}</p>
        <span className="text-[13px] tabular-nums text-white/75">{timer}</span>
      </div>

      <div className="absolute inset-x-3 bottom-3 z-20 space-y-2.5">
        {caption && (
          <p className="rounded-[16px] bg-black/55 px-3.5 py-2 text-[15px] leading-snug backdrop-blur-xl">
            <span className="line-clamp-3">{caption}</span>
          </p>
        )}
        <div className="rounded-[22px] bg-[#1c1c1e]/80 p-2.5 backdrop-blur-2xl">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#30d158]">
              <ShieldIcon size={15} /> Fraud Shield is on
            </span>
            {!checking && (
              <button
                type="button"
                onClick={onEnd}
                className="flex items-center gap-1 rounded-full bg-[#d70015] px-3 py-1 text-[13px] font-semibold"
                aria-label="End call"
              >
                <PhoneDownIcon size={14} /> End
              </button>
            )}
          </div>
          {checking ? (
            <div role="status">
              <ol className="space-y-2 px-1 py-0.5">
                {CHECK_STEPS.map((label, i) => (
                  <li key={label} className={`flex items-center gap-3 text-[15px] ${i > step ? "text-white/60" : ""}`}>
                    <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center">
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
                    <span className="sr-only">{i < step ? "Done:" : i === step ? "Now:" : "Next:"}</span>
                    {label}
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <button
              type="button"
              onClick={onCheck}
              className="w-full rounded-[16px] bg-[#ffd60a] px-4 py-2.5 text-[#1c1c1e] shadow-lg transition active:scale-[0.98]"
            >
              <span className="block text-[21px] font-extrabold leading-tight tracking-tight">Is this call real?</span>
              <span className="block text-[13px] font-semibold opacity-75">Tap to check now</span>
            </button>
          )}
        </div>
      </div>
    </>
  );
}
