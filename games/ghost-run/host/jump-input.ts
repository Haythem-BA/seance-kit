// Turns a Phone's Jump_Counter into Jump_Events. Pure: no timers, no socket.
// The Round_Host calls these functions from its input listener.

import type { PlayerId } from "../../../kit/sync/messages.ts";
import type { JumpEvent } from "../rules/wave.ts";

export type Counter = {
  baseline: number; // the last valid Jump_Counter the screen received from this Phone
  last: number; // the counter the next input is compared against, set at round start
};

export type Counters = ReadonlyMap<PlayerId, Counter>;

const NO_COUNTER: Counter = { baseline: 0, last: 0 };

/** v[0] when it is a non-negative integer, else null. v[1] is never read. */
export function validCounter(v: readonly number[]): number | null {
  const n = v[0];
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0) return null;
  return n;
}

/** Outside a round: store the baseline and emit no event. */
export function storeBaseline(
  counters: Counters,
  id: PlayerId,
  n: number,
): Counters {
  const prev = counters.get(id) ?? NO_COUNTER;
  const next = new Map(counters);
  next.set(id, { ...prev, baseline: n });
  return next;
}

/** At round start: last = baseline, or 0 for a Phone with no baseline. */
export function startCounters(
  counters: Counters,
  humanGhosts: ReadonlySet<PlayerId>,
): Counters {
  const next = new Map(counters);
  for (const id of humanGhosts) {
    const prev = counters.get(id) ?? NO_COUNTER;
    next.set(id, { baseline: prev.baseline, last: prev.baseline });
  }
  return next;
}

/**
 * In a round, for a Human_Ghost with ghost index `ghost`: when n > last, emit
 * n - last events with the same time, then set last and baseline to n.
 * Otherwise set last and baseline to n and emit none.
 */
export function countJumps(
  counters: Counters,
  id: PlayerId,
  n: number,
  ghost: number,
  time: number,
): { counters: Counters; events: JumpEvent[] } {
  const prev = counters.get(id) ?? NO_COUNTER;
  const events: JumpEvent[] = [];
  for (let i = prev.last; i < n; i++) {
    events.push({ ghost, time });
  }
  const next = new Map(counters);
  next.set(id, { baseline: n, last: n });
  return { counters: next, events };
}
