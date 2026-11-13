// Screen-side connection, used by the Screen_Client and by games.
// The socket factory and clock are passed in, so the same code runs in a
// browser and in tests with fakes.
//
// Core (task 7.1): create/rejoin/close-room, room and player list, input echo
// and stats, events, and the send methods. Task 7.2 adds notices, reconnect,
// liveness and the `openSocket` throw handling. The places where 7.2 plugs in
// are marked "7.2".

import { checkMessage } from "./check.ts";
import { createDelayStatsTable } from "./delay-stats.ts";
import type { DelayStats } from "./delay-stats.ts";
import { encode } from "./messages.ts";
import type { Cancel, Json, Ms, Msg, PlayerId } from "./messages.ts";
import type { SocketLike } from "./phone-link.ts";

export type ScreenStore = {
  get(): { tok: string; room: string } | null;
  set(v: { tok: string; room: string }): void;
  clear(): void;
};

export type ScreenStatus =
  | "connecting"
  | "ready"
  | "reconnecting"
  | "server-full"
  | "replaced"
  | "room-closed";

export type PlayerEntry = {
  id: PlayerId;
  name: string;
  slot: number;
  st: "connected" | "dropped";
};

export type ScreenLink = {
  start(mode: "auto" | "new"): void; // auto: rejoin if stored; new: close-room if stored, else create
  newRoom(): void; // same as start("new") on the open socket
  readonly status: ScreenStatus;
  readonly room: { code: string; base: string | null } | null;
  readonly players: readonly PlayerEntry[];
  stats(id: PlayerId): DelayStats;
  // Game API.
  onInput(fn: (from: PlayerId, v: readonly number[], t: Ms) => void): Cancel;
  onEvent(fn: (from: PlayerId, p: Json, seq: number) => void): Cancel;
  onPlayers(fn: (list: readonly PlayerEntry[]) => void): Cancel;
  onStatus(fn: (s: ScreenStatus) => void): Cancel;
  onNotice(fn: (n: "no-such-player" | "player-away", id: PlayerId) => void): Cancel;
  sendPrivate(to: PlayerId, p: Json): void;
  broadcast(p: Json): void;
  lock(): void;
  unlock(): void;
  kick(id: PlayerId): void;
};

// What a game may use.
export type ScreenApi = Pick<
  ScreenLink,
  | "onInput"
  | "onEvent"
  | "onPlayers"
  | "players"
  | "sendPrivate"
  | "broadcast"
  | "lock"
  | "unlock"
  | "kick"
>;

export type ScreenLinkDeps = {
  url: string; // ".../ws"
  openSocket: (url: string) => SocketLike;
  now: () => Ms;
  setTimer: (ms: Ms, fn: () => void) => Cancel; // used from 7.2 on (backoff, silence, ping timeout)
  store: ScreenStore;
};

type CurrentSocket = {
  id: number; // from a counter that only goes up
  sock: SocketLike;
  opened: boolean;
  outbox: string | null; // text to send as soon as the socket opens
};

