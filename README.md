# G-valuate — Fraud Shield for the "Digital Arrest" Scam

**Live demo:** https://g-valuate.vercel.app · **Challenge:** PromptWars x Quad Bengaluru — *Fraud Shield: Fighting AI-Powered Scams*

> Spot it. Stop it. Before it costs anything.

## The problem

In a **digital arrest** scam, a fraudster video-calls an elderly or non-tech-savvy person while posing as **police, CBI, customs or RBI**.
They claim the victim is linked to drugs or money laundering, say they are "under digital arrest", order them to stay on camera,
forbid them from telling family, and finally make them transfer their savings to a "verification account".

Victims are scared and rushed. They need help **during the call**, not after the money is gone.

## Stage and scam we chose

- **Stage 02 — The Hook:** the moment the fraudster builds fake authority and panic, before any money moves.
- **One scam, solved deeply:** fake police / CBI video calls ("digital arrest").
- **Target user:** elderly parents and first-time smartphone users. No login, no jargon, no percentages, one giant button.

## How it works (3 screens)

1. **Is this call real? — Check now.** One huge, high-contrast button over the call.
2. **Active challenge.** The app speaks out loud into the call:
   *"If you are a real officer, slowly wave your open hand in front of your face, and tell us a number we can call you back on."*
   While the caller responds, the app captures 3 video frames and listens to what they say.
   A real person can do this easily. A scammer refuses, gets angry and repeats threats ("Do not hang up!").
3. **Calm takeover and rescue.** A full-screen verdict, spoken aloud in plain English:
   **"STOP. THIS IS A FAKE POLICE CALL. HANG UP NOW."**
   - One plain-English proof box: *Real Indian police, CBI and courts never arrest anyone on a video call.* plus the caller's own words as evidence.
   - **Call 1930** (National Cyber Crime Helpline) in one tap.
   - **Alert my family on WhatsApp** with a pre-filled emergency message.
   - **Copy / save an evidence summary** (claimed identity, threats quoted, timestamp, transcript) ready for cybercrime.gov.in and Chakshu.

A normal family call is **not** flagged: the app says "No danger signs found yet" and still reminds the user never to send money or share an OTP on a call.

## Why the verdict is trustworthy

Most digital-arrest callers are real humans in fake uniforms, not deepfakes. So G-valuate decides mainly on **what the caller says and demands**, and uses video as a supporting signal:

| Layer | What it does |
| --- | --- |
| **Gemini (multimodal)** | Reads the transcript and 3 JPEG frames, returns a structured JSON verdict: scam or not, plain-English reason, red flags with the caller's exact words, claimed identity, face-check result (passed / refused / suspicious). |
| **Safety rules** | Deterministic checks for the scam script: "digital arrest", "don't hang up / stay on camera", secrecy, money to a "verification account", OTP/Aadhaar requests, threats, refusing verification. |
| **Merge policy** | Rules can only make the verdict **stricter**, never softer. If Gemini is slow or unavailable, the rules still protect the user. |

## Using it

The app runs in any modern browser with **no login and no setup**.

| Mode | Use it for |
| --- | --- |
| **Demo: Fake CBI call** (default) | A simulated digital-arrest call. Press *Answer*, listen, then press *IS THIS CALL REAL?* The caller refuses the check and the face glitches; Gemini analyses the real frames and transcript. |
| **Demo: Real family call** | A son checking on his mother. The caller waves and offers a call-back number; no scam is flagged. |
| **Live: Camera** | Point a second device (laptop or tablet) at the phone showing the video call, with the call on speaker. |
| **Live: Share screen** | On a laptop, share the window of a WhatsApp Web or other video call. |

Live modes listen with the browser's speech recognition (Chrome / Edge). On other browsers, type the caller's words into the transcript box.

> Why a second screen? A web page cannot see or hear another app's call on the same phone. Pointing a family tablet or laptop at the call, or sharing a desktop call window, works today without installing anything.

## Architecture

```
Browser (Next.js page)                          Server (Next.js route handler)
──────────────────────                          ──────────────────────────────
Demo canvas / camera / screen share  ──3 JPEG frames──▶  POST /api/verify
Web Speech recognition (en-IN)       ──transcript────▶    ├─ validate + size limits + rate limit
Web Speech synthesis (spoken challenge & verdict)          ├─ safety rules (always)
Verdict screen + 1930 / WhatsApp / evidence  ◀──JSON──     └─ Gemini structured JSON → merge
```

- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS
- **AI:** Google Gemini via `@google/genai`, structured JSON output (`responseSchema`), multimodal input (text + images). Primary model `gemini-3.5-flash` with automatic fallback to `gemini-3.1-flash-lite` if it is slow or rate-limited (configurable via `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL`).
- **Voices:** The demo callers and the spoken verification challenge are pre-generated with **Gemini TTS** (`gemini-3.8-flash-tts` / `gemini-3.1-flash-tts-preview`) and served as small static audio files, so they sound real and cost nothing per check. The spoken verdicts (fake police / scam / caution / no danger) are Gemini TTS clips too. The browser Web Speech API handles live transcription and is the fallback voice if a clip cannot play.

### Project layout

```
app/page.tsx                 Entry page
app/api/verify/route.ts      Verification API (validation, rules, Gemini, merge)
components/GValuateApp.tsx   Phone UI, demo/live modes, challenge flow
components/VerdictScreen.tsx Verdict and rescue actions
lib/redFlags.ts              Deterministic scam-script rules
lib/gemini.ts                Gemini prompt, JSON schema, merge policy
lib/validate.ts              Request validation and rate limiting
lib/evidence.ts              Evidence report and family alert text
lib/demoScripts.ts           Demo call scripts
tests/                       Vitest unit tests
```

## Security and privacy

- The Gemini API key lives only in server environment variables; it is never sent to the browser.
- **Quota safety buffer:** `GEMINI_API_KEYS` accepts keys from several Google Cloud projects. Requests rotate across them, and a key that hits its quota (HTTP 429) is skipped automatically; timeouts fall through to the fallback model, and the safety rules answer if every AI option fails.
- `/api/verify` enforces a body size limit, at most 3 JPEG frames, a transcript length limit, strict input validation and a per-IP rate limit.
- Nothing is stored. Frames and transcript are sent once for analysis; the evidence report is created on the user's device.
- Security headers: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and a `Permissions-Policy` that limits camera, microphone and screen capture to this site.

## Accessibility

- One task per screen, very large touch targets, high-contrast colours.
- Every instruction and verdict is **spoken aloud** as well as shown, for users who cannot read small text.
- Screen-reader support: `role="alert"` on the verdict, `aria-live` status updates, labelled buttons.

## Run locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (or several in GEMINI_API_KEYS)
npm run dev                  # http://localhost:3000
npm test                     # unit tests
```

Without a key the app still works using the safety rules only.

## Helplines

- **1930** — National Cyber Crime Helpline
- **cybercrime.gov.in** — report online
- **Chakshu (sancharsaathi.gov.in)** — report suspicious calls and messages
