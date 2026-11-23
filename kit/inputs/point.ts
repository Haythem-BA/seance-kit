export type PointValue = readonly [number, number];
export type SpeedSetting = "slow" | "normal" | "fast";

/** Rate_Filter state: the filtered rate and its filtered slope. null = no reading yet. */
export type RateFilterState = { readonly x: number; readonly dx: number } | null;

export const POINT_DEAD_ZONE = 2; // deg/s, soft
export const POINT_GAIN_SLOW = 0.5; // Gain at or below POINT_RATE_SLOW
export const POINT_GAIN_FAST = 1.6; // Gain at or above POINT_RATE_FAST
export const POINT_RATE_SLOW = 10; // deg/s
export const POINT_RATE_FAST = 120; // deg/s
export const POINT_FILTER_MIN_CUTOFF = 1.0; // Hz
export const POINT_FILTER_BETA = 0.01;
export const POINT_FILTER_D_CUTOFF = 1.0; // Hz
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

/**
 * Soft Dead_Zone. A rate whose size is at most POINT_DEAD_ZONE, or not
 * finite, counts as 0. A bigger rate is shifted toward 0 by the Dead_Zone:
 * sign(rate) * (|rate| - POINT_DEAD_ZONE).
 */
export function deadZone(rate: number): number {
  if (!Number.isFinite(rate)) return 0;
  const size = Math.abs(rate);
  if (size <= POINT_DEAD_ZONE) return 0;
  return Math.sign(rate) * (size - POINT_DEAD_ZONE);
}

/**
 * Gain for a rate size in deg/s. A straight line from POINT_GAIN_SLOW at
 * POINT_RATE_SLOW to POINT_GAIN_FAST at POINT_RATE_FAST, held flat outside
 * that range. A non-finite size gives POINT_GAIN_SLOW.
 */
export function pointGain(size: number): number {
  if (!Number.isFinite(size)) return POINT_GAIN_SLOW;
  if (size <= POINT_RATE_SLOW) return POINT_GAIN_SLOW;
  if (size >= POINT_RATE_FAST) return POINT_GAIN_FAST;
  const t = (size - POINT_RATE_SLOW) / (POINT_RATE_FAST - POINT_RATE_SLOW);
  return POINT_GAIN_SLOW + t * (POINT_GAIN_FAST - POINT_GAIN_SLOW);
}

/** Smoothing factor of a one-pole low-pass filter with the given cutoff (Hz) and step (s). */
function filterAlpha(cutoff: number, dt: number): number {
  return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
}

/**
 * One step of the 1 euro filter on a rate (deg/s). Pure: the state goes in
 * and comes out. A null state takes the raw rate as its first value. A dt
 * that is not above 0 keeps the state and returns its filtered rate.
 */
