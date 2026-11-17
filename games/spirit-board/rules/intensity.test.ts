import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CANDLE_START_MS, INTENSITY_STEPS } from "../constants.ts";
import type { IntensityInput } from "./intensity.ts";
import { candlePart, intensityOf, letterPart, toTwentieths } from "./intensity.ts";
import { LOW_CANDLE_FRACTION } from "../look/motion.ts";
import type { Phase } from "./rules.ts";
import { candleTimeArb, intensityArgArb } from "../test-arbitraries.ts";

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

/** Freezes a value and every object inside it. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

/** The Intensity as Requirement 3 defines it, written out without the module's helpers. */
function expectedIntensity(a: IntensityInput): number {
  if (a.phase !== "playing") return 0;
  const letter = Math.min(1, a.spelled / (a.nameLength - 1));
  let candle: number;
  if (Number.isNaN(a.candle)) candle = 0;
  else if (a.candle <= 0) candle = 1;
  else candle = Math.min(1, Math.max(0, (LOW_CANDLE_FRACTION - a.candle / a.candleStart) / LOW_CANDLE_FRACTION));
  return Math.min(1, Math.max(letter, candle));
}

// Feature: spirit-board-look, Property 3: Intensity matches its definition and never falls the wrong way
describe("Property 3: Intensity matches its definition and never falls the wrong way (3.1, 3.2, 3.4, 3.5, 3.6, 3.9)", () => {
  it("returns a finite value in [0, 1] equal to its definition, leaves the frozen argument unchanged and repeats itself (3.1, 3.2, 3.4, 3.5, 3.6, 3.9)", () => {
    fc.assert(
      fc.property(intensityArgArb, (raw) => {
        const copy = { ...raw };
        const a = deepFreeze({ ...raw });
        const got = intensityOf(a);
        expect(Number.isFinite(got)).toBe(true);
        expect(got).toBeGreaterThanOrEqual(0);
        expect(got).toBeLessThanOrEqual(1);
        expect(got).toBe(expectedIntensity(a));
        if (a.phase !== "playing") expect(got).toBe(0);
        else if (Number.isNaN(a.candle)) expect(got).toBe(letterPart(a.spelled, a.nameLength));
        else if (a.spelled === a.nameLength - 1) expect(got).toBe(1);
        else if (a.spelled === 0) expect(got).toBe(candlePart(a.candle, a.candleStart));
        expect(a).toEqual(copy);
        expect(intensityOf(a)).toBe(got);
        expect(intensityOf({ ...copy })).toBe(got);
      }),
      { numRuns: 300 },
    );
  });

  it("never falls when the Spelled_Letters count grows or the Candle_Time falls, for a Candle_Time that is not NaN (3.5)", () => {
    const notNaN = candleTimeArb.filter((c) => !Number.isNaN(c));
    fc.assert(
      fc.property(intensityArgArb, notNaN, notNaN, (raw, c1, c2) => {
        const lower = Math.min(c1, c2);
        const higher = Math.max(c1, c2);
        const atHigher = deepFreeze({ ...raw, candle: higher });
        const atLower = deepFreeze({ ...raw, candle: lower });
        expect(intensityOf(atLower)).toBeGreaterThanOrEqual(intensityOf(atHigher));
        if (raw.spelled < raw.nameLength - 1) {
          const more = deepFreeze({ ...raw, candle: higher, spelled: raw.spelled + 1 });
          expect(intensityOf(more)).toBeGreaterThanOrEqual(intensityOf(atHigher));
        }
      }),
      { numRuns: 300 },
    );
  });

  it("holds the examples 45000 → 0, 22500 → 0.5 and 0 → 1 with 0 letters (3.9)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 4, max: 6 }), (nameLength) => {
        const at = (candle: number) =>
          intensityOf(deepFreeze<IntensityInput>({ phase: "playing", spelled: 0, nameLength, candle, candleStart: CANDLE_START_MS }));
        expect(at(45_000)).toBe(0);
        expect(at(22_500)).toBe(0.5);
        expect(at(0)).toBe(1);
      }),
      { numRuns: 100 },
    );
  });
});
