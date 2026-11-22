// Vote rules of the Picture_Vote: leaders, the pick, the seconds left and the all-voted check.
// Pure functions only. This file imports nothing except the Picture count, from pictures.ts.
import { PICTURES } from "./pictures.ts";

/**
 * `votes` holds the Choice index of each counted vote, one entry per voter.
 * Returns the Picture indexes with the most votes, in ascending order. Returns [] when there is no vote.
 */
export function leaders(votes: readonly number[]): number[] {
  const counts = new Map<number, number>();
  for (const c of votes) {
    if (!Number.isInteger(c) || c < 0 || c >= PICTURES.length) continue;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let most = 0;
  for (const n of counts.values()) most = Math.max(most, n);
  if (most === 0) return [];
  return [...counts.keys()]
    .filter((c) => counts.get(c) === most)
    .sort((a, b) => a - b);
}

/**
 * Picks one Picture index. The pick is one of `leaders(votes)`, chosen with `random()`.
 * When there is no vote, the pick is one of all Pictures.
 */
export function pickPicture(votes: readonly number[], random: () => number): number {
  const won = leaders(votes);
  const pool = won.length > 0 ? won : PICTURES.map((_, i) => i);
  const index = Math.min(Math.max(Math.floor(random() * pool.length), 0), pool.length - 1);
  return pool[index]!;
}

/** Whole seconds left, rounded up, never below 0. Times are in milliseconds. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** True when there is at least one connected player and every connected player is in `voters`. */
export function allVoted<T>(connected: readonly T[], voters: ReadonlySet<T>): boolean {
  return connected.length > 0 && connected.every((id) => voters.has(id));
}
