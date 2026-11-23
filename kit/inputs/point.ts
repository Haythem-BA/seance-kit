export type PointValue = readonly [number, number];
export type SpeedSetting = "slow" | "normal" | "fast";

export const CENTER_VALUE: PointValue = [0.5, 0.5];
export const SPEED_FACTORS: Readonly<Record<SpeedSetting, number>> = {
  slow: 0.5,
  normal: 1,
  fast: 2,
};

export function isSpeedSetting(s: unknown): s is SpeedSetting {
  return typeof s === "string" && Object.hasOwn(SPEED_FACTORS, s);
}

/** Clamps to 0..1. Non-finite gives 0.5, the centre. */
export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.min(1, Math.max(0, v)) + 0;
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
