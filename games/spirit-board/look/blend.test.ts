import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { advanceCycle, blend, clamp01, EASE_SNAP_TOLERANCE, easeIntensity, wrap01 } from "./blend.ts";
import { INTENSITY_EASE_MS } from "./motion.ts";
import { calmFrenzyArb } from "../test-arbitraries.ts";

/** An Intensity value in [0, 1], the ends drawn often. */
const insideArb: fc.Arbitrary<number> = fc.oneof(
  fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  fc.constantFrom(0, -0, 1, Number.MIN_VALUE, 0.5, 1 - Number.EPSILON / 2),
);

/** An Intensity value that counts as 0: NaN, −Infinity or below 0. */
const lowArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(Number.NaN, Number.NEGATIVE_INFINITY, -Number.MAX_VALUE, -1, -Number.MIN_VALUE),
  fc.double({ max: -Number.MIN_VALUE, noNaN: true }),
);

/** An Intensity value that counts as 1: +Infinity or above 1. */
const highArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(Number.POSITIVE_INFINITY, Number.MAX_VALUE, 2, 1 + Number.EPSILON),
  fc.double({ min: 1 + Number.EPSILON, noNaN: true }),
);

describe("blend property (Requirements 2.4, 2.5, 2.6, 2.7)", () => {
  // Feature: spirit-board-look, Property 1: Blend hits both ends and stays between them
  it("hits both ends, stays between them, clamps NaN and ±Infinity, and repeats its result (2.4, 2.5, 2.6, 2.7)", () => {
    fc.assert(
      fc.property(calmFrenzyArb, insideArb, lowArb, highArb, ({ calm, frenzy }, t, low, high) => {
        // 2.5: exact ends.
        expect(blend(calm, frenzy, 0)).toBe(calm);
        expect(blend(calm, frenzy, 1)).toBe(frenzy);

        // 2.5: between the two ends, both included, within the tolerance.
        const tol = 1e-9 * Math.max(1, Math.abs(calm), Math.abs(frenzy));
        const v = blend(calm, frenzy, t);
        expect(Number.isFinite(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(Math.min(calm, frenzy) - tol);
        expect(v).toBeLessThanOrEqual(Math.max(calm, frenzy) + tol);

        // 2.6 and 2.7: out-of-range Intensity values give the ends, without throwing.
        expect(blend(calm, frenzy, low)).toBe(calm);
        expect(blend(calm, frenzy, high)).toBe(frenzy);

        // 2.4: equal arguments give equal results.
        expect(Object.is(blend(calm, frenzy, t), v)).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});

describe("advanceCycle property (Requirements 2.8, 7.8)", () => {
  /** A start cycle position in [0, 1), the ends drawn often. */
  const startArb: fc.Arbitrary<number> = fc.oneof(
    fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }),
    fc.constantFrom(0, -0, Number.MIN_VALUE, 0.5, 1 - Number.EPSILON / 2),
  );

  /** A frame time: mostly 0 to 10000 ms, sometimes 0, below 0 or not finite. */
  const dtArb: fc.Arbitrary<number> = fc.oneof(
    { weight: 4, arbitrary: fc.double({ min: 0, max: 10000, noNaN: true }) },
    {
      weight: 1,
      arbitrary: fc.constantFrom(
        0,
        -0,
        -16,
        -Number.MIN_VALUE,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ),
    },
    { weight: 1, arbitrary: fc.double({ max: -Number.MIN_VALUE, noNaN: true }) },
  );

  /** A loop length from 1 to 60000 ms, the ends drawn often. */
  const loopArb: fc.Arbitrary<number> = fc.oneof(
    fc.double({ min: 1, max: 60000, noNaN: true }),
    fc.constantFrom(1, 60000),
  );

  const framesArb = fc.array(fc.record({ dt: dtArb, loop: loopArb }), { minLength: 1, maxLength: 60 });

  // Feature: spirit-board-look, Property 2: Cycle positions stay continuous
  it("adds frame time ÷ the frame's loop length, stays in [0, 1), never resets on a loop change, and ignores bad frame times (2.8, 7.8)", () => {
    fc.assert(
      fc.property(startArb, framesArb, (start, frames) => {
        let p = start;
        let prevLoop: number | null = null;
        for (const { dt, loop } of frames) {
          const next = advanceCycle(p, dt, loop);
          const label = `p ${p}, dt ${dt}, loop ${loop}`;
          if (!Number.isFinite(dt) || dt <= 0) {
            // A frame time of 0 or less, or not finite, leaves the position unchanged.
            expect(Object.is(next, p), label).toBe(true);
          } else {
            // 2.8: previous position plus frame time ÷ this frame's loop length, wrapped.
            const sum = p + dt / loop;
            expect(next, label).toBe(wrap01(sum));
            // 2.8: no reset to 0 when the loop length changed, unless the sum is a whole number.
            if (prevLoop !== null && prevLoop !== loop && sum !== Math.floor(sum)) {
              expect(next, label).not.toBe(0);
            }
          }
          // 2.8: the position stays in [0, 1).
          expect(next, label).toBeGreaterThanOrEqual(0);
          expect(next, label).toBeLessThan(1);
          p = next;
          prevLoop = loop;
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("easeIntensity property (Requirements 3.10, 3.11)", () => {
  /** A Drawn_Intensity or target in [0, 1], the ends drawn often. */
  const levelArb: fc.Arbitrary<number> = fc.oneof(
    fc.double({ min: 0, max: 1, noNaN: true }),
    fc.constantFrom(0, -0, 1, 0.5, Number.MIN_VALUE, 1 - Number.EPSILON / 2),
  );

  /** A frame time: mostly 0 to 10000 ms, often a common frame length, sometimes 0, below 0 or not finite. */
  const dtArb: fc.Arbitrary<number> = fc.oneof(
    { weight: 3, arbitrary: fc.double({ min: 0, max: 10000, noNaN: true }) },
    { weight: 2, arbitrary: fc.constantFrom(1000 / 60, 1000 / 30, 50, 60, 100, 150, 200, 300, 600, 10000) },
    {
      weight: 1,
      arbitrary: fc.constantFrom(
        0,
        -0,
        -16,
        -Number.MIN_VALUE,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ),
    },
    { weight: 1, arbitrary: fc.double({ max: -Number.MIN_VALUE, noNaN: true }) },
  );

  const dtsArb = fc.array(dtArb, { minLength: 1, maxLength: 60 });

  // Feature: spirit-board-look, Property 4: Ease moves toward the target at a bounded speed
  it("stays between the previous value and the target, moves at most dt ÷ Intensity_Ease, never passes the target, reaches it after Intensity_Ease, and ignores bad frame times (3.10, 3.11)", () => {
    fc.assert(
      fc.property(levelArb, levelArb, dtsArb, (start, target, dts) => {
        let p = start;
        let sumMs = 0;
        for (const dt of dts) {
          const next = easeIntensity(p, target, dt, INTENSITY_EASE_MS);
          const label = `p ${p}, target ${target}, dt ${dt}, sum ${sumMs}`;
          if (!Number.isFinite(dt) || dt <= 0) {
            // 3.10: a frame time of 0 or less, or not finite, returns the previous value.
            expect(Object.is(next, p), label).toBe(true);
          } else {
            sumMs += dt;
            // 3.11: between the previous value and the target, both included.
            expect(next, label).toBeGreaterThanOrEqual(Math.min(p, target));
            expect(next, label).toBeLessThanOrEqual(Math.max(p, target));
            // 3.11: never passes the target (the side of the target stays the same or becomes 0).
            expect(Math.sign(target - next) * Math.sign(target - p), label).toBeGreaterThanOrEqual(0);
            // 3.10, 3.11: changes by at most dt ÷ Intensity_Ease in one call, plus the snap
            // tolerance: the Ease returns the target when the distance left is within the step
            // plus EASE_SNAP_TOLERANCE.
            expect(Math.abs(next - p), label).toBeLessThanOrEqual(dt / INTENSITY_EASE_MS + EASE_SNAP_TOLERANCE);
            // 3.11: once the frame times add up to Intensity_Ease or more, the result is the target.
            if (sumMs >= INTENSITY_EASE_MS) {
              // `===`, so 0 and −0 count as the same Drawn_Intensity.
              expect(next === target, `${label}, next ${next}`).toBe(true);
            }
          }
          p = next;
        }
      }),
      {
        numRuns: 200,
        // Six 100 ms frames add up to exactly Intensity_Ease, so the sixth result must be the target.
        examples: [[0, 1, [100, 100, 100, 100, 100, 100]]],
      },
    );
  });
});

describe("blend (Requirements 2.4 to 2.7)", () => {
  it("blend(10, 20, 0.5) is 15 (2.4)", () => {
    expect(blend(10, 20, 0.5)).toBe(15);
  });

  it("returns the Calm_Value exactly at 0 and the Frenzy_Value exactly at 1 (2.5)", () => {
    expect(blend(0.1, 0.7, 0)).toBe(0.1);
    expect(blend(0.1, 0.7, 1)).toBe(0.7);
    expect(blend(900, 330, 1)).toBe(330);
  });

  it("NaN, −Infinity and −1 give the Calm_Value without throwing (2.6)", () => {
    for (const t of [Number.NaN, Number.NEGATIVE_INFINITY, -1]) {
      expect(blend(10, 20, t), String(t)).toBe(10);
    }
  });

  it("+Infinity and 2 give the Frenzy_Value without throwing (2.7)", () => {
    for (const t of [Number.POSITIVE_INFINITY, 2]) {
      expect(blend(10, 20, t), String(t)).toBe(20);
    }
  });

  it("clamp01 maps NaN and −Infinity to 0, +Infinity to 1 and keeps values inside [0, 1] (2.6, 2.7)", () => {
    expect(clamp01(Number.NaN)).toBe(0);
    expect(clamp01(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(0.25)).toBe(0.25);
    expect(clamp01(3)).toBe(1);
    expect(clamp01(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe("easeIntensity (Requirement 3.10)", () => {
  it("one step of 300 ms from 0 toward 1 gives 0.5 (3.10)", () => {
    expect(easeIntensity(0, 1, 300, INTENSITY_EASE_MS)).toBe(0.5);
  });

  it("a long step stops at the target, in both directions (3.10)", () => {
    expect(easeIntensity(0, 1, 5000, INTENSITY_EASE_MS)).toBe(1);
    expect(easeIntensity(1, 0.25, 5000, INTENSITY_EASE_MS)).toBe(0.25);
  });

  it("six 100 ms frames from 0 toward 1 give exactly 1 (3.10)", () => {
    let p = 0;
    for (let i = 0; i < 6; i++) p = easeIntensity(p, 1, 100, INTENSITY_EASE_MS);
    expect(p).toBe(1);
  });

  it("a frame time of 0, below 0 or not finite returns the previous Drawn_Intensity (3.10)", () => {
    for (const dt of [0, -16, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(easeIntensity(0.4, 1, dt, INTENSITY_EASE_MS), String(dt)).toBe(0.4);
    }
  });
});

describe("advanceCycle and wrap01 (Requirement 2.8)", () => {
  it("a changed loop length keeps the cycle position and adds the frame time ÷ the new loop length (2.8)", () => {
    const p1 = advanceCycle(0, 450, 900);
    expect(p1).toBe(0.5);
    // The loop length drops from 900 to 330 ms: the position goes on from 0.5, not from 0.
    const p2 = advanceCycle(p1, 33, 330);
    expect(p2).toBeCloseTo(0.6, 12);
  });

  it("wraps into 0 up to but not including 1 (2.8)", () => {
    expect(advanceCycle(0.75, 500, 1000)).toBeCloseTo(0.25, 12);
    expect(advanceCycle(0.5, 500, 1000)).toBe(0);
    expect(wrap01(2.25)).toBe(0.25);
    expect(wrap01(-0.25)).toBe(0.75);
  });

  it("a frame time or loop length that is 0, below 0 or not finite keeps the cycle position (2.8)", () => {
    for (const dt of [0, -16, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(advanceCycle(0.3, dt, 900), `dt ${dt}`).toBe(0.3);
    }
    for (const loop of [0, -900, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(advanceCycle(0.3, 16, loop), `loop ${loop}`).toBe(0.3);
    }
  });
});
