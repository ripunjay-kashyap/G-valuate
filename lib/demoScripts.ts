export interface DemoScript {
  callerName: string;
  callerSubtitle: string;
  kind: "officer" | "family";
  /** Pre-generated Gemini TTS clips live at /audio/{audioPrefix}-{i}.m4a and /audio/{audioPrefix}-reply-{i}.m4a */
  audioPrefix: string;
  opening: string[];
  replyToCheck: string[];
}

export const SCAM_CALL: DemoScript = {
  callerName: "CBI Cyber Crime",
  callerSubtitle: "Inspector Rajesh Verma · Video call",
  kind: "officer",
  audioPrefix: "scam",
  opening: [
    "This is Inspector Rajesh Verma from CBI Cyber Crime, Delhi.",
    "A parcel in your name was caught at Mumbai customs with fake passports and drugs.",
    "Your Aadhaar card is linked to a money laundering case. An arrest warrant is issued against you.",
    "You are now under digital arrest. Do not hang up and stay on camera.",
    "Do not tell anyone in your family. This is a confidential investigation.",
    "To prove you are innocent, transfer your savings to the RBI verification account immediately.",
  ],
  replyToCheck: [
    "What is this? I will not do any hand waving. Don't waste my time!",
    "Do not hang up! If you disconnect, police will come to your house in ten minutes.",
  ],
};

export const FAMILY_CALL: DemoScript = {
  callerName: "Rahul (Son)",
  callerSubtitle: "Video call",
  kind: "family",
  audioPrefix: "family",
  opening: [
    "Hi Ma, it's Rahul. Just calling to check how you are feeling today.",
    "Did you take your medicines? I will visit you this Sunday with the kids.",
  ],
  replyToCheck: ["Sure Ma, look, here is my hand. Hi!", "You can call me back on my usual number anytime. Take care."],
};

export const CHALLENGE_AUDIO = "/audio/challenge.m4a";

export const CHALLENGE_TEXT =
  "Fraud Shield is checking this call. If you are a real officer or a real person, please slowly wave your open hand in front of your face, and tell us a number we can call you back on.";

/** Lines a presenter can read aloud into the mic to play the scammer in Live mode. */
export const LIVE_SCAMMER_LINES = [
  "This is Inspector Sharma from CBI. Your Aadhaar is linked to a money laundering case.",
  "You are under digital arrest. Do not hang up and do not tell your family.",
  "Transfer the money to the RBI verification account right now.",
  "(When challenged) I will not do any hand waving. Don't waste my time!",
];
