import { describe, expect, it } from "vitest";
import {
  CENTER_VALUE,
  SPEED_FACTORS,
  deadZone,
  dragStep,
  isSpeedSetting,
  motionDt,
  pointGain,
  pointStep,
  rateFilterStep,
} from "./point.ts";

describe("deadZone", () => {
  it("gives 0 for rates at or inside the Dead_Zone", () => {
    expect(deadZone(1.9)).toBe(0);
    expect(deadZone(2)).toBe(0);
    expect(deadZone(-2)).toBe(0);
  });

  it("shifts bigger rates toward 0 by the Dead_Zone", () => {
    expect(deadZone(5)).toBe(3);
    expect(deadZone(-5)).toBe(-3);
  });

  it("gives 0 for NaN", () => {
    expect(deadZone(Number.NaN)).toBe(0);
  });
});

describe("pointGain", () => {
  it("gives 0.5 at and below 10 deg/s", () => {
    expect(pointGain(5)).toBe(0.5);
  });

  it("is on the straight line between 10 and 120 deg/s", () => {
    expect(pointGain(65)).toBeCloseTo(1.05, 12);
  });

  it("gives 1.6 at and above 120 deg/s", () => {
    expect(pointGain(200)).toBe(1.6);
  });

  it("gives 0.5 for NaN", () => {
    expect(pointGain(Number.NaN)).toBe(0.5);
  });
});

describe("pointStep", () => {
  it("moves x left for positive gamma and clamps at 0", () => {
    // g = 40, size 40, Gain 0.8: x = 0.5 - 40 * 1 * 0.8 / 40 = -0.3, clamped to 0
    expect(pointStep(CENTER_VALUE, 42, 0, 1, 1)).toEqual([0, 0.5]);
  });

  it("moves x and y by the design formula with the Gain", () => {
    // g = -10, b = 5, size sqrt(125) gives Gain about 0.5118
    const [x, y] = pointStep(CENTER_VALUE, -12, 7, 0.1, 1);
    expect(x).toBeCloseTo(0.5128, 3);
    expect(y).toBeCloseTo(0.5128, 3);
  });

  it("returns the same object when the rates are inside the Dead_Zone", () => {
    const p = [0.3, 0.7] as const;
    expect(pointStep(p, 1.9, 0, 0.1, 1)).toBe(p);
    expect(pointStep(p, -1.9, 1.9, 0.1, 1)).toBe(p);
  });

  it("returns the same object for rates of 2 and -2", () => {
    const p = [0.3, 0.7] as const;
    expect(pointStep(p, 2, -2, 0.1, 1)).toBe(p);
  });

  it("clamps big moves to 0 and 1", () => {
    expect(pointStep(CENTER_VALUE, -1000, 1000, 0.1, 2)).toEqual([1, 1]);
    expect(pointStep(CENTER_VALUE, 1000, -1000, 0.1, 2)).toEqual([0, 0]);
  });
});

describe("rateFilterStep", () => {
  it("gives the raw rate when there is no state yet", () => {
    const r = rateFilterStep(null, 42, 1 / 60);
    expect(r.rate).toBe(42);
    expect(r.state).toEqual({ x: 42, dx: 0 });
  });

  it("keeps the state when dt is 0", () => {
    const s = { x: 10, dx: 3 };
    const r = rateFilterStep(s, 100, 0);
    expect(r.state).toBe(s);
    expect(r.rate).toBe(10);
  });

  it("keeps a constant rate the same", () => {
    let s = rateFilterStep(null, 30, 1 / 60).state;
    let last = 0;
    for (let i = 0; i < 10; i++) {
      const r = rateFilterStep(s, 30, 1 / 60);
      s = r.state;
      last = r.rate;
    }
    expect(last).toBeCloseTo(30, 12);
  });

  it("moves a jump from 0 to 100 partway, with a bigger share than a jump from 0 to 1", () => {
    const dt = 1 / 60;
    const big = rateFilterStep({ x: 0, dx: 0 }, 100, dt).rate;
    const small = rateFilterStep({ x: 0, dx: 0 }, 1, dt).rate;
    expect(big).toBeGreaterThan(0);
    expect(big).toBeLessThan(100);
    expect(big / 100).toBeGreaterThan(small / 1);
  });
});

describe("motionDt", () => {
  it("gives 1/60 for the first reading", () => {
    expect(motionDt(null, 12345)).toBeCloseTo(1 / 60, 12);
  });

  it("caps a 500 ms gap at 0.1 s", () => {
    expect(motionDt(0, 500)).toBeCloseTo(0.1, 12);
  });

  it("gives 0.02 s for a 20 ms gap", () => {
    expect(motionDt(0, 20)).toBeCloseTo(0.02, 12);
  });
});

describe("speed settings", () => {
  it("has factors 0.5, 1 and 2", () => {
    expect(SPEED_FACTORS).toEqual({ slow: 0.5, normal: 1, fast: 2 });
  });

  it("rejects a value that is not a speed setting", () => {
    expect(isSpeedSetting("turbo")).toBe(false);
    expect(isSpeedSetting("toString")).toBe(false);
    expect(isSpeedSetting("fast")).toBe(true);
  });
});

describe("dragStep", () => {
  it("moves x by 0.1 for a 10 px drag on a 100 px pad", () => {
    const [x, y] = dragStep(CENTER_VALUE, 10, 0, 100, 100, 1);
    expect(x).toBeCloseTo(0.6, 12);
    expect(y).toBe(0.5);
  });

  it("moves nothing on a 0-wide pad", () => {
    const p = [0.5, 0.5] as const;
    expect(dragStep(p, 10, 10, 0, 100, 1)).toBe(p);
  });
});
