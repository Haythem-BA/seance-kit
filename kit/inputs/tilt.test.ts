import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { angleDouble } from "./test-arbitraries.ts";
import { dragToValue, roundAngle, tiltToValue } from "./tilt.ts";

describe("roundAngle", () => {
  it("rounds halves toward +90", () => {
    expect(roundAngle(45.5)).toBe(46);
    expect(roundAngle(-45.5)).toBe(-45);
  });

  it("clamps at ±90", () => {
    expect(roundAngle(120)).toBe(90);
    expect(roundAngle(-120)).toBe(-90);
  });

  it("turns -0 into 0", () => {
    expect(Object.is(roundAngle(-0), 0)).toBe(true);
    expect(Object.is(roundAngle(-0.4), 0)).toBe(true);
  });

  it("maps non-finite values to 0", () => {
    expect(roundAngle(NaN)).toBe(0);
    expect(roundAngle(Infinity)).toBe(0);
    expect(roundAngle(-Infinity)).toBe(0);
  });
});

describe("tiltToValue", () => {
  it("rounds gamma and beta", () => {
    expect(tiltToValue(45.5, -45.5)).toEqual([46, -45]);
  });
});

describe("dragToValue", () => {
  it("maps centre and corners", () => {
    expect(dragToValue(50, 100, 100, 200)).toEqual([0, 0]);
    expect(dragToValue(0, 0, 100, 200)).toEqual([-90, -90]);
    expect(dragToValue(100, 0, 100, 200)).toEqual([90, -90]);
    expect(dragToValue(0, 200, 100, 200)).toEqual([-90, 90]);
    expect(dragToValue(100, 200, 100, 200)).toEqual([90, 90]);
  });

  it("clamps points outside the pad", () => {
    expect(dragToValue(-50, 500, 100, 200)).toEqual([-90, 90]);
  });

  it("gives [0, 0] for an empty pad", () => {
    expect(dragToValue(10, 10, 0, 100)).toEqual([0, 0]);
    expect(dragToValue(10, 10, 100, 0)).toEqual([0, 0]);
    expect(dragToValue(10, 10, -5, 100)).toEqual([0, 0]);
  });
});

// Feature: controller, Property 1: Tilt mapping is total, in range and rounds halves up
describe("Property 1: tilt mapping", () => {
  // Reference result: non-finite is 0, otherwise clamp, then round with halves toward +90.
  function expected(v: number): number {
    if (!Number.isFinite(v)) return 0;
    const c = Math.min(90, Math.max(-90, v));
    const lo = Math.floor(c);
    const r = c - lo >= 0.5 ? lo + 1 : lo;
    return r === 0 ? 0 : r;
  }

  it("returns whole numbers in -90..90, maps non-finite and -0 to 0, rounds halves up", () => {
    /** **Validates: Requirements 1.1, 1.3, 1.12, 12.1** */
    fc.assert(
      fc.property(angleDouble, angleDouble, (gamma, beta) => {
        const out = tiltToValue(gamma, beta);
        expect(out).toHaveLength(2);
        [gamma, beta].forEach((input, i) => {
          const v = out[i]!;
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(-90);
          expect(v).toBeLessThanOrEqual(90);
          expect(Object.is(v, -0)).toBe(false);
          if (!Number.isFinite(input)) expect(v).toBe(0);
          expect(v).toBe(expected(input));
        });
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: controller, Property 2: Drag_Pad mapping is linear and clamped
describe("Property 2: Drag_Pad mapping", () => {
  // Reference: clamp of p/size*180-90, then round halves toward +90, -0 to 0.
  function expectedAxis(p: number, size: number): number {
    const c = Math.min(90, Math.max(-90, (p / size) * 180 - 90));
    const lo = Math.floor(c);
    const r = c - lo >= 0.5 ? lo + 1 : lo;
    return r === 0 ? 0 : r;
  }

  const size = fc.double({ min: 1, max: 5000, noNaN: true });
  // Offset as a fraction of the size: below 0 and above 1 fall outside the pad.
  const frac = fc.double({ min: -2, max: 3, noNaN: true });

  it("is linear, clamps outside positions, and returns whole numbers in -90..90", () => {
    /** **Validates: Requirements 1.8** */
    fc.assert(
      fc.property(size, size, frac, frac, (w, h, fx, fy) => {
        const px = fx * w;
        const py = fy * h;
        const out = dragToValue(px, py, w, h);
        expect(out).toEqual([expectedAxis(px, w), expectedAxis(py, h)]);
        for (const v of out) {
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(-90);
          expect(v).toBeLessThanOrEqual(90);
          expect(Object.is(v, -0)).toBe(false);
        }
        // Edges, centre, and clamping of outside positions.
        expect(dragToValue(0, 0, w, h)).toEqual([-90, -90]);
        expect(dragToValue(w, h, w, h)).toEqual([90, 90]);
        expect(dragToValue(w / 2, h / 2, w, h)).toEqual([0, 0]);
        if (fx < 0) expect(out[0]).toBe(-90);
        if (fx > 1) expect(out[0]).toBe(90);
        if (fy < 0) expect(out[1]).toBe(-90);
        if (fy > 1) expect(out[1]).toBe(90);
      }),
      { numRuns: 200 },
    );
  });
});
