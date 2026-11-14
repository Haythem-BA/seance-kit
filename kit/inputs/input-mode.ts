import type { Ms } from "../sync/messages.ts";

export type Grant = "granted" | "denied" | "not supported";
export type InputMode = "sensor" | "fallback-listening" | "fallback-only";

/** How long to wait for a first sensor reading before falling back. */
export const SENSOR_WAIT_MS = 1000;

/**
 * Decides which input source to use. A first reading at exactly `now` is
 * handled before it is recorded, so it does not count here.
 */
export function inputMode(grant: Grant, firstReadingAt: Ms | null, now: Ms): InputMode {
  if (grant !== "granted") return "fallback-only";
  if (firstReadingAt !== null && firstReadingAt < now) return "sensor";
  if (now < SENSOR_WAIT_MS) return "sensor";
  return "fallback-listening";
}
