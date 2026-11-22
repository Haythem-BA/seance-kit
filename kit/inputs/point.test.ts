import { describe, expect, it } from "vitest";
import {
  CENTER_VALUE,
  SPEED_FACTORS,
  dragStep,
  isSpeedSetting,
  motionDt,
  pointStep,
} from "./point.ts";

describe("pointStep", () => {
  it("moves x left for positive gamma and clamps at 0", () => {
    // 0.5 - 40 * 1 * 1 / 40 = -0.5, clamped to 0
    expect(pointStep(CENTER_VALUE, 40, 0, 1, 1)).toEqual([0, 0.5]);
  });

  it("moves x and y by the design formula", () => {
    // x = 0.5 - (-10) * 0.1 / 40 = 0.525; y = 0.5 + 5 * 0.1 / 20 = 0.525
    const [x, y] = pointStep(CENTER_VALUE, -10, 5, 0.1, 1);
    expect(x).toBeCloseTo(0.525, 10);
    expect(y).toBeCloseTo(0.525, 10);
  });

  it("returns the same object when the rates are inside the Dead_Zone", () => {
    const p = [0.3, 0.7] as const;
    expect(pointStep(p, 1.9, 0, 0.1, 1)).toBe(p);
    expect(pointStep(p, -1.9, 1.9, 0.1, 1)).toBe(p);
  });

  it("clamps big moves to 0 and 1", () => {
    expect(pointStep(CENTER_VALUE, -1000, 1000, 0.1, 2)).toEqual([1, 1]);
    expect(pointStep(CENTER_VALUE, 1000, -1000, 0.1, 2)).toEqual([0, 0]);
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