export function rateFilterStep(
  s: RateFilterState,
  rate: number,
  dt: number,
): { state: RateFilterState; rate: number } {
  if (s === null) return { state: { x: rate, dx: 0 }, rate };
  if (!(dt > 0)) return { state: s, rate: s.x };
  const dxRaw = (rate - s.x) / dt;
  const dx = s.dx + filterAlpha(POINT_FILTER_D_CUTOFF, dt) * (dxRaw - s.dx);
  const cutoff = POINT_FILTER_MIN_CUTOFF + POINT_FILTER_BETA * Math.abs(dx);
  const x = s.x + filterAlpha(cutoff, dt) * (rate - s.x);
  return { state: { x, dx }, rate: x };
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
 * One move from a rotation reading. gamma and beta are the filtered rates in
 * deg/s. The soft Dead_Zone applies first, then the Gain of the combined rate
 * size scales both moves. Returns p itself when nothing moves.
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
  const k = factor * pointGain(Math.hypot(g, b));
  const nx = clamp01(p[0] - (g * dt * k) / POINT_FULL_TURN_X);
  const ny = clamp01(p[1] + (b * dt * k) / POINT_FULL_TURN_Y);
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

/** Which phone axis aims the dot: the back (upright phone) or the top (phone held like a remote). */
export type AimAxis = "back" | "top";
/** A direction as a yaw and a pitch, both in degrees. */
export type AimAngles = { readonly yaw: number; readonly pitch: number };
export type AimPair = { readonly back: AimAngles; readonly top: AimAngles };
/** The direction the dot is measured from. Set on the first reading and on center(). */
export type AimReference = { readonly axis: AimAxis; readonly yaw0: number; readonly pitch0: number };

export const AIM_SPAN_X = 80; // degrees for the full width at Normal speed
export const AIM_SPAN_Y = 46; // degrees for the full height at Normal speed
export const AIM_SMOOTH = 0.75;
export const SPAN_SCALES: Readonly<Record<SpeedSetting, number>> = {
  slow: 1.3,
  normal: 1,
  fast: 0.7,
};

const DEG_TO_RAD = Math.PI / 180;

/** Wraps an angle in degrees to -180 (inclusive) up to 180 (exclusive). */
export function wrapDeg(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

/** Converts a direction vector to a yaw and a pitch, both in degrees. */
function directionAngles(v: readonly [number, number, number]): AimAngles {
  const z = Math.min(1, Math.max(-1, v[2]));
  return {
    yaw: Math.atan2(v[0], v[1]) / DEG_TO_RAD,
    pitch: Math.asin(z) / DEG_TO_RAD,
  };
}

/**
 * The back and top directions of the phone from a deviceorientation reading
 * (alpha, beta, gamma in degrees). W3C rotation: Rz(alpha) · Rx(beta) · Ry(gamma).
 */
export function aimAngles(alpha: number, beta: number, gamma: number): AimPair {
  const cA = Math.cos(alpha * DEG_TO_RAD);
  const sA = Math.sin(alpha * DEG_TO_RAD);
  const cB = Math.cos(beta * DEG_TO_RAD);
  const sB = Math.sin(beta * DEG_TO_RAD);
  const cG = Math.cos(gamma * DEG_TO_RAD);
  const sG = Math.sin(gamma * DEG_TO_RAD);
  const back: [number, number, number] = [
    -(cA * sG + sA * sB * cG),
    -(sA * sG - cA * sB * cG),
    -(cB * cG),
  ];
  const top: [number, number, number] = [-sA * cB, cA * cB, sB];
  return { back: directionAngles(back), top: directionAngles(top) };
}

/** The axis whose pitch has the smaller size. A tie gives "back". */
export function pickAxis(a: AimPair): AimAxis {
  return Math.abs(a.top.pitch) < Math.abs(a.back.pitch) ? "top" : "back";
}

/** A Reference on the axis picked by pickAxis, with that axis's yaw and pitch. */
export function aimReference(a: AimPair): AimReference {
  const axis = pickAxis(a);
  return { axis, yaw0: a[axis].yaw, pitch0: a[axis].pitch };
}

/**
 * The dot target for a direction, measured from the Reference. Turning right
 * moves the dot right; aiming up moves the dot up. Each number is clamped to 0..1.
 */
export function aimTarget(a: AimPair, ref: AimReference, scale: number): PointValue {
  const cur = a[ref.axis];
  const x = 0.5 + wrapDeg(cur.yaw - ref.yaw0) / (AIM_SPAN_X * scale);
  const y = 0.5 - (cur.pitch - ref.pitch0) / (AIM_SPAN_Y * scale);
  return [clamp01(x), clamp01(y)];
}

/**
 * One smoothing step toward the target: p + (1 - AIM_SMOOTH) * (target - p),
 * each number clamped to 0..1. Returns p itself when nothing changes.
 */
export function smoothStep(p: PointValue, target: PointValue): PointValue {
  const nx = clamp01(p[0] + (1 - AIM_SMOOTH) * (target[0] - p[0]));
  const ny = clamp01(p[1] + (1 - AIM_SMOOTH) * (target[1] - p[1]));
  if (nx === p[0] && ny === p[1]) return p;
  return [nx, ny];
}
