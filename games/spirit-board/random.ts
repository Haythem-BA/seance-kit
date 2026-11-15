// Seeded random numbers (mulberry32). Pure: the generator state is a value
// that callers pass in and get back, so the same state always gives the same
// draw.

export type Rng = number; // uint32 generator state

export type Draw<T> = { value: T; rng: Rng };

/** Any number to a uint32 state. NaN and the infinities give 0. */
export function seedRng(seed: number): Rng {
  if (!Number.isFinite(seed)) return 0;
  return Math.trunc(seed) >>> 0;
}

/** A value in [0, 1) and the next state. */
export function nextRandom(r: Rng): Draw<number> {
  const a = (r + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, rng: a >>> 0 };
}

/** A whole number in 0..n-1. An n below 1 or not finite gives 0. */
export function randomInt(r: Rng, n: number): Draw<number> {
  const next = nextRandom(r);
  const size = Number.isFinite(n) ? Math.floor(n) : 0;
  if (size < 1) return { value: 0, rng: next.rng };
  return { value: Math.min(size - 1, Math.floor(next.value * size)), rng: next.rng };
}

/** A number in [min, max). */
export function randomRange(r: Rng, min: number, max: number): Draw<number> {
  const next = nextRandom(r);
  return { value: min + next.value * (max - min), rng: next.rng };
}

/** Fisher–Yates. Returns a new array and leaves the input unchanged. */
export function shuffle<T>(r: Rng, xs: readonly T[]): Draw<T[]> {
  const out = xs.slice();
  let rng = r;
  for (let i = out.length - 1; i >= 1; i -= 1) {
    const d = randomInt(rng, i + 1);
    rng = d.rng;
    const j = d.value;
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return { value: out, rng };
}
