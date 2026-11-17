// Blend, Ease and cycle positions (pure). No clock, random source, DOM or network: every time
// value comes in as an argument.
//
// Requirements: 2.4 to 2.7 (Blend), 2.8 (continuous cycle positions), 3.10 (Ease_Function).

/** `t` clamped to [0, 1]. NaN, −Infinity and t < 0 give 0; +Infinity and t > 1 give 1. */
export function clamp01(t: number): number {
  if (Number.isNaN(t) || t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

/**
 * The Blend of a Calm_Value and a Frenzy_Value at Intensity `t`:
 * calm + (frenzy − calm) × clamp01(t). The ends skip the formula, so they are exact.
 */
export function blend(calm: number, frenzy: number, t: number): number {
  const c = clamp01(t);
  if (c === 0) return calm;
  if (c === 1) return frenzy;
  return calm + (frenzy - calm) * c;
}

/**
 * The rounding tolerance of the Ease_Function. When the distance left to the target is at most
 * the step plus this, the Ease returns the target exactly, so float rounding in many small steps
 * cannot leave it just short of the target.
 */
export const EASE_SNAP_TOLERANCE = 1e-9;

/**
 * The Ease_Function: moves `prev` toward `target` by at most `dtMs / easeMs` and stops at
 * `target`. When the distance left is within the step plus `EASE_SNAP_TOLERANCE`, it returns
 * `target` exactly. A frame time that is not finite or is ≤ 0 returns `prev`.
 */
export function easeIntensity(prev: number, target: number, dtMs: number, easeMs: number): number {
  if (!Number.isFinite(dtMs) || dtMs <= 0) return prev;
  const step = dtMs / easeMs;
  if (Math.abs(target - prev) <= step + EASE_SNAP_TOLERANCE) return target;
  return target > prev ? prev + step : prev - step;
}

/**
 * Moves the cycle position `p` by `dtMs / loopMs`, wrapped into [0, 1). A frame time or loop
 * length that is not finite or is ≤ 0 returns `p`. A changed loop length never resets `p`.
 */
export function advanceCycle(p: number, dtMs: number, loopMs: number): number {
  if (!Number.isFinite(dtMs) || dtMs <= 0) return p;
  if (!Number.isFinite(loopMs) || loopMs <= 0) return p;
  return wrap01(p + dtMs / loopMs);
}

/** The fractional part of `x`: x − floor(x). */
export function wrap01(x: number): number {
  return x - Math.floor(x);
}
