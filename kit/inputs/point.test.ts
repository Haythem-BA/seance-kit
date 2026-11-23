import { describe, expect, it } from "vitest";
import {
  CENTER_VALUE,
  SPEED_FACTORS,
  aimAngles,
  aimTarget,
  deadZone,
  dragStep,
  isSpeedSetting,
  motionDt,
  pickAxis,
  pointGain,
  pointStep,
  rateFilterStep,
  smoothStep,
  wrapDeg,
} from "./point.ts";
import type { AimPair } from "./point.ts";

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
describe("aimAngles", () => {
  it("gives yaw 0 and pitch 0 for the back when the phone is upright", () => {
    const back = aimAngles(0, 90, 0).back;
    expect(back.yaw).toBeCloseTo(0, 9);
    expect(back.pitch).toBeCloseTo(0, 9);
  });

  it("gives back yaw -30 after alpha 30 with the phone upright", () => {
    expect(aimAngles(30, 90, 0).back.yaw).toBeCloseTo(-30, 9);
  });

  it("gives back pitch 10 when beta is 100", () => {
    expect(aimAngles(0, 100, 0).back.pitch).toBeCloseTo(10, 9);
  });

  it("gives top yaw -20 after alpha 20 with the phone flat", () => {
    expect(aimAngles(20, 0, 0).top.yaw).toBeCloseTo(-20, 9);
  });

  it("gives top pitch 10 when beta is 10", () => {
    expect(aimAngles(0, 10, 0).top.pitch).toBeCloseTo(10, 9);
  });
});

describe("pickAxis", () => {
  it("picks the back when the phone is upright", () => {
    expect(pickAxis(aimAngles(0, 90, 0))).toBe("back");
  });

  it("picks the top when the phone is held like a remote", () => {
    expect(pickAxis(aimAngles(0, 10, 0))).toBe("top");
  });
});

describe("wrapDeg", () => {
  it("wraps 190 to -170", () => {
    expect(wrapDeg(190)).toBe(-170);
  });

  it("wraps -190 to 170", () => {
    expect(wrapDeg(-190)).toBe(170);
  });

  it("wraps 180 to -180", () => {
    expect(wrapDeg(180)).toBe(-180);
  });

  it("wraps 359 to -1", () => {
    expect(wrapDeg(359)).toBe(-1);
  });
});

describe("aimTarget", () => {
  const top = (yaw: number, pitch: number): AimPair => ({
    back: { yaw: 0, pitch: 0 },
    top: { yaw, pitch },
  });
  const ref = { axis: "top", yaw0: 0, pitch0: 0 } as const;

  it("moves x to 0.6 for a yaw of 8 at Normal speed", () => {
    const [x] = aimTarget(top(8, 0), ref, 1);
    expect(x).toBeCloseTo(0.6, 12);
  });

  it("moves y to 0.4 for a pitch of 4.6 at Normal speed", () => {
    const [, y] = aimTarget(top(0, 4.6), ref, 1);
    expect(y).toBeCloseTo(0.4, 12);
  });

  it("clamps x to 1 for a yaw of 100", () => {
    const [x] = aimTarget(top(100, 0), ref, 1);
    expect(x).toBe(1);
  });

  it("gives x 0.75 for yaw -170 from a Reference yaw of 170", () => {
    const ref170 = { axis: "top", yaw0: 170, pitch0: 0 } as const;
    const [x] = aimTarget(top(-170, 0), ref170, 1);
    expect(x).toBeCloseTo(0.75, 12);
  });

  it("gives x about 0.643 for a yaw of 8 at Fast span scale 0.7", () => {
    const [x] = aimTarget(top(8, 0), ref, 0.7);
    expect(x).toBeCloseTo(0.643, 3);
  });
});

describe("smoothStep", () => {
  it("moves a quarter of the way to the target", () => {
    const [x, y] = smoothStep([0.5, 0.5], [0.9, 0.5]);
    expect(x).toBeCloseTo(0.6, 12);
    expect(y).toBe(0.5);
  });

  it("returns the same object when the target is the current value", () => {
    const p = [0.6, 0.5] as const;
    expect(smoothStep(p, [0.6, 0.5])).toBe(p);
  });
});
