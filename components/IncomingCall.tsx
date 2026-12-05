import { isDemoMode, type LiveMode, type Mode } from "@/lib/callFlow";
import type { DemoScript } from "@/lib/demoScripts";
import { PhoneDownIcon, ShieldIcon, VideoIcon } from "./Icons";

const LIVE_START: Record<LiveMode, { title: string; body: string; button: string }> = {
  "live-voice": {
    title: "Got a suspicious call?",
    body: "Put the phone call on speaker and keep it next to this device. Fraud Shield will listen to what the caller says.",
    button: "Start Listening",
  },
  "live-camera": {
    title: "Point the camera at the call",
    body: "Put the call on speaker. Fraud Shield will watch the caller and listen to what they say.",
    button: "Start Camera",
  },
  "live-screen": {
    title: "Share the video call",
    body: "Put the call on speaker. Fraud Shield will watch the caller and listen to what they say.",
    button: "Share Screen",
  },
};

interface Props {
  mode: Mode;
  script: DemoScript;
  error: string;
  onAccept: () => void;
  onDecline: () => void;
  onStartLive: () => void;
}

/** First screen: a ringing demo call, or the start button for checking a real call. */
export default function IncomingCall({ mode, script, error, onAccept, onDecline, onStartLive }: Props) {
  if (isDemoMode(mode)) {
    return (
      <div className="absolute inset-0 z-20 flex flex-col bg-black/45 px-6 pb-10 pt-20 text-center backdrop-blur-2xl">
        <p className="text-[15px] text-white/70">Video call</p>
        <p className="mt-1 text-[34px] font-semibold leading-tight tracking-tight">{script.callerName}</p>
        <p className="mt-1 text-[15px] text-white/70">{script.callerSubtitle.replace(" · Video call", "")}</p>
        <div className="mt-auto grid grid-cols-2 gap-6 px-4">
          <button type="button" onClick={onDecline} className="flex flex-col items-center gap-2" aria-label="Decline call">
            <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-[#ff3b30]">
              <PhoneDownIcon size={30} />
            </span>
            <span className="text-[13px]">Decline</span>
          </button>
          <button type="button" onClick={onAccept} className="flex flex-col items-center gap-2" aria-label="Accept call">
            <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-[#34c759]">
              <VideoIcon size={30} />
            </span>
            <span className="text-[13px]">Accept</span>
          </button>
        </div>
        <p className="mt-6 text-[12px] text-white/70">Simulated call · turn your sound on</p>
      </div>
    );
  }

  const copy = LIVE_START[mode];
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-black/45 px-6 pb-10 pt-20 text-center backdrop-blur-2xl">
      <div className="mx-auto mt-6 grid h-16 w-16 place-items-center rounded-[18px] bg-gradient-to-b from-[#0a84ff] to-[#0040dd]">
        <ShieldIcon size={34} />
      </div>
      <p className="mt-5 text-[26px] font-semibold leading-tight tracking-tight">{copy.title}</p>
      <p className="mt-3 text-[16px] leading-snug text-white/75">{copy.body}</p>
      <button
        type="button"
        onClick={onStartLive}
        className="mt-auto w-full rounded-[14px] bg-[#0071e3] py-4 text-[17px] font-semibold active:opacity-80"
      >
        {copy.button}
      </button>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-[#d70015] p-3 text-[14px]">
          {error}
        </p>
      )}
    </div>
  );
}
