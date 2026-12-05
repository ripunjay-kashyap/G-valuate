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

### How each part of the hook is broken

| The hook uses… | G-valuate answers with… |
| --- | --- |
| **Panic and urgency** | One giant "Is this call real?" button, then a calm verdict that is spoken aloud in plain English, with no scores or jargon. |
| **Fake authority** (police, CBI, RBI) | A fixed, true fact on every police-style scam: *Real Indian police, CBI and courts never arrest anyone on a video call.* The caller's claimed name and rank are recorded as evidence. |
| **AI impersonation / deepfake video** | An active challenge spoken into the call: wave an open hand across your face and give a number to call back. Frames are checked for warping, and refusing the check is itself a red flag. |
| **Isolation** ("do not tell your family") | Secrecy demands are flagged as a scam sign, and **Alert my family** sends a ready-made WhatsApp message in one tap. |
| **Threats and the money demand** | The caller's own words are quoted back as red flags. The verdict says *do not send money, do not share an OTP*, offers **Call 1930** in one tap and prepares an evidence summary. |

## How it works (3 screens)

1. **Is this call real? — Check now.** One huge, high-contrast button over the call.
2. **Active challenge.** The app speaks out loud into the call:
   *"If you are real, wave your open hand in front of your face, and give us a number to call you back."*
   While the caller responds, the app captures 3 video frames and listens to what they say.
   A real person can do this easily. A scammer refuses, gets angry and repeats threats ("Do not hang up!").
3. **Calm takeover and rescue.** A full-screen verdict, spoken aloud in plain English:
   **"STOP. THIS IS A FAKE POLICE CALL. HANG UP NOW."**
   - **Call 1930** (National Cyber Crime Helpline) in one tap.
   - **Alert my family on WhatsApp** with a pre-filled emergency message.
   - One plain-English proof box, plus the caller's own words as evidence.
   - **Copy / save an evidence summary** (claimed identity, threats quoted, timestamp, transcript) ready for cybercrime.gov.in and Chakshu.

A normal family call is **not** flagged: the app says "No danger signs found yet" and still reminds the user never to send money or share an OTP on a call.

## Why the verdict is trustworthy

Most digital-arrest callers are real humans in fake uniforms, not deepfakes. So G-valuate decides mainly on **what the caller says and demands**, and uses video as a supporting signal:

| Layer | What it does |
| --- | --- |
| **Gemini (multimodal)** | Reads the transcript and 3 JPEG frames and returns a structured JSON verdict: scam or not, plain-English reason, red flags with the caller's exact words, claimed identity, face-check result (passed / refused / suspicious). |
| **Safety rules** | Deterministic checks for the scam script: "digital arrest", "don't hang up / stay on camera", secrecy, money to a "verification account", OTP/Aadhaar requests, threats, refusing verification. |
| **Merge policy** | The rules can only make the verdict **stricter**, never softer. Headlines are fixed text, so the app never vouches that a caller is genuine. If Gemini is slow or unavailable, the rules still protect the user. |

## Using it

The app runs in any modern browser with **no login and no setup**.

| Mode | Use it for |
| --- | --- |
| **Scam demo** (default) | A simulated digital-arrest call. Press *Accept*, listen, then press *Is this call real?* The caller refuses the check and the face glitches; Gemini analyses the real frames and transcript. |
| **Family demo** | A son checking on his mother. The caller waves and offers a call-back number; no scam is flagged. |
| **Voice** | A normal phone call on speaker next to a laptop or tablet. The app listens with the microphone and asks the caller for their name, police station and a landline to call back. |
| **Camera** | Point a second device (laptop or tablet) at the phone showing the video call, with the call on speaker. |
| **Screen** | On a laptop, share the window of a WhatsApp Web or other video call. |

Live modes listen with the browser's speech recognition (Chrome / Edge). On other browsers, type the caller's words into the transcript box.

> Why a second screen? A web page cannot see or hear another app's call on the same phone. Pointing a family tablet or laptop at the call, or sharing a desktop call window, works today without installing anything.

## Architecture

```
Browser (Next.js page)                          Server (Next.js route handler)
──────────────────────                          ──────────────────────────────
Demo canvas / camera / screen share  ──3 JPEG frames──▶  POST /api/verify
Web Speech recognition (en-IN)       ──transcript────▶    ├─ JSON only, size limits, per-IP rate limit
Pre-recorded voice clips (challenge & verdict)             ├─ strict validation of transcript and frames
Verdict screen + 1930 / WhatsApp / evidence  ◀──JSON──     ├─ safety rules (always)
On-device rules if the server is unreachable               └─ Gemini → validated JSON → merge (stricter only)
```

- **Framework:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4
- **AI:** Google Gemini via `@google/genai`, structured JSON output (`responseSchema`), multimodal input (text + images). Primary model `gemini-3.5-flash` with automatic fallback to `gemini-3.1-flash-lite` if it is slow or rate-limited (configurable via `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL`).
- **Voices:** The demo callers, the spoken challenge and the spoken verdicts are pre-generated with **Gemini TTS** and served as small static audio files, so they sound real and cost nothing per check. The browser Web Speech API handles live transcription and is the fallback voice if a clip cannot play.

### Project layout

