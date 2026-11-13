import { describe, expect, it } from "vitest";
import { clampAngle, delayText, dragToAngles, tiltToAngles } from "./test-pad.ts";

describe("test-pad helpers", () => {
  it("maps pad corners and centre to [-90..90]", () => {
    expect(dragToAngles(0, 0, 200, 100)).toEqual([-90, -90]);
    expect(dragToAngles(100, 50, 200, 100)).toEqual([0, 0]);
    expect(dragToAngles(200, 100, 200, 100)).toEqual([90, 90]);
  });

  it("clamps points outside the pad and handles an empty pad", () => {
    expect(dragToAngles(-50, 500, 200, 100)).toEqual([-90, 90]);
    expect(dragToAngles(10, 10, 0, 0)).toEqual([0, 0]);
  });

  it("clamps tilt and treats null as 0", () => {
    expect(tiltToAngles(120, -200)).toEqual([90, -90]);
    expect(tiltToAngles(null, null)).toEqual([0, 0]);
    expect(clampAngle(Number.NaN)).toBe(0);
  });

  it("formats the delay sample", () => {
    expect(delayText(null)).toBe("Delay: –");
    expect(delayText(18.4)).toBe("Delay: 18 ms");
  });
});
