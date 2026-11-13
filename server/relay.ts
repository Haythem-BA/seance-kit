// Message relay: connection records, the message pipeline and lobby dispatch.
// No `ws` import, so tests can drive it with fake outlets. `message()` is
// synchronous: no `await`, no timers, no file or network work (Requirement 6.6).
//
// Task 8.4 covers the pipeline and the lobby calls. Routing of input, event,
// private, echo and broadcast is task 8.5; heartbeat, closed, tick and
// closeAll are task 8.6. Both plug into the marked places below.

import { RANDOM_BYTES, closeRoom, connKind, createRoom, emptyLobby, join, kick, leave, lock, rejoin, screenRejoin, unlock } from "../kit/lobby/lobby.ts";
import type { Effect, LobbyState, Result } from "../kit/lobby/lobby.ts";
import { checkMessage } from "../kit/sync/check.ts";
import { MAX_MESSAGE_BYTES, MESSAGES, encode } from "../kit/sync/messages.ts";
import type { ConnId, Msg, Ms } from "../kit/sync/messages.ts";

/** The socket side of one connection. `ws` sends queued frames before a close frame. */
export type Outlet = { send(text: string): void; close(): void };

export type Relay = {
  open(out: Outlet): ConnId;
  message(conn: ConnId, data: Uint8Array | string, isBinary: boolean): void;
  // closed(), tick(), heartbeat(), pong() and closeAll() are added in task 8.6.
};

export type RelayDeps = {
  now: () => Ms;
  random: (n: number) => Uint8Array;
  /** PUBLIC_URL without trailing slashes, or null. Added to `room` messages. */
  base: string | null;
  graceMs: Ms;
  /** Used by the heartbeat (task 8.6). */
  ping: (conn: ConnId) => void;
  /** Used by the heartbeat (task 8.6). */
  terminate: (conn: ConnId) => void;
  /** Receives one line per failed message. Only the message type is ever logged. Default: console.error. */
  log?: (line: string) => void;
};

/** The socket side of a connection. The lobby's ConnRecord holds the logical link. */
type Conn = { out: Outlet; missed: number; closing: boolean };

/** Types a connection of kind "none" may send. */
const FIRST_MESSAGES: ReadonlySet<string> = new Set([
  "join",
  "rejoin",
  "screen-create",
  "screen-rejoin",
  "close-room",
  "ping",
]);

const decoder = new TextDecoder();

export function createRelay(deps: RelayDeps): Relay {
  const log = deps.log ?? ((line: string) => console.error(line));
  const conns = new Map<ConnId, Conn>();
  let state: LobbyState = emptyLobby({ graceMs: deps.graceMs });
  let nextConn: ConnId = 1;

  function sendTo(conn: ConnId, text: string): void {
    const c = conns.get(conn);
    if (c === undefined || c.closing) return;
    c.out.send(text);
  }

  /** Apply effects in list order (Requirements 4.1, 6.8, 9.8). */
  function applyEffects(effects: readonly Effect[]): void {
    for (const effect of effects) {
      if (effect.do === "send") {
        const msg =
          effect.msg.type === "room" && deps.base !== null
            ? { ...effect.msg, base: deps.base }
            : effect.msg;
        sendTo(effect.conn, encode(msg));
      } else {
        const c = conns.get(effect.conn);
        if (c === undefined || c.closing) continue;
        c.closing = true;
        c.out.close();
      }
    }
  }

  /** Store the new lobby state, then apply its effects. */
  function commit(result: Result): void {
    state = result.state;
    applyEffects(result.effects);
  }

  /** May this connection send this message type, given its kind? (Requirements 6.5, 6.13) */
  function roleAllows(conn: ConnId, msg: Msg): boolean {
    const by = MESSAGES[msg.type].by;
    if (by === "server") return false;
    if (by === "client") return true;
    const kind = connKind(state, conn);
    if (kind === "none") return FIRST_MESSAGES.has(msg.type);
    return kind === by;
  }

  function dispatch(conn: ConnId, c: Conn, msg: Msg): void {
    const now = deps.now;
    switch (msg.type) {
      case "ping":
        // Same connection only, same step, no lobby call, no state change (6.15, 6.16).
        c.out.send(encode({ type: "pong", n: msg.n }));
        return;
      case "join":
        commit(join(state, conn, msg.room, msg.name, now(), deps.random(RANDOM_BYTES)));
        return;
      case "rejoin":
        commit(rejoin(state, conn, msg.room, msg.tok, now()));
        return;
      case "leave":
        commit(leave(state, conn));
        return;
      case "screen-create":
        commit(createRoom(state, conn, now(), deps.random(RANDOM_BYTES)));
        return;
      case "screen-rejoin":
        commit(screenRejoin(state, conn, msg.tok, now(), deps.random(RANDOM_BYTES)));
        return;
      case "close-room":
        commit(closeRoom(state, conn, msg.tok, now(), deps.random(RANDOM_BYTES)));
        return;
      case "lock":
        commit(lock(state, conn));
        return;
      case "unlock":
        commit(unlock(state, conn));
        return;
      case "kick":
        commit(kick(state, conn, msg.id));
        return;
      default:
        // input, event, private, echo, broadcast: routing is added in task 8.5.
        return;
    }
  }

  function message(conn: ConnId, data: Uint8Array | string, isBinary: boolean): void {
    const c = conns.get(conn);
    if (c === undefined || c.closing || isBinary) return;

    let type = "unknown"; // only this is ever logged, never the payload
    try {
      let text: string;
      if (typeof data === "string") {
        text = data;
      } else {
        if (data.byteLength > MAX_MESSAGE_BYTES) return; // 14.9
        text = decoder.decode(data);
      }

      const checked = checkMessage(text);
      if (!checked.ok) return; // 6.3, 6.4
      const msg = checked.msg;
      type = msg.type;

      if (!roleAllows(conn, msg)) return;
      dispatch(conn, c, msg);
    } catch {
      log(`relay: failed to handle message of type ${type}`);
    }
  }

  function open(out: Outlet): ConnId {
    const conn = nextConn;
    nextConn += 1;
    conns.set(conn, { out, missed: 0, closing: false });
    return conn;
  }

  return { open, message };
}
