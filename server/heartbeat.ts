// The missed-pong rule (Requirements 6.11, 6.12). Pure: no sockets, no timers.
// One heartbeat round runs every HEARTBEAT_MS for the whole server.

export const HEARTBEAT_MS = 5000;

/** A connection that missed this many pings in a row is terminated. */
export const MAX_MISSED = 2;

export type HeartbeatStep =
  | { action: "terminate" }
  | { action: "ping"; missed: number };

/**
 * One round for one connection. At `missed >= 2` the connection is terminated.
 * Otherwise `missed` grows by one and a WebSocket ping is sent.
 * A pong resets `missed` to 0 (see `afterPong`).
 */
export function heartbeatStep(missed: number): HeartbeatStep {
  if (missed >= MAX_MISSED) return { action: "terminate" };
  return { action: "ping", missed: missed + 1 };
}

/** The `missed` count after a pong. */
export function afterPong(): number {
  return 0;
}
