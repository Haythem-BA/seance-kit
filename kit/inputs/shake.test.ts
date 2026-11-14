import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { readingList } from "./test-arbitraries.ts";
import type { ShakeState } from "./shake.ts";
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

describe("detectShake properties", () => {
  // Feature: controller, Property 4: Shake detector matches the model
  // **Validates: Requirements 2.1, 2.2, 2.3**
  it("matches an independent model and keeps shakes a cooldown apart", () => {
    fc.assert(
      fc.property(readingList, (readings) => {
        let state: ShakeState = INITIAL_SHAKE;
        let modelLast: number | undefined;
        const shakeTimes: number[] = [];
        for (const { t, size } of readings) {
          const expected =
            size > SHAKE_THRESHOLD &&
            (modelLast === undefined || t - modelLast >= SHAKE_COOLDOWN_MS);
          const r = detectShake(state, t, size);
          expect(r.shake).toBe(expected);
          state = r.state;
          if (expected) {
            modelLast = t;
            shakeTimes.push(t);
          }
        }
        for (let i = 1; i < shakeTimes.length; i++) {
          expect(shakeTimes[i]! - shakeTimes[i - 1]!).toBeGreaterThanOrEqual(
            SHAKE_COOLDOWN_MS,
          );
        }
      }),
      { numRuns: 200 },
    );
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
