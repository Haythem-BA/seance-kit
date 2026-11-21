import type { SoundSpec } from "./sounds.ts";

/** The names a game can pass to `sound()`. */
export type SoundName = "thud" | "tick" | "chime" | "moan";

/** A vibration pattern in ms, as `navigator.vibrate` reads it: on, off, on, ... */
export type BuzzPattern = readonly number[];

export const THUD_SOUND: SoundSpec = {
  wave: "sine",
  hz: 160,
  endHz: 90,
  peak: 0.6,
  attackMs: 3,
  releaseMs: 220,
};

export const TICK_SOUND: SoundSpec = {
  wave: "triangle",
  hz: 1800,
  peak: 0.25,
  attackMs: 2,
  releaseMs: 40,
};

export const CHIME_SOUND: SoundSpec = {
  wave: "sine",
  hz: 880,
  peak: 0.4,
  attackMs: 5,
  releaseMs: 900,
};

export const MOAN_SOUND: SoundSpec = {
  wave: "sawtooth",
  hz: 240,
  endHz: 150,
  filterHz: 500,
  peak: 0.35,
  attackMs: 200,
  releaseMs: 700,
};

export const SOUNDS: Readonly<Record<SoundName, SoundSpec>> = {
  thud: THUD_SOUND,
  tick: TICK_SOUND,
  chime: CHIME_SOUND,
  moan: MOAN_SOUND,
};

/** Ghost Run snag. */
export const SNAG_BUZZ_PATTERN: BuzzPattern = [100];

/** ESCAPED (Ghost Run) and win (Spirit Board). */
export const HAPPY_BUZZ_PATTERN: BuzzPattern = [60, 60, 60, 60, 200];

/** Ghost Run LOST. */
export const LOW_BUZZ_PATTERN: BuzzPattern = [600];

/** Spirit Board lost: the existing Scare_Buzz. */
export const SCARE_BUZZ_PATTERN: BuzzPattern = [200, 100, 400];
