import { describe, expect, it } from "vitest";
import {
  CENTER_VALUE,
  SPEED_FACTORS,
  aimAngles,
  aimTarget,
  dragStep,
  isSpeedSetting,
  pickAxis,
  smoothStep,
  wrapDeg,
} from "./point.ts";
import type { AimPair } from "./point.ts";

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