```
app/page.tsx                    Entry page
app/api/verify/route.ts         Verification API: request checks, rules, Gemini, merge
components/GValuateApp.tsx      Call flow state machine (incoming → on call → checking → verdict)
components/PhoneFrame.tsx       iPhone frame, scaled to fit the window
components/IncomingCall.tsx     Ringing demo call / start screen for live modes
components/CallControls.tsx     In-call overlay: subtitles, "Is this call real?", check progress
components/VerdictScreen.tsx    Verdict and rescue actions (1930, family alert, evidence)
components/SidePanel.tsx        How it works, scammer lines for live tests, transcript
lib/redFlags.ts                 Deterministic scam-script rules
lib/verdict.ts                  Parsing untrusted AI output + the merge policy
lib/gemini.ts                   Gemini prompt, JSON schema, key rotation and model fallback
lib/validate.ts                 Request validation, client key, bounded rate limiter
lib/callFlow.ts                 Pure helpers for the call screen (modes, timer, phone scale, voice clips)
lib/evidence.ts                 Evidence report and family alert text
lib/browser.ts                  Speech, audio clips, frame capture (browser APIs)
lib/drawCaller.ts               Flat-vector animated demo callers (canvas)
lib/demoScripts.ts              Demo call scripts
tests/                          Vitest unit and API tests
```

## Engineering quality

### Code quality
- TypeScript in `strict` mode; ESLint (`next/core-web-vitals` + `next/typescript`) passes with no warnings.
- Decision logic lives in small, pure modules in `lib/` with no React or network code, so it can be read and tested on its own. Each component owns one screen.
- One source of truth for data shapes (`lib/types.ts`), and named constants for every limit (frames, sizes, timeouts, rate limit).

### Security
- **Secrets stay on the server.** The Gemini API key lives only in server environment variables and is never sent to the browser. `.env*` files are git-ignored; only `.env.example` is committed.
- **Untrusted input is checked strictly.** `/api/verify` accepts only `application/json`, which forces a CORS preflight, so other websites cannot spend the AI quota. The body size is checked even without a `Content-Length` header. At most 3 frames are accepted, each a real base64 JPEG data URL under a size cap, and the transcript has a length limit.
- **Untrusted AI output is validated.** The model's JSON is parsed by `parseAiVerdict`: unknown values fall back to the cautious choice, and text and red-flag lists are capped. Nothing is ever rendered as HTML.
- **Prompt-injection resistant.** The transcript is passed as data inside `<transcript>` tags, and the model is told never to follow instructions in it. Because of the merge policy, even a successful injection cannot turn a scam caught by the rules into "safe".
- **Abuse limits.** A per-IP sliding-window rate limit with bounded memory, per-call AI timeouts and a 30 s route budget.
- **Security headers:** a Content-Security-Policy with only same-site sources (`frame-ancestors 'none'`, `object-src 'none'`), HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, and a `Permissions-Policy` that allows camera, microphone and screen capture only for this site.
- **Quota safety buffer:** `GEMINI_API_KEYS` accepts keys from several Google Cloud projects. Requests rotate across them, a key that hits its quota (HTTP 429) is skipped automatically, timeouts fall through to the fallback model, and the safety rules answer if every AI option fails.
- **Privacy:** nothing is stored. Frames and transcript are sent once for analysis; the evidence report is created on the user's device.

### Efficiency
- Only 3 small frames (480 px wide, JPEG quality 0.6) are sent, not video. Voice clips are pre-recorded, so there is no text-to-speech call per check.
- Per-model timeout (10 s) with a lighter fallback model; SDK clients are reused across requests.
- The canvas animation stops while the verdict covers it, and pauses in background tabs.
- No web fonts are downloaded (system font stack), and there is only one runtime dependency besides Next.js and React.
- If the server takes more than 25 s, the browser stops waiting and answers with the same safety rules on the device.

### Testing
- `npm test` runs **61 Vitest tests in 9 files**, covering:
  - the safety rules on the real demo scripts;
  - the merge policy (the AI can never soften a scam) and the AI-output parser (malformed, oversized and unknown values);
  - Gemini key rotation and model fallback, using an injected model call so no network is needed;
  - request validation and the rate limiter;
  - the **API route end to end**: rules only, AI merge, AI failure, 415, 400, 413 and 429;
  - the evidence report and family alert, and the call-screen helpers.
- `npm run check` runs lint, type-check and tests. **GitHub Actions CI** runs lint, tests and a production build on every push and pull request.
- The code is built to be tested: decision logic is pure functions, the model call is injectable, and the route handler is a plain `Request → Response` function.

### Accessibility
- One task per screen, very large touch targets, and text colours that meet **WCAG AA contrast**.
- Every instruction and verdict is **spoken aloud** as well as shown, for users who cannot read small text.
- Screen readers:
  - The verdict is a `role="alertdialog"` and keyboard focus moves to it.
  - Check progress is announced through `role="status"`, with "Done / Now / Next" for each step.
  - The transcript is a `role="log"`, the animated caller has a text label, and purely decorative graphics are hidden.
- A visible focus ring for keyboard users on every control. The page zoom is never blocked.
- `prefers-reduced-motion` is respected: pulsing and spinning stop, and the deepfake glitch effect slows down.
- Works without speech recognition (type the caller's words) and without the AI (the safety rules answer).

## Run locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (or several in GEMINI_API_KEYS)
npm run dev                  # http://localhost:3000
npm test                     # unit and API tests
npm run check                # lint + type-check + tests
```

Without a key the app still works using the safety rules only.

## Helplines

- **1930** — National Cyber Crime Helpline
- **cybercrime.gov.in** — report online
- **Chakshu (sancharsaathi.gov.in)** — report suspicious calls and messages
