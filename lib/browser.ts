"use client";

export type VoiceRole = "app" | "officer" | "family";

const VOICE_SETTINGS: Record<VoiceRole, { rate: number; pitch: number }> = {
  app: { rate: 0.92, pitch: 1 },
  officer: { rate: 1.08, pitch: 0.7 },
  family: { rate: 1, pitch: 1.2 },
};

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return voices.find((v) => v.lang === "en-IN") ?? voices.find((v) => v.lang.startsWith("en"));
}

/** Speaks text and resolves when done. A timeout guards against browsers that never fire onend. */
export function speak(text: string, role: VoiceRole = "app"): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = VOICE_SETTINGS[role].rate;
    utterance.pitch = VOICE_SETTINGS[role].pitch;
    const voice = pickVoice();
    if (voice) utterance.voice = voice;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 2000 + text.length * 85);
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  });
}

let currentClip: HTMLAudioElement | null = null;

/**
 * Plays a pre-generated voice clip (Gemini TTS). Falls back to the browser voice
 * if the clip cannot play, so the demo never goes silent.
 */
export function playClip(src: string, fallbackText: string, role: VoiceRole, playbackRate = 1): Promise<void> {
  return new Promise((resolve) => {
    const audio = new Audio(src);
    audio.playbackRate = playbackRate;
    currentClip = audio;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (currentClip === audio) currentClip = null;
      resolve();
    };
    audio.onended = finish;
    audio.onpause = finish; // stopSpeaking() pauses the clip
    audio.onerror = () => {
      if (finished) return;
      finished = true;
      speak(fallbackText, role).then(resolve);
    };
    audio.play().catch(() => audio.onerror?.(new Event("error")));
  });
}

export function stopSpeaking() {
  currentClip?.pause();
  currentClip = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Grabs a small JPEG from a canvas or a playing video element. */
export function captureFrame(source: HTMLCanvasElement | HTMLVideoElement): string | null {
  const width = 480;
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!srcW || !srcH) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((srcH / srcW) * width);
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.6);
}

// Minimal typing for the Web Speech recognition API (Chrome / Edge / Android).
interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

export function speechRecognitionSupported(): boolean {
  return typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
}

/**
 * Continuous listener that survives Chrome's automatic stops.
 * onFinal receives each finished sentence; onInterim the words still being spoken.
 */
export function createListener(onFinal: (text: string) => void, onInterim: (text: string) => void) {
  const w = window as unknown as Record<string, new () => Recognition>;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = "en-IN";
  let active = false;

  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) onFinal(r[0].transcript.trim());
      else interim += r[0].transcript;
    }
    onInterim(interim);
  };
  rec.onend = () => {
    if (active) {
      try {
        rec.start();
      } catch {
        /* already started */
      }
    }
  };
  rec.onerror = () => {};

  return {
    start() {
      active = true;
      try {
        rec.start();
      } catch {
        /* already started */
      }
    },
    stop() {
      active = false;
      rec.stop();
    },
  };
}
