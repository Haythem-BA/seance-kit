// Pure: the Fake_Tell flick plan. No DOM, no timers; the time comes in as an argument.
//
// Requirements: 4.9, 18.7.
import type { Ms } from "../../../kit/sync/messages.ts";

import { FAKE_TELL_FLICKS, FAKE_TELL_LOOP_MS } from "../look/motion.ts";

/**
 * The latest flick due in (lastDue, now], or null. Flick k (k = 1, 2, ...) is due at
 * `shownAt + k × FAKE_TELL_LOOP_MS / FAKE_TELL_FLICKS`. Several overdue flicks give one due time.
 */
export function flickDue(shownAt: Ms, lastDue: Ms | null, now: Ms): Ms | null {
  const step = FAKE_TELL_LOOP_MS / FAKE_TELL_FLICKS;
  const k = Math.floor((now - shownAt) / step);
  if (!Number.isFinite(k) || k < 1) return null;
  const due = shownAt + k * step;
  if (lastDue !== null && !(due > lastDue)) return null;
  return due;
}
