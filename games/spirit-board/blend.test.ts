import { describe, expect, it } from "vitest";
import { advanceCycle, blend, clamp01, easeIntensity, wrap01 } from "./blend.ts";
import { INTENSITY_EASE_MS } from "./motion.ts";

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
