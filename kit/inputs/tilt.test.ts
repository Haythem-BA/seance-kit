import { describe, expect, it } from "vitest";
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
