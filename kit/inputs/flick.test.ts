import { describe, expect, it } from "vitest";
import type { FlickState, Vec3 } from "./flick.ts";
import { INITIAL_FLICK, detectFlick } from "./flick.ts";

/** Feeds one array of readings at 16.7 ms steps and returns the times of the Flicks. */
function flickTimes(samples: readonly Vec3[]): number[] {
  let state: FlickState = INITIAL_FLICK;
  const times: number[] = [];
  samples.forEach((reading, k) => {
    const t = 16.7 * k;
    const r = detectFlick(state, t, reading);
    state = r.state;
    if (r.flick) times.push(t);
  });
  return times;
}

/** Builds readings with x = y = 0 and z taken from the array. */
function zArray(zs: readonly number[]): Vec3[] {
  return zs.map((z) => ({ x: 0, y: 0, z }));
}

function negate(samples: readonly Vec3[]): Vec3[] {
  return samples.map((s) => ({ x: -s.x, y: -s.y, z: -s.z }));
}

const flickSamples: number[] = Array.from({ length: 20 }, (_, k) =>
  k === 10 ? 17.8 : 9.8,
);

const noiseOffsets = [
  0.5, -0.8, 1.2, -1.5, 0.9, -0.4, 1.4, -1.1, 0.7, -1.3,
];

const shakeSamples: number[] = [
  ...Array.from({ length: 10 }, () => 9.8),
  ...Array.from({ length: 20 }, (_, i) => {
    const k = i + 10;
    return k % 2 === 0 ? 34.8 : -15.2;
  }),
];

const putDownSamples: number[] = [
  ...Array.from({ length: 10 }, () => 9.8),
  -2.2,
  9.8,
  17.8,
  9.8,
];

describe("detectFlick on the recorded sample arrays", () => {
  it("reports one Flick at 167 ms for a flick", () => {
    const times = flickTimes(zArray(flickSamples));
    expect(times).toHaveLength(1);
    expect(times[0]).toBeCloseTo(167, 6);
  });

  it("reports one Flick at 167 ms for the sign-flipped flick", () => {
    const times = flickTimes(negate(zArray(flickSamples)));
    expect(times).toHaveLength(1);
    expect(times[0]).toBeCloseTo(167, 6);
  });

  it("reports no Flick for noise around gravity", () => {
    const zs = noiseOffsets.map((n) => 9.8 + n);
    expect(flickTimes(zArray(zs))).toEqual([]);
  });

  it("reports one Flick at 167 ms and no other for a shake", () => {
    const times = flickTimes(zArray(shakeSamples));
    expect(times).toHaveLength(1);
    expect(times[0]).toBeCloseTo(167, 6);
  });

  it("reports no Flick for a put-down", () => {
    expect(flickTimes(zArray(putDownSamples))).toEqual([]);
  });
});
