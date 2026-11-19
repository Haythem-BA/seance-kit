import { describe, expect, it } from "vitest";
import { flashLevel, snagStartsFlash } from "./flash.ts";
import { FLASH_PEAK } from "./motion.ts";

describe("flashLevel", () => {
  it("is 0 at the start, the peak at 80 ms, and 0 at 500 ms after one start", () => {
    expect(flashLevel([1000], 1000)).toBe(0);
    expect(flashLevel([1000], 1080)).toBeCloseTo(FLASH_PEAK, 10);
    expect(flashLevel([1000], 1500)).toBe(0);
  });

  it("takes the maximum over several starts", () => {
    // The start at 0 is at 310 ms (about 0.113), the start at 300 is at 10 ms (about 0.031).
    expect(flashLevel([0, 300], 310)).toBe(flashLevel([0], 310));
    expect(flashLevel([0, 300], 310)).toBeGreaterThan(flashLevel([300], 310));
    // The start at 0 is at 80 ms (the peak) and the start at 40 is at 40 ms.
    expect(flashLevel([0, 40], 80)).toBeCloseTo(FLASH_PEAK, 10);
  });
});

describe("snagStartsFlash", () => {
  it("allows a start when no flash has started", () => {
    expect(snagStartsFlash([], 0)).toBe(true);
  });

  it("refuses a start 499 ms after the last one and allows it at 500 ms", () => {
    expect(snagStartsFlash([1000], 1499)).toBe(false);
    expect(snagStartsFlash([1000], 1500)).toBe(true);
  });
});

describe("flash safety (Requirement 8.8)", () => {
  it("keeps at most 3 rises through 0.05 in any 1 second window, with a peak of 0.25 or less", () => {
    const SNAG_EVERY_MS = 50;
    const RUN_MS = 10_000;
    const SAMPLE_MS = 16;
    const THRESHOLD = 0.05;
    const WINDOW_MS = 1000;

    // One snag every 50 ms. Only the snags the gate lets through start a flash.
    const starts: number[] = [];
    for (let t = 0; t < RUN_MS; t += SNAG_EVERY_MS) {
      if (snagStartsFlash(starts, t)) starts.push(t);
    }

    // Sample the level every 16 ms and record each rise through the threshold.
    const rises: number[] = [];
    let peak = 0;
    let prev = flashLevel(starts, 0);
    for (let t = SAMPLE_MS; t <= RUN_MS; t += SAMPLE_MS) {
      const level = flashLevel(starts, t);
      peak = Math.max(peak, level);
      if (prev < THRESHOLD && level >= THRESHOLD) rises.push(t);
      prev = level;
    }

    expect(rises.length).toBeGreaterThan(0);
    // Any 1 second window can be moved to begin at a rise without losing rises, so checking
    // the window that starts at each rise covers every window.
    for (const start of rises) {
      const inWindow = rises.filter((t) => t >= start && t < start + WINDOW_MS).length;
      expect(inWindow).toBeLessThanOrEqual(3);
    }
    expect(peak).toBeLessThanOrEqual(0.25);
  });
});
