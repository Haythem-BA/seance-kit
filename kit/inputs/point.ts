export type PointValue = readonly [number, number];
export type SpeedSetting = "slow" | "normal" | "fast";

export const POINT_DEAD_ZONE = 2; // deg/s
export const POINT_FULL_TURN_X = 40; // degrees for the full width
export const POINT_FULL_TURN_Y = 20; // degrees for the full height
export const POINT_DT_MAX_S = 0.1;
export const POINT_DT_FIRST_S = 1 / 60;
export const CENTER_VALUE: PointValue = [0.5, 0.5];
export const SPEED_FACTORS: Readonly<Record<SpeedSetting, number>> = {
  slow: 0.5,
  normal: 1,
  fast: 2,
};

export function isSpeedSetting(s: unknown): s is SpeedSetting {
  return typeof s === "string" && Object.hasOwn(SPEED_FACTORS, s);
}

/** A rate whose size is below the Dead_Zone, or not finite, counts as 0. */
export function deadZone(rate: number): number {
  if (!Number.isFinite(rate) || Math.abs(rate) < POINT_DEAD_ZONE) return 0;
  return rate;
}

/** Clamps to 0..1. Non-finite gives 0.5, the centre. */
export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.min(1, Math.max(0, v)) + 0;
}

/**
 * Time step in seconds from the previous reading (ms) to now (ms).
 * null (first reading) gives 1/60. The result is capped at 0.1 s.
 * A negative or non-finite gap gives 0.
 */
export function motionDt(prevMs: number | null, nowMs: number): number {
  if (prevMs === null) return POINT_DT_FIRST_S;
  const gapS = (nowMs - prevMs) / 1000;
  if (!(gapS > 0)) return 0;
  return Math.min(POINT_DT_MAX_S, gapS);
}

/**
 * One move from a rotation reading. Returns p itself when nothing moves.
 * gamma and beta are deg/s. The Dead_Zone applies first.
 */
export function pointStep(
  p: PointValue,
  gamma: number,
  beta: number,
  dt: number,
  factor: number,
): PointValue {
  const g = deadZone(gamma);
  const b = deadZone(beta);
  const nx = clamp01(p[0] - (g * dt * factor) / POINT_FULL_TURN_X);
  const ny = clamp01(p[1] + (b * dt * factor) / POINT_FULL_TURN_Y);
  if (nx === p[0] && ny === p[1]) return p;
  return [nx, ny];
}

/**
 * One move from a finger drag of dx, dy CSS pixels on a pad of width x height.
 * Returns p itself when the pad is empty or nothing moves.
 * A non-finite dx or dy counts as 0.
 */
export function dragStep(
  p: PointValue,
  dx: number,
  dy: number,
  width: number,
  height: number,
  factor: number,
): PointValue {
  if (!(width > 0) || !Number.isFinite(width)) return p;
  if (!(height > 0) || !Number.isFinite(height)) return p;
  const ddx = Number.isFinite(dx) ? dx : 0;
  const ddy = Number.isFinite(dy) ? dy : 0;
  const nx = clamp01(p[0] + (ddx / width) * factor);
  const ny = clamp01(p[1] + (ddy / height) * factor);
  if (nx === p[0] && ny === p[1]) return p;
  return [nx, ny];
}
