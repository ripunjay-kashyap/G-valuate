import { describe, expect, it } from "vitest";
import { formatCallTimer, phoneScaleFor, transcriptLines, verdictClip, verdictSpeech } from "../lib/callFlow";
import { rulesVerdict } from "../lib/redFlags";

describe("formatCallTimer", () => {
  it("formats seconds as mm:ss", () => {
    expect(formatCallTimer(0)).toBe("00:00");
    expect(formatCallTimer(75.9)).toBe("01:15");
    expect(formatCallTimer(-3)).toBe("00:00");
  });
});

describe("phoneScaleFor", () => {
  it("fits the phone to the window height on a laptop", () => {
    expect(phoneScaleFor(1440, 900)).toBe(1);
  });
  it("fits the phone to the screen width on a phone", () => {
    expect(phoneScaleFor(390, 844)).toBe(0.93);
  });
  it("never shrinks the phone below 40%", () => {
    expect(phoneScaleFor(320, 200)).toBe(0.4);
  });
});

describe("verdictClip", () => {
  it("picks the spoken clip for each kind of verdict", () => {
    expect(verdictClip(rulesVerdict("This is CBI. You are under digital arrest."))).toBe("/audio/verdict-police.m4a");
    expect(verdictClip(rulesVerdict("You are under digital arrest."))).toBe("/audio/verdict-scam.m4a");
    expect(verdictClip(rulesVerdict("Please reply urgently."))).toBe("/audio/verdict-caution.m4a");
    expect(verdictClip(rulesVerdict("Hi Ma, how are you?"))).toBe("/audio/verdict-clear.m4a");
  });
});

describe("verdictSpeech", () => {
  it("tells a scam victim not to pay and to call 1930", () => {
    const text = verdictSpeech(rulesVerdict("You are under digital arrest."));
    expect(text).toContain("Do not send any money");
    expect(text).toContain("1930");
  });
  it("reads the reason out for a calm verdict", () => {
    const v = rulesVerdict("Hi Ma, how are you?");
    expect(verdictSpeech(v)).toBe(`${v.headline} ${v.plainEnglishReason}`);
  });
});

describe("transcriptLines", () => {
  it("drops the speaker label and blank lines", () => {
    expect(transcriptLines("Caller: Hello\n\n  Caller:  Stay on camera \n")).toEqual(["Hello", "Stay on camera"]);
  });
});
