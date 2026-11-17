// Pure: where the Guide_Dial's small Planchette sits for a Tilt_Value.
// Screen y points down, so y > 0 is below the centre.

import { TILT_DEAD_ZONE, TILT_FULL_SPEED } from "../constants.ts";

export function dialPlace(
  tilt: readonly [number, number] | null,
  dial: { inner: number; rim: number },
): { x: number; y: number } {
  if (tilt === null) return { x: 0, y: 0 };
  const [x, y] = tilt;
  const size = Math.hypot(x, y);
  if (!Number.isFinite(size) || size === 0) return { x: 0, y: 0 };
  let distance: number;
  if (size <= TILT_DEAD_ZONE) {
    distance = (dial.inner * size) / TILT_DEAD_ZONE;
  } else if (size >= TILT_FULL_SPEED) {
    distance = dial.rim;
  } else {
    distance =
      dial.inner + ((dial.rim - dial.inner) * (size - TILT_DEAD_ZONE)) / (TILT_FULL_SPEED - TILT_DEAD_ZONE);
  }
  // "+ 0" turns a -0 into 0.
  return { x: (x / size) * distance + 0, y: (y / size) * distance + 0 };
}
