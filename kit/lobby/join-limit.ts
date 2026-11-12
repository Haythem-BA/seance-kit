// Sliding-window join limit, one list per connection. Pure: time is passed in.

type Ms = number;

export const JOIN_LIMIT = 10;
export const JOIN_WINDOW_MS = 60_000;

/** Times of the last (at most 10) join requests on one connection, oldest first. */
export type JoinTries = readonly Ms[];

/**
 * Records one join request at `now`. `allowed` is false when `JOIN_LIMIT`
 * earlier requests lie within the last `JOIN_WINDOW_MS`. The request is
 * recorded either way, so a client that keeps retrying stays blocked.
 */
export function tryJoin(tries: JoinTries, now: Ms): { allowed: boolean; tries: JoinTries } {
  const recent = tries.filter((t) => now - t < JOIN_WINDOW_MS);
  const allowed = recent.length < JOIN_LIMIT;
  return { allowed, tries: [...recent, now].slice(-JOIN_LIMIT) };
}
