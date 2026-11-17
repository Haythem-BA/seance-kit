import { describe, expect, it } from "vitest";
import { HEART_SOUND, SCARE_SOUNDS, SCREEN_SOUNDS, WRONG_SOUND } from "./screen-sounds.ts";

describe("screen sounds", () => {
  it("match the design table", () => {
    expect(HEART_SOUND).toEqual({ wave: "triangle", hz: 55, peak: 0.5, attackMs: 5, releaseMs: 180 });
    expect(WRONG_SOUND).toMatchObject({ wave: "triangle", hz: 110, attackMs: 5, releaseMs: 250 });
    expect(SCARE_SOUNDS.map((s) => [s.wave, s.hz, s.attackMs, s.releaseMs])).toEqual([
      ["sine", 90, 2, 1500],
      ["triangle", 233, 2, 1500],
    ]);
  });

  it("keep every peak in (0, 1] and the scare tones together at most 1", () => {
    for (const s of [HEART_SOUND, WRONG_SOUND, ...SCARE_SOUNDS]) {
      expect(s.peak).toBeGreaterThan(0);
      expect(s.peak).toBeLessThanOrEqual(1);
    }
    expect(SCARE_SOUNDS.reduce((sum, s) => sum + s.peak, 0)).toBeLessThanOrEqual(1);
  });

  it("map each sound name from fxFrame to its specs", () => {
    expect(SCREEN_SOUNDS.heart).toEqual([HEART_SOUND]);
    expect(SCREEN_SOUNDS.wrong).toEqual([WRONG_SOUND]);
    expect(SCREEN_SOUNDS.scare).toEqual(SCARE_SOUNDS);
  });
});
