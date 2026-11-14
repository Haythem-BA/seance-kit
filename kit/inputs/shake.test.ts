import { describe, expect, it } from "vitest";
import {
  INITIAL_SHAKE,
  SHAKE_COOLDOWN_MS,
  SHAKE_THRESHOLD,
  detectShake,
  motionSize,
} from "./shake.ts";

describe("detectShake", () => {
  it("reports a shake above the threshold", () => {
    const r = detectShake(INITIAL_SHAKE, 5000, SHAKE_THRESHOLD + 1);
    expect(r.shake).toBe(true);
    expect(r.state.lastShakeAt).toBe(5000);
  });

  it("does not report a reading at the threshold", () => {
    expect(detectShake(INITIAL_SHAKE, 5000, SHAKE_THRESHOLD).shake).toBe(false);
  });

  it("ignores a reading inside the cooldown and keeps the state", () => {
    const first = detectShake(INITIAL_SHAKE, 5000, 30);
    const second = detectShake(first.state, 5000 + SHAKE_COOLDOWN_MS - 1, 30);
    expect(second.shake).toBe(false);
    expect(second.state).toBe(first.state);
  });

  it("reports a shake at exactly the cooldown", () => {
    const first = detectShake(INITIAL_SHAKE, 5000, 30);
    const second = detectShake(first.state, 5000 + SHAKE_COOLDOWN_MS, 30);
    expect(second.shake).toBe(true);
    expect(second.state.lastShakeAt).toBe(5000 + SHAKE_COOLDOWN_MS);
  });
});

describe("motionSize", () => {
  it("returns null when accelerationIncludingGravity is null", () => {
    expect(motionSize({ accelerationIncludingGravity: null })).toBeNull();
  });

  it("returns null when a part is null", () => {
    expect(
      motionSize({ accelerationIncludingGravity: { x: 1, y: null, z: 2 } }),
    ).toBeNull();
  });

  it("returns null for an event with only acceleration set", () => {
    const e = { acceleration: { x: 1, y: 2, z: 3 }, accelerationIncludingGravity: null };
    expect(motionSize(e)).toBeNull();
  });

  it("returns the Euclidean length of a normal reading", () => {
    expect(
      motionSize({ accelerationIncludingGravity: { x: 3, y: 4, z: 12 } }),
    ).toBe(13);
  });
});
