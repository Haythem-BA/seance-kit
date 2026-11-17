import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nextRandom, randomInt, randomRange, seedRng, shuffle } from "./random.ts";
import type { Rng } from "./random.ts";

const sequence = (seed: number, count: number): number[] => {
  const out: number[] = [];
  let rng: Rng = seedRng(seed);
  for (let i = 0; i < count; i += 1) {
    const d = nextRandom(rng);
    out.push(d.value);
    rng = d.rng;
  }
  return out;
};

describe("seedRng", () => {
  it("gives 0 for NaN and the infinities", () => {
    expect(seedRng(Number.NaN)).toBe(0);
    expect(seedRng(Number.POSITIVE_INFINITY)).toBe(0);
    expect(seedRng(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it("maps any finite number to a uint32", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (n) => {
        const s = seedRng(n);
        expect(Number.isInteger(s)).toBe(true);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThan(2 ** 32);
      }),
      { numRuns: 100 },
    );
  });
});

describe("nextRandom", () => {
  it("gives the same sequence for the same seed", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        expect(sequence(seed, 20)).toEqual(sequence(seed, 20));
      }),
      { numRuns: 100 },
    );
  });

  it("gives different sequences for different seeds", () => {
    expect(sequence(1, 5)).not.toEqual(sequence(2, 5));
  });

  it("keeps values in [0, 1)", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const v of sequence(seed, 50)) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(1);
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe("randomInt", () => {
  it("stays in 0..n-1", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 1, max: 1000 }), (seed, n) => {
        let rng: Rng = seedRng(seed);
        for (let i = 0; i < 20; i += 1) {
          const d = randomInt(rng, n);
          expect(Number.isInteger(d.value)).toBe(true);
          expect(d.value).toBeGreaterThanOrEqual(0);
          expect(d.value).toBeLessThanOrEqual(n - 1);
          rng = d.rng;
        }
      }),
      { numRuns: 100 },
    );
  });

  it("gives 0 for n below 1", () => {
    expect(randomInt(seedRng(7), 0).value).toBe(0);
    expect(randomInt(seedRng(7), Number.NaN).value).toBe(0);
  });
});

describe("randomRange", () => {
  it("stays in [min, max)", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const d = randomRange(seedRng(seed), 6000, 12_000);
        expect(d.value).toBeGreaterThanOrEqual(6000);
        expect(d.value).toBeLessThan(12_000);
      }),
      { numRuns: 100 },
    );
  });
});

describe("shuffle", () => {
  it("keeps the elements and leaves its input unchanged", () => {
    fc.assert(
      fc.property(fc.integer(), fc.array(fc.integer(), { maxLength: 30 }), (seed, xs) => {
        const input = xs.slice();
        const d = shuffle(seedRng(seed), input);
        expect(input).toEqual(xs);
        expect(d.value).not.toBe(input);
        expect(d.value.slice().sort((a, b) => a - b)).toEqual(xs.slice().sort((a, b) => a - b));
      }),
      { numRuns: 100 },
    );
  });

  it("is the same for the same seed", () => {
    const xs = ["a", "b", "c", "d", "e", "f"];
    expect(shuffle(seedRng(9), xs)).toEqual(shuffle(seedRng(9), xs));
  });
});
