// Phantom jump rule. Pure: no DOM, timers, network or Math.random.
// A Phantom gets its random number r as an argument. Its jump is a Jump_Event
// with the same shape as a phone jump.

import { GHOST_SPACING_S, PHANTOM_ERROR_S } from "../constants.ts";
import type { JumpEvent } from "./wave.ts";

// Jump time for an arrival time, with an error of width * (2r - 1).
// r lies in [0, 1), so the error lies in [-width, +width). A width of 0 is
// allowed. A negative width throws a RangeError.
export function phantomJumpTime(arrival: number, r: number, width: number = PHANTOM_ERROR_S): number {
  if (width < 0) {
    throw new RangeError(`Phantom error width must not be negative, got ${String(width)}`);
  }
  return arrival + width * (2 * r - 1);
}

// The Jump_Event for a Phantom at ghost index k facing the obstacle at base time t0.
// The arrival is t0 + k * GHOST_SPACING_S, the same formula as arrivalTime in wave.ts.
// It is written here because this module imports only types from wave.ts.
export function phantomJump(t0: number, k: number, r: number, width?: number): JumpEvent {
  const arrival = t0 + k * GHOST_SPACING_S;
  return { ghost: k, time: phantomJumpTime(arrival, r, width) };
}
