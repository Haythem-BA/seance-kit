// Message relay: connection records, the message pipeline and lobby dispatch.
// No `ws` import, so tests can drive it with fake outlets. `message()` is
// synchronous: no `await`, no timers, no file or network work (Requirement 6.6).
//
// Tasks 8.4 and 8.5 cover the pipeline, the lobby calls and the routing of
// input, event, private, echo and broadcast. Task 8.6 adds closed, heartbeat,
// pong, tick and closeAll.

import { RANDOM_BYTES, broadcastRoute, closeRoom, connKind, createRoom, drop, emptyLobby, inputRoute, join, kick, leave, lock, rejoin, screenDrop, screenRejoin, targetRoute, tick as lobbyTick, unlock } from "../kit/lobby/lobby.ts";
import type { Effect, LobbyState, Result } from "../kit/lobby/lobby.ts";
import { checkMessage } from "../kit/sync/check.ts";
import { MAX_MESSAGE_BYTES, MESSAGES, encode } from "../kit/sync/messages.ts";
import type { ConnId, Msg, Ms } from "../kit/sync/messages.ts";
import { afterPong, heartbeatStep } from "./heartbeat.ts";

/** The socket side of one connection. `ws` sends queued frames before a close frame. */
export type Outlet = { send(text: string): void; close(): void };

export type Relay = {
  open(out: Outlet): ConnId;
  message(conn: ConnId, data: Uint8Array | string, isBinary: boolean): void;
  /** Socket "close" event: a Drop for a linked phone or screen, then forget the connection. */
  closed(conn: ConnId): void;
  /** Run the lobby tick at the current time and apply its effects. */
  tick(): void;
  /** One heartbeat round, called every HEARTBEAT_MS by the server. */
  heartbeat(): void;
  /** A WebSocket pong arrived on this connection. */
  pong(conn: ConnId): void;
  /** Terminate every socket (server shutdown). */
  closeAll(): void;
};

export type RelayDeps = {
  now: () => Ms;
  random: (n: number) => Uint8Array;
  /** PUBLIC_URL without trailing slashes, or null. Added to `room` messages. */
  base: string | null;
  graceMs: Ms;
  /** Sends a WebSocket ping (heartbeat). */
  ping: (conn: ConnId) => void;
  /** Terminates the socket (heartbeat and closeAll). Its close event calls `closed()`. */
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

  /** `text` is the message as received. Relayed payloads are forwarded from it unchanged. */
  function dispatch(conn: ConnId, c: Conn, msg: Msg, text: string): void {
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
      case "input":
      case "event": {
        // Re-encode with the server's `from`, replacing any client value (6.2, 7.6, 8.5, 11.8).
        // Unlinked phones and a screen that is away are dropped by inputRoute (6.14, 11.8).
        const route = inputRoute(state, conn);
        if (!route.ok) return;
        sendTo(route.screen, encode({ ...msg, from: route.from }));
        return;
      }
      case "private":
      case "echo": {
        // Forward the received text unchanged to the one target connection (9.3, 9.7, 13.2).
        const route = targetRoute(state, conn, msg.to);
        if (route.ok) {
          sendTo(route.conn, text);
        } else if (msg.type === "private" && route.why !== "not-linked") {
          // Only a Private_Message gets a notice (9.4, 9.5); an Echo is dropped silently (13.3).
          sendTo(conn, encode({ type: "notice", n: route.why, id: msg.to }));
        }
        return;
      }
      case "broadcast": {
        // The received text, once per connected Player, in Slot order (9.1, 9.2, 9.7).
        for (const target of broadcastRoute(state, conn)) sendTo(target, text);
        return;
      }
      default:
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
      dispatch(conn, c, msg, text);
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

  /** Socket "close" event. A phone or screen connection becomes a Drop (10.1, 11.2, 11.3). */
  function closed(conn: ConnId): void {
    const c = conns.get(conn);
    if (c === undefined) return;
    const result =
      connKind(state, conn) === "screen"
        ? screenDrop(state, conn, deps.now())
        : drop(state, conn, deps.now());
    commit(result);
    conns.delete(conn);
  }

  /** One heartbeat round for every connection (6.11, 6.12). */
  function heartbeat(): void {
    // Copy the entries: terminate may re-enter through a close event.
    for (const [conn, c] of [...conns]) {
      const step = heartbeatStep(c.missed);
      if (step.action === "terminate") {
        c.closing = true;
        deps.terminate(conn);
      } else {
        c.missed = step.missed;
        deps.ping(conn);
      }
    }
  }

  function pong(conn: ConnId): void {
    const c = conns.get(conn);
    if (c !== undefined) c.missed = afterPong();
  }

  /** Expire Players and Rooms and send their notices (10.4, 12.1, 12.3). */
  function tick(): void {
    commit(lobbyTick(state, deps.now()));
  }

  /** Terminate every socket. Each socket's close event then reaches `closed()`. */
  function closeAll(): void {
    for (const [conn, c] of [...conns]) {
      c.closing = true;
      deps.terminate(conn);
    }
  }

  return { open, message, closed, heartbeat, pong, tick, closeAll };
}
