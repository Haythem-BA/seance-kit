// The Intensity_Function (pure). Uses no time, random value, Medium_Signal, Shake_Window or
// Lit_Until, and never changes its argument.
//
// Requirements: 3.1 to 3.6, 3.9.
import { clamp01 } from "../look/blend.ts";
import { INTENSITY_STEPS } from "../constants.ts";
import { LOW_CANDLE_FRACTION } from "../look/motion.ts";
import type { Phase } from "./rules.ts";

/** What the Intensity_Function reads from a Round_State, plus the Candle_Start in effect. */
export type IntensityInput = {
  phase: Phase;
  spelled: number;
  nameLength: number;
  candle: number;
  candleStart: number;
};

/** The Letter_Part: min(1, spelled / (nameLength − 1)). */
export function letterPart(spelled: number, nameLength: number): number {
  return Math.min(1, spelled / (nameLength - 1));
}

/**
 * The Candle_Part: 0 at or above Low_Candle_Fraction × Candle_Start, rising to 1 at a Candle_Time
 * of 0. NaN gives 0, a value ≤ 0 (including −Infinity) gives 1, and +Infinity gives 0.
 */
export function candlePart(candle: number, candleStart: number): number {
  if (Number.isNaN(candle)) return 0;
  if (candle <= 0) return 1;
  return clamp01((LOW_CANDLE_FRACTION - candle / candleStart) / LOW_CANDLE_FRACTION);
}

/**
 * The Intensity: 0 outside Playing, otherwise min(1, max(Letter_Part, Candle_Part)). A NaN Candle_Time
 * gives the Letter_Part, because its Candle_Part is 0.
 */
export function intensityOf(a: IntensityInput): number {
  if (a.phase !== "playing") return 0;
  return Math.min(1, Math.max(letterPart(a.spelled, a.nameLength), candlePart(a.candle, a.candleStart)));
}

/** The Intensity in twentieths, as the Intensity_Notice sends it: a whole number from 0 to 20. */
export function toTwentieths(i: number): number {
  return Math.round(clamp01(i) * INTENSITY_STEPS);
}
