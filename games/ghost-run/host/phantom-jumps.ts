// Phantom jump schedule. Pure: no DOM, timers, network or Math.random.
// The Round_Host passes in the random source, so a fixed seed gives a fixed schedule.

import type { Course } from "../rules/course.ts";
import { phantomJump } from "../rules/phantom.ts";
import type { JumpEvent } from "../rules/wave.ts";

/**
 * One jump per Obstacle per Phantom ghost, sorted by time (stable).
 * Draws one random value per pair, in obstacle index order, and within each
 * obstacle in ascending ghost index. Each jump comes from phantomJump.
 */
export function schedulePhantomJumps(
  course: Course,
  phantomGhosts: readonly number[],
  random: () => number,
): JumpEvent[] {
  const ghosts = [...phantomGhosts].sort((a, b) => a - b);
  const jumps: JumpEvent[] = [];
  for (const obstacle of course) {
    for (const k of ghosts) {
      jumps.push(phantomJump(obstacle.t0, k, random()));
    }
  }
  return jumps.sort((a, b) => a.time - b.time);
}

/**
 * The events with time <= end, from `cursor` on. Returns them with the new
 * cursor. Jumps must be sorted by time, as schedulePhantomJumps returns them,
 * so the scan stops at the first event after end.
 */
export function takeDue(
  jumps: readonly JumpEvent[],
  cursor: number,
  end: number,
): { due: JumpEvent[]; cursor: number } {
  const due: JumpEvent[] = [];
  let next = cursor;
  while (next < jumps.length && jumps[next].time <= end) {
    due.push(jumps[next]);
    next += 1;
  }
  return { due, cursor: next };
}