export function createScreenLink(deps: ScreenLinkDeps): ScreenLink {
  const stats = createDelayStatsTable();
  const inputListeners = new Set<(from: PlayerId, v: readonly number[], t: Ms) => void>();
  const eventListeners = new Set<(from: PlayerId, p: Json, seq: number) => void>();
  const playersListeners = new Set<(list: readonly PlayerEntry[]) => void>();
  const statusListeners = new Set<(s: ScreenStatus) => void>();
  // 7.2 emits "no-such-player" and "player-away" to these.
  const noticeListeners = new Set<(n: "no-such-player" | "player-away", id: PlayerId) => void>();

  let status: ScreenStatus = "connecting";
  let room: { code: string; base: string | null } | null = null;
  let players: readonly PlayerEntry[] = [];
  let current: CurrentSocket | null = null;
  let nextSocketId = 0;

  function setStatus(next: ScreenStatus): void {
    if (status === next) return;
    status = next;
    for (const fn of [...statusListeners]) fn(next);
  }

  // Detach the handlers and close a socket we no longer care about.
  function discard(cur: CurrentSocket): void {
    cur.sock.onopen = null;
    cur.sock.onmessage = null;
    cur.sock.onclose = null;
    cur.sock.onerror = null;
    cur.sock.close();
  }

  // The one place that calls `deps.openSocket`. Closes and detaches the old
  // socket first. 7.2 wraps the `openSocket` call in `try`/`catch` here.
  function openCurrent(): CurrentSocket {
    if (current !== null) {
      const old = current;
      current = null; // so the old socket's close event is ignored
      discard(old);
    }
    nextSocketId += 1;
    const id = nextSocketId;
    const sock = deps.openSocket(deps.url);
    const cur: CurrentSocket = { id, sock, opened: false, outbox: null };
    current = cur;

    // Every handler checks that its socket is still the current one.
    sock.onopen = () => {
      if (current?.id !== id) return;
      cur.opened = true;
      if (cur.outbox !== null) {
        const text = cur.outbox;
        cur.outbox = null;
        sock.send(text);
      }
    };
    sock.onmessage = (e) => {
      if (current?.id !== id) return;
      if (typeof e.data !== "string") return;
      // 7.2: set `lastRx = deps.now()` here, before `checkMessage`.
      handleText(e.data);
    };
    sock.onclose = () => {
      if (current?.id !== id) return;
      current = null;
      onSocketLost();
    };
    sock.onerror = () => {
      if (current?.id !== id) return;
      // A close event normally follows an error. 7.2 may act on it.
    };
    return cur;
  }

  // The current socket closed by itself. 7.2: start the reconnect here
  // (unless the status is `replaced`, `room-closed` or `server-full`).
  function onSocketLost(): void {}

  // The lobby request for a start mode (11.4, 11.17, 11.18).
  function lobbyRequest(mode: "auto" | "new"): Msg {
    const stored = deps.store.get();
    if (stored === null) return { type: "screen-create" };
    return mode === "auto"
      ? { type: "screen-rejoin", tok: stored.tok }
      : { type: "close-room", tok: stored.tok };
  }

  // Send `msg` on the current socket if it is open. Used by every send method
  // after the `ready` check.
  function writeToCurrent(msg: Msg): void {
    const cur = current;
    if (cur === null || !cur.opened) return;
    cur.sock.send(encode(msg));
  }

  // Sends while not `ready` are dropped.
  function sendIfReady(msg: Msg): void {
    if (status !== "ready") return;
    writeToCurrent(msg);
  }

  function handleText(text: string): void {
    const res = checkMessage(text);
    if (!res.ok) return;
    const msg = res.msg;
    switch (msg.type) {
      case "room": {
        deps.store.set({ tok: msg.tok, room: msg.room });
        room = { code: msg.room, base: msg.base ?? null };
        // 7.2: set `lastRx` and arm the silence timer when entering `ready`.
        setStatus("ready");
        return;
      }
      case "players": {
        if (status !== "ready") return;
        const next: PlayerEntry[] = msg.list.map((p) => ({
          id: p.id,
          name: p.name,
          slot: p.slot,
          st: p.st === "dropped" ? "dropped" : "connected",
        }));
        const kept = new Set(next.map((p) => p.id));
        for (const old of players) if (!kept.has(old.id)) stats.forget(old.id);
        players = next;
        for (const fn of [...playersListeners]) fn(players);
        return;
      }
      case "input": {
        if (status !== "ready" || msg.from === undefined) return;
        // Echo first, so the measured delay does not include game code (13.1).
        writeToCurrent({ type: "echo", to: msg.from, seq: msg.seq });
        stats.input(msg.from, deps.now(), msg.d);
        for (const fn of [...inputListeners]) fn(msg.from, msg.v, msg.t);
        return;
      }
      case "event": {
        if (status !== "ready" || msg.from === undefined) return;
        for (const fn of [...eventListeners]) fn(msg.from, msg.p, msg.seq);
        return;
      }
      // 7.2: "reject" (server-full), "notice" (replaced, room-closed,
      // no-such-player, player-away) and "pong".
      default:
        // Every other type is unexpected.
        return;
    }
  }

  function start(mode: "auto" | "new"): void {
    setStatus("connecting");
    const cur = openCurrent();
    cur.outbox = encode(lobbyRequest(mode));
  }

  return {
    start,
    newRoom() {
      const cur = current;
      if (cur === null || !cur.opened) {
        start("new");
        return;
      }
      // Same socket: it is already a screen connection (11.17, 11.18).
      setStatus("connecting");
      cur.sock.send(encode(lobbyRequest("new")));
    },
    stats(id) {
      return stats.stats(id, deps.now());
    },
    onInput(fn) {
      inputListeners.add(fn);
      return () => {
        inputListeners.delete(fn);
      };
    },
    onEvent(fn) {
      eventListeners.add(fn);
      return () => {
        eventListeners.delete(fn);
      };
    },
    onPlayers(fn) {
      playersListeners.add(fn);
      return () => {
        playersListeners.delete(fn);
      };
    },
    onStatus(fn) {
      statusListeners.add(fn);
      return () => {
        statusListeners.delete(fn);
      };
    },
    onNotice(fn) {
      noticeListeners.add(fn);
      return () => {
        noticeListeners.delete(fn);
      };
    },
    sendPrivate(to, p) {
      sendIfReady({ type: "private", to, p });
    },
    broadcast(p) {
      sendIfReady({ type: "broadcast", p });
    },
    lock() {
      sendIfReady({ type: "lock" });
    },
    unlock() {
      sendIfReady({ type: "unlock" });
    },
    kick(id) {
      sendIfReady({ type: "kick", id });
    },
    get status() {
      return status;
    },
    get room() {
      return room;
    },
    get players() {
      return players;
    },
  };
}
