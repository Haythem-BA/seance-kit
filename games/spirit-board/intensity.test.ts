import { describe, expect, it } from "vitest";
import { CANDLE_START_MS, INTENSITY_STEPS } from "./constants.ts";
import type { IntensityInput } from "./intensity.ts";
import { candlePart, intensityOf, letterPart, toTwentieths } from "./intensity.ts";
import type { Phase } from "./rules.ts";

/** An Intensity_Function argument with the starting Candle_Start. */
function input(phase: Phase, spelled: number, nameLength: number, candle: number): IntensityInput {
  return { phase, spelled, nameLength, candle, candleStart: CANDLE_START_MS };
}

const NAME_LENGTHS = [4, 5, 6];
/** Candle_Times from far above Candle_Start down to −Infinity, plus NaN. */
const ALL_CANDLES = [
  Number.POSITIVE_INFINITY,
  1e12,
  CANDLE_START_MS + 1,
  CANDLE_START_MS,
  90_000,
  45_000,
  30_000,
  22_500,
  1,
  0,
  -5,
  Number.NEGATIVE_INFINITY,
  Number.NaN,
];

describe("intensityOf", () => {
  it("returns 0 in Lobby, Won and Lost for every Spelled_Letters count, Ghost_Name length and Candle_Time (3.2)", () => {
    const phases: Phase[] = ["lobby", "won", "lost"];
    for (const phase of phases)
      for (const len of NAME_LENGTHS)
        for (let spelled = 0; spelled < len; spelled++)
          for (const candle of ALL_CANDLES) expect(intensityOf(input(phase, spelled, len, candle))).toBe(0);
  });

  it("returns 0 at the Round start and at every Candle_Time from 45000 ms up with 0 letters (3.3)", () => {
    const candles = [CANDLE_START_MS, 45_000, 45_000.5, 60_000, CANDLE_START_MS + 1, 1e12, Number.POSITIVE_INFINITY];
    for (const len of NAME_LENGTHS)
      for (const candle of candles) expect(intensityOf(input("playing", 0, len, candle))).toBe(0);
  });

  it("returns 1 with one letter left at every Candle_Time (3.4)", () => {
    for (const len of NAME_LENGTHS)
      for (const candle of ALL_CANDLES) expect(intensityOf(input("playing", len - 1, len, candle))).toBe(1);
  });

  it("returns the Candle_Part with 0 letters: 45000 → 0, 22500 → 0.5, 0 and −5 → 1 (3.9)", () => {
    for (const len of NAME_LENGTHS) {
      expect(intensityOf(input("playing", 0, len, 45_000))).toBe(0);
      expect(intensityOf(input("playing", 0, len, 22_500))).toBe(0.5);
      expect(intensityOf(input("playing", 0, len, 0))).toBe(1);
      expect(intensityOf(input("playing", 0, len, -5))).toBe(1);
      for (const candle of ALL_CANDLES.filter((c) => !Number.isNaN(c)))
        expect(intensityOf(input("playing", 0, len, candle))).toBe(candlePart(candle, CANDLE_START_MS));
    }
  });

  it("returns the Letter_Part for a NaN Candle_Time (3.5)", () => {
    for (const len of NAME_LENGTHS)
      for (let spelled = 0; spelled < len; spelled++)
        expect(intensityOf(input("playing", spelled, len, Number.NaN))).toBe(letterPart(spelled, len));
    expect(intensityOf(input("playing", 2, 5, Number.NaN))).toBe(0.5);
  });

  it("returns the larger of the Letter_Part and the Candle_Part, capped at 1, while Playing (3.1)", () => {
    // With a 5-letter name, 1 letter gives a Letter_Part of 0.25 and 3 give 0.75; 22500 ms gives a
    // Candle_Part of 0.5.
    expect(intensityOf(input("playing", 1, 5, 22_500))).toBe(0.5);
    expect(intensityOf(input("playing", 3, 5, 22_500))).toBe(0.75);
  });

  it("leaves its argument unchanged and returns equal results for equal arguments (3.6)", () => {
    const a = Object.freeze(input("playing", 2, 6, 30_000));
    const first = intensityOf(a);
    expect(intensityOf(a)).toBe(first);
    expect(intensityOf({ ...a })).toBe(first);
    expect(a).toEqual(input("playing", 2, 6, 30_000));
  });
});

describe("candlePart", () => {
  it("gives 0 for NaN and +Infinity and 1 for −Infinity (3.5)", () => {
    expect(candlePart(Number.NaN, CANDLE_START_MS)).toBe(0);
    expect(candlePart(Number.POSITIVE_INFINITY, CANDLE_START_MS)).toBe(0);
    expect(candlePart(Number.NEGATIVE_INFINITY, CANDLE_START_MS)).toBe(1);
  });
});

describe("toTwentieths", () => {
  it("gives whole numbers from 0 to 20, the Intensity rounded to the nearest 0.05 for the Intensity_Notice (20.7)", () => {
    const cases: [number, number][] = [
      [0, 0],
      [0.05, 1],
      [0.5, 10],
      [0.6, 12],
      [0.74, 15],
      [1, INTENSITY_STEPS],
      [-1, 0],
      [2, INTENSITY_STEPS],
      [Number.NaN, 0],
      [Number.NEGATIVE_INFINITY, 0],
      [Number.POSITIVE_INFINITY, INTENSITY_STEPS],
    ];
    for (const [i, want] of cases) expect(toTwentieths(i), String(i)).toBe(want);
    for (let k = 0; k <= 1000; k++) {
      const n = toTwentieths(k / 1000);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(INTENSITY_STEPS);
    }
  });
});
