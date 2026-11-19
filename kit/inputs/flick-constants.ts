/** Acceleration threshold for a Flick, in m/s². */
export const FLICK_THRESHOLD = 6;

/** Re-arm level as a fraction of FLICK_THRESHOLD: re-arm below 0.3 × 6 = 1.8 m/s². */
export const FLICK_REARM_RATIO = 0.3;

/** Down-spike level as a fraction of FLICK_THRESHOLD: a down spike is at or below −0.8 × 6 = −4.8 m/s². */
export const FLICK_DOWN_SPIKE_RATIO = 0.8;

/** Minimum time between two Flicks, in ms. */
export const FLICK_COOLDOWN_MS = 350;

/** A down spike cancels a Flick candidate that starts within this many ms after it, in ms. */
export const FLICK_DOWN_GUARD_MS = 150;

/** How long to wait for a valid motion reading before falling back to tap mode, in ms. */
export const FLICK_SENSOR_WAIT_MS = 1000;

/** Time constant of the gravity low-pass filter, in seconds. */
export const FLICK_GRAVITY_TIME_CONSTANT_S = 0.4;
