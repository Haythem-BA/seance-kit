import type { Ms } from "../sync/messages.ts";

export const SHAKE_THRESHOLD = 20;
export const SHAKE_COOLDOWN_MS = 1000;

export type MotionLike = {
  accelerationIncludingGravity: {
    x: number | null;
    y: number | null;
    z: number | null;
  } | null;
};

/** Euclidean length of the acceleration, or null when it is not a full reading. */
export function motionSize(e: MotionLike): number | null {
  const a = e.accelerationIncludingGravity;
  if (a === null || a === undefined) return null;
  const { x, y, z } = a;
  if (
    typeof x !== "number" || !Number.isFinite(x) ||
    typeof y !== "number" || !Number.isFinite(y) ||
    typeof z !== "number" || !Number.isFinite(z)
  ) {
    return null;
  }
  return Math.sqrt(x * x + y * y + z * z);
}

export type ShakeState = { lastShakeAt: Ms | null };

export const INITIAL_SHAKE: ShakeState = { lastShakeAt: null };

export function detectShake(
  state: ShakeState,
  t: Ms,
  size: number,
): { state: ShakeState; shake: boolean } {
  const cooledDown =
    state.lastShakeAt === null || t - state.lastShakeAt >= SHAKE_COOLDOWN_MS;
  if (size > SHAKE_THRESHOLD && cooledDown) {
    return { state: { lastShakeAt: t }, shake: true };
  }
  return { state, shake: false };
}
