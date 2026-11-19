import { describe, expect, it } from "vitest";
import { FLASH_LIMIT, FLASH_WINDOW_MS } from "./constants.ts";
import { createFlashLimiter } from "./flash-limiter.ts";

describe("createFlashLimiter", () => {
  it("a fresh limiter allows a flash", () => {
    const limiter = createFlashLimiter();
    expect(limiter.allow(0)).toBe(true);
  });

  it("refuses a fourth flash within 1 s of the first", () => {
    const limiter = createFlashLimiter();
    expect(limiter.allow(0)).toBe(true);
    expect(limiter.allow(100)).toBe(true);
    expect(limiter.allow(200)).toBe(true);
    expect(limiter.allow(300)).toBe(false);
  });

  it("allows a flash again at exactly 1 s after the first allowed flash", () => {
    const limiter = createFlashLimiter();
    expect(limiter.allow(0)).toBe(true);
    expect(limiter.allow(400)).toBe(true);
    expect(limiter.allow(800)).toBe(true);
    expect(limiter.allow(999)).toBe(false);
    expect(limiter.allow(1000)).toBe(true);
  });

  it("safety: no window of 1 s that starts at an allowed flash holds more than 3 allowed flashes", () => {
    const limiter = createFlashLimiter();
    const allowed: number[] = [];
    for (let i = 0; i < 30; i++) {
      const t = i * 50;
      if (limiter.allow(t)) allowed.push(t);
    }
    expect(allowed.length).toBeGreaterThan(0);
    for (const start of allowed) {
      const inWindow = allowed.filter((t) => t >= start && t < start + FLASH_WINDOW_MS).length;
      expect(inWindow).toBeLessThanOrEqual(FLASH_LIMIT);
    }
  });
});
