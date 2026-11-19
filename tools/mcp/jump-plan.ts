// Plans the jump times of a Simulation. Pure: the random source is passed in,
// so a fixed seed gives a fixed plan. Imports only Ghost Run rules, not the host.

import type { Course } from "../../games/ghost-run/rules/course.ts";
import { arrivalTime } from "../../games/ghost-run/rules/wave.ts";

export type Skill = { missRate: number; timingErrorMs: number };

/**
 * Planned jump times in round seconds, one sorted array per ghost index.
 *
 * Draws, in this fixed order: for each ghost in index order, then for each
 * obstacle in order, one miss draw. A timing draw follows only when that jump is
 * not missed. A miss draw below missRate skips the jump. Otherwise the jump lands
 * at arrivalTime + (2u - 1) * timingErrorMs / 1000, where u is the timing draw.
 * The error is in milliseconds and the times are in seconds.
 */
export function planJumps(
  ghosts: number,
  course: Course,
  skill: Skill,
  random: () => number,
): readonly number[][] {
  const plan: number[][] = [];
  for (let k = 0; k < ghosts; k += 1) {
    const times: number[] = [];
    for (const obstacle of course) {
      const miss = random();
      if (miss < skill.missRate) continue;
      const u = random();
      const errorS = ((2 * u - 1) * skill.timingErrorMs) / 1000;
      times.push(arrivalTime(obstacle.t0, k) + errorS);
    }
    plan.push(times.sort((a, b) => a - b));
  }
  return plan;
}
