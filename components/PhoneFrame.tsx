import type { ReactNode } from "react";

interface Props {
  /** Zoom that fits the whole phone in the window. */
  scale: number;
  /** The call itself (video, canvas or the voice-call screen), drawn under the status bar. */
  background: ReactNode;
  /** Screens laid over the call: incoming call, call controls, verdict. */
  children: ReactNode;
}

/** iPhone-style frame. The screen is laid out at 360x780 and zoomed as a whole to fit the window. */
export default function PhoneFrame({ scale, background, children }: Props) {
  return (
    <section aria-label="Phone screen" className="mx-auto md:sticky md:top-3" style={{ zoom: scale }}>
      <div className="rounded-[3.4rem] bg-[#3a3a3c] p-[3px] shadow-[0_30px_60px_-15px_rgba(0,0,0,0.35)]">
        <div className="rounded-[3.25rem] bg-black p-[11px]">
          <div className="relative h-[780px] w-[360px] overflow-hidden rounded-[2.6rem] bg-black text-white">
            {background}

            {/* Status bar and Dynamic Island are decoration only */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 z-30 flex h-12 items-center justify-between px-7 pt-1 text-[15px] font-semibold"
            >
              <span>9:41</span>
              <span className="flex items-center gap-1.5">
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
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-[11px] z-30 h-[30px] w-[100px] -translate-x-1/2 rounded-full bg-black"
            />

            {children}

            <div
              aria-hidden="true"
              className="absolute bottom-2 left-1/2 z-40 h-[5px] w-[130px] -translate-x-1/2 rounded-full bg-white/70"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
