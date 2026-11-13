// Screen-side connection, used by the Screen_Client and by games.
// The socket factory and clock are passed in, so the same code runs in a
// browser and in tests with fakes.
//
// Core (task 7.1): create/rejoin/close-room, room and player list, input echo
// and stats, events, and the send methods. Task 7.2 adds notices, reconnect,
// the silence check while `ready`, and the `openSocket` throw handling. Task
// 7.4 adds the per-try time limit, the start mode kept across tries, the
// handling of other rejections, and the 120 s give-up.
// Task 7.5 adds wake, the wake burst filter and `dispose()`. Task 7.6 adds the
// player list rules (the "unknown" status, new-Room detection) and the
// "sent" / "not sent" returns of the send methods.

import { checkMessage } from "./check.ts";
import { createDelayStatsTable } from "./delay-stats.ts";
import type { DelayStats } from "./delay-stats.ts";
import { encode } from "./messages.ts";
import type { Cancel, Json, Ms, Msg, PlayerId } from "./messages.ts";
import {
  GIVE_UP_MS,
  PING_TIMEOUT_MS,
  RECONNECT_DELAYS_MS,
  SILENCE_MS,
  TRY_TIMEOUT_MS,
  WAKE_DEBOUNCE_MS,
} from "./phone-link.ts";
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
  | "room-closed"
  | "room-lost"; // the last four are end states

// Why the link ended with "room-lost": the give-up request failed while a
// token was stored (11.30), or no token was stored (11.31).
export type LostReason = "gave-up" | "unreachable";

export type PlayerEntry = {
  id: PlayerId;
  name: string;
  slot: number;
  st: "connected" | "dropped" | "unknown"; // the server only sends the first two (4.2, 11.47)
};

export type SendResult = "sent" | "not sent";

export type ScreenLink = {
  start(mode: "auto" | "new"): void; // auto: rejoin if stored; new: close-room if stored, else create.
  // The retry button of 11.35 calls start("auto").
  newRoom(): void; // same as start("new"), on the open socket if there is one
  readonly status: ScreenStatus;
  readonly lostReason: LostReason | null; // set only while status is "room-lost"
  readonly room: { code: string; base: string | null; lost: boolean } | null; // lost: this Room replaced a lost one (11.37)
  readonly players: readonly PlayerEntry[];
  stats(id: PlayerId): DelayStats;
  // Game API.
  onInput(fn: (from: PlayerId, v: readonly number[], t: Ms) => void): Cancel;
  onEvent(fn: (from: PlayerId, p: Json, seq: number) => void): Cancel;
  onPlayers(fn: (list: readonly PlayerEntry[]) => void): Cancel;
  onStatus(fn: (s: ScreenStatus) => void): Cancel;
  onNotice(fn: (n: "no-such-player" | "player-away", id: PlayerId) => void): Cancel;
  sendPrivate(to: PlayerId, p: Json): SendResult;
  broadcast(p: Json): SendResult;
  lock(): SendResult;
  unlock(): SendResult;
  kick(id: PlayerId): SendResult;
  dispose(): void; // tear down silently; every later call does nothing (11.42-11.46)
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
  setTimer: (ms: Ms, fn: () => void) => Cancel; // backoff, try timer, give-up clock, silence, ping timeout
  onWake: (fn: () => void) => Cancel; // page visible again, or `online`
  store: ScreenStore;
};

type CurrentSocket = {
  id: number; // from a counter that only goes up
  sock: SocketLike;
  opened: boolean;
  outbox: string | null; // text to send as soon as the socket opens
};

// The one ping waiting for its pong. It belongs to one socket and one `n`.
type PendingPing = { n: number; sockId: number; cancel: Cancel };

// What the try in flight sent (or will send on open).
type Req = "create" | "rejoin" | "close" | "give-up";

// The Try_Time_Limit of the try in flight, bound to its socket (11.25).
type TryTimer = { sockId: number; cancel: Cancel };

export function createScreenLink(deps: ScreenLinkDeps): ScreenLink {
  const stats = createDelayStatsTable();
  const inputListeners = new Set<(from: PlayerId, v: readonly number[], t: Ms) => void>();
  const eventListeners = new Set<(from: PlayerId, p: Json, seq: number) => void>();
  const playersListeners = new Set<(list: readonly PlayerEntry[]) => void>();
  const statusListeners = new Set<(s: ScreenStatus) => void>();
  const noticeListeners = new Set<(n: "no-such-player" | "player-away", id: PlayerId) => void>();

  let status: ScreenStatus = "connecting";
  let lostReason: LostReason | null = null;
  let room: { code: string; base: string | null; lost: boolean } | null = null;
  let players: readonly PlayerEntry[] = [];
  let current: CurrentSocket | null = null;
  let nextSocketId = 0;

  // Tries. `mode` is "new" from start("new") / newRoom() until a `room` reply
  // and picks every try's request (11.26, 11.27). `tries` counts the failed
  // tries since the last `room` reply or start() / newRoom() and picks the
  // next wait (11.20). `req` is the request of the try in flight.
  let mode: "auto" | "new" = "auto";
  let req: Req | null = null;
  let tries = 0;
  let retryWait: { cancel: Cancel } | null = null;
  let tryTimer: TryTimer | null = null;
  // The one GIVE_UP_MS clock (11.28).
  let giveUp: { cancel: Cancel } | null = null;

  // Liveness while `ready` (11.22). `lastRx` is the time the last text arrived
  // on the current socket. One lazy timer runs only while `ready`.
  let lastRx: Ms = 0;
  let silence: { cancel: Cancel } | null = null;
  let pingCounter = 0;
  let pendingPing: PendingPing | null = null;

  // Time of the last Wake_Event acted on (11.41).
  let lastWakeAt: Ms | null = null;
  // Set by `dispose()`; every timer and socket callback checks it first (11.46).
  let disposed = false;

  function setStatus(next: ScreenStatus): void {
    if (status === next) return;
    const wasReady = status === "ready";
    status = next;
    if (next !== "room-lost") lostReason = null;
    let markedUnknown = false;
    if (next === "ready") armSilence(SILENCE_MS);
    else if (wasReady) {
      clearSilence();
      clearPing();
      // Leaving `ready` for any reason but dispose(): the list is no longer
      // confirmed by the server (11.47). Delay_Stats are kept.
      if (players.length > 0) {
        players = players.map((p) => ({ ...p, st: "unknown" as const }));
        markedUnknown = true;
      }
    }
    if (markedUnknown) for (const fn of [...playersListeners]) fn(players);
    for (const fn of [...statusListeners]) fn(next);
  }

  function clearSilence(): void {
    if (silence === null) return;
    const s = silence;
    silence = null;
    s.cancel();
  }

  function armSilence(ms: Ms): void {
    clearSilence();
    const token: { cancel: Cancel } = { cancel: () => {} };
    token.cancel = deps.setTimer(ms, () => {
      if (disposed || silence !== token) return;
      silence = null;
      checkSilence();
    });
    silence = token;
  }

  // If a text arrived less than SILENCE_MS ago, wait for the rest; otherwise
  // ping (unless one is pending) and wait again (11.22).
  function checkSilence(): void {
    if (status !== "ready") return;
    const quiet = deps.now() - lastRx;
    if (quiet < SILENCE_MS) {
      armSilence(SILENCE_MS - quiet);
      return;
    }
    sendPing();
    // `sendPing` does not change the status, so the link is still `ready`.
    armSilence(SILENCE_MS);
  }

  function clearPing(): void {
    if (pendingPing === null) return;
    const pending = pendingPing;
    pendingPing = null;
    pending.cancel();
  }

  // At most one ping is pending; while one is, no new ping is sent and its
  // deadline is kept. No `pong` in time: the socket is treated as dead.
  function sendPing(): void {
    const cur = current;
    if (status !== "ready" || cur === null || !cur.opened) return;
    if (pendingPing !== null) return;
    pingCounter += 1;
    const n = pingCounter;
    const sockId = cur.id;
    const cancel = deps.setTimer(PING_TIMEOUT_MS, () => {
      if (disposed) return;
      const pending = pendingPing;
      if (pending === null || pending.n !== n || pending.sockId !== sockId) return;
      pendingPing = null;
      const dead = current;
      if (dead === null || dead.id !== sockId) return;
      // Same path as a close: the close event of this socket is ignored
      // because `current` is null before the socket is closed.
      current = null;
      discard(dead);
      linkLost();
    });
    pendingPing = { n, sockId, cancel };
    cur.sock.send(encode({ type: "ping", n }));
  }

  function clearRetry(): void {
    cancelRetryTimer();
    tries = 0;
  }

  // The link is dropped and the host must act: no more tries, every timer of
  // the tries cancelled, socket closed.
  function stopLink(next: ScreenStatus): void {
    clearRetry();
    cancelTryTimer();
    cancelGiveUp();
    clearPing();
    dropCurrent();
    req = null;
    setStatus(next);
  }

  function endLost(reason: LostReason): void {
    // Set before `stopLink`, so status listeners see it when the status
    // changes to "room-lost". `setStatus` keeps it for "room-lost".
    lostReason = reason;
    stopLink("room-lost");
  }

  // Close the current socket, if any; its events are ignored from now on.
  function dropCurrent(): void {
    if (current === null) return;
    const old = current;
    current = null; // so the old socket's close event is ignored
    clearPing();
    discard(old);
  }

  // The socket of a linked Room is lost (close or ping timeout while `ready`):
  // the give-up clock starts now, then the tries begin (11.19, 11.28).
  function linkLost(): void {
    restartGiveUp();
    failTry();
  }

  // The one path for a failed try (11.19, 11.24, 11.25, 11.51). The caller has
  // already dropped the try's socket. A failed give-up request ends the link
  // (11.30).
  function failTry(): void {
    cancelTryTimer();
    if (req === "give-up") {
      endLost("gave-up");
      return;
    }
    req = null;
    setStatus("reconnecting");
    scheduleRetry();
  }

  // Wait 250, 500, 1000, 2000 ms, then 2000 ms again, until a `room` reply,
  // "server-full" or the give-up clock (11.20).
  function scheduleRetry(): void {
    cancelRetryTimer();
    const wait = RECONNECT_DELAYS_MS[Math.min(tries, RECONNECT_DELAYS_MS.length - 1)]!;
    tries += 1;
    const token: { cancel: Cancel } = { cancel: () => {} };
    token.cancel = deps.setTimer(wait, () => {
      if (disposed || retryWait !== token) return;
      retryWait = null;
      retryNow();
    });
    retryWait = token;
  }

  function cancelRetryTimer(): void {
    if (retryWait === null) return;
    const w = retryWait;
    retryWait = null;
    w.cancel();
  }

  // One reconnect try with the request of the current mode.
  function retryNow(): void {
    if (status !== "reconnecting") return;
    beginTry(lobbyRequest());
  }

  // Open a new socket for a try, queue its request and arm its TryTimer. An
  // `openSocket` throw is a failed try (11.24).
  function beginTry(r: { req: Req; msg: Msg }): void {
    req = r.req;
    const cur = openCurrent();
    if (cur === null) {
      failTry();
      return;
    }
    cur.outbox = encode(r.msg);
    armTryTimer(cur.id);
  }

  function cancelTryTimer(): void {
    if (tryTimer === null) return;
    const t = tryTimer;
    tryTimer = null;
    t.cancel();
  }

  // At most one TryTimer; arming a new one cancels the old one. On fire with
  // its socket still current, the try failed (11.25).
  function armTryTimer(sockId: number): void {
    cancelTryTimer();
    const token: TryTimer = { sockId, cancel: () => {} };
    token.cancel = deps.setTimer(TRY_TIMEOUT_MS, () => {
      if (disposed || tryTimer !== token) return;
      tryTimer = null;
      if (current === null || current.id !== sockId) return;
      dropCurrent();
      failTry();
    });
    tryTimer = token;
  }

  function cancelGiveUp(): void {
    if (giveUp === null) return;
    const g = giveUp;
    giveUp = null;
    g.cancel();
  }

  // Start the give-up clock again from now. Failed tries never call this.
  function restartGiveUp(): void {
    cancelGiveUp();
    const token: { cancel: Cancel } = { cancel: () => {} };
    token.cancel = deps.setTimer(GIVE_UP_MS, () => {
      if (disposed || giveUp !== token) return;
      giveUp = null;
      onGiveUp();
    });
    giveUp = token;
  }

  // 120 s without a `room` reply (11.28–11.32): stop the tries; with a token
  // stored, send one `close-room` on a new socket, else end as unreachable.
  function onGiveUp(): void {
    if (status !== "connecting" && status !== "reconnecting") return;
    dropCurrent();
    cancelTryTimer();
    cancelRetryTimer();
    const stored = deps.store.get();
    if (stored === null) {
      endLost("unreachable");
      return;
    }
    setStatus("reconnecting");
    beginTry({ req: "give-up", msg: { type: "close-room", tok: stored.tok } });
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
  // socket first. Returns null when `openSocket` throws; then `current` stays
  // null and the caller handles it like a close (11.24).
  function openCurrent(): CurrentSocket | null {
    dropCurrent();
    nextSocketId += 1;
    const id = nextSocketId;
    let sock: SocketLike;
    try {
      sock = deps.openSocket(deps.url);
    } catch {
      return null;
    }
    const cur: CurrentSocket = { id, sock, opened: false, outbox: null };
    current = cur;

    // Every handler checks that its socket is still the current one.
    sock.onopen = () => {
      if (disposed || current?.id !== id) return;
      cur.opened = true;
      if (cur.outbox !== null) {
        const text = cur.outbox;
        cur.outbox = null;
        sock.send(text);
      }
    };
    sock.onmessage = (e) => {
      if (disposed || current?.id !== id) return;
      if (typeof e.data !== "string") return;
      // Any text proves the socket is alive, valid or not (11.22).
      lastRx = deps.now();
      handleText(e.data);
    };
    sock.onclose = () => {
      if (disposed || current?.id !== id) return;
      current = null;
      clearPing();
      onSocketLost();
    };
    sock.onerror = () => {
      if (disposed || current?.id !== id) return;
      // A close event normally follows an error. A try that has not got its
      // reply counts as failed at once, whichever event comes first.
      if (status === "connecting" || status === "reconnecting") {
        dropCurrent();
        failTry();
      }
    };
    return cur;
  }

  // The current socket closed by itself (11.19). End states discard their
  // socket first, so they never get here.
  function onSocketLost(): void {
    if (isStopped()) return;
    if (status === "ready") linkLost();
    else failTry();
  }

  // The request of a try for the current mode (11.4, 11.17, 11.18, 11.26,
  // 11.27).
  function lobbyRequest(): { req: Req; msg: Msg } {
    const stored = deps.store.get();
    if (stored === null) return { req: "create", msg: { type: "screen-create" } };
    return mode === "auto"
      ? { req: "rejoin", msg: { type: "screen-rejoin", tok: stored.tok } }
      : { req: "close", msg: { type: "close-room", tok: stored.tok } };
  }

  // Send `msg` on the current socket if it is open. Used by the echo.
  function writeToCurrent(msg: Msg): void {
    if (disposed) return;
    const cur = current;
    if (cur === null || !cur.opened) return;
    cur.sock.send(encode(msg));
  }

  // The game send methods (11.49, 11.50): written during the call and "sent"
  // only while linked to a Room on an open socket; otherwise nothing is
  // written or queued and the result is "not sent".
  function sendIfReady(msg: Msg): SendResult {
    const cur = current;
    if (disposed || status !== "ready" || cur === null || !cur.opened) return "not sent";
    cur.sock.send(encode(msg));
    return "sent";
  }

  function handleText(text: string): void {
    const res = checkMessage(text);
    if (!res.ok) return;
    const msg = res.msg;
    switch (msg.type) {
      case "room": {
        // Compare with the stored token before it is replaced (11.36).
        const old = deps.store.get();
        const isNew = old === null || old.tok !== msg.tok;
        deps.store.set({ tok: msg.tok, room: msg.room });
        // The server answered: no more tries, no give-up.
        clearRetry();
        cancelTryTimer();
        cancelGiveUp();
        if (isNew) {
          // A new Room: nothing of the old one carries over (11.36).
          for (const p of players) stats.forget(p.id);
          players = [];
          for (const fn of [...playersListeners]) fn(players);
        }
        room = {
          code: msg.room,
          base: msg.base ?? null,
          lost: isNew && (req === "rejoin" || req === "give-up") && mode === "auto",
        };
        mode = "auto";
        req = null;
        lastRx = deps.now();
        setStatus("ready"); // arms the silence timer when entering `ready`
        return;
      }
      case "reject": {
        // Only a refusal of a try's request matters here (1.11, 11.51).
        if (status !== "connecting" && status !== "reconnecting") return;
        cancelTryTimer();
        if (msg.r === "server-full") {
          stopLink("server-full");
          return;
        }
        dropCurrent();
        failTry();
        return;
      }
      case "notice": {
        switch (msg.n) {
          case "replaced":
            // Another tab owns this Room now: no more rejoins (11.11).
            if (isStopped()) return;
            stopLink("replaced");
            return;
          case "room-closed":
            if (isStopped()) return;
            deps.store.clear();
            stopLink("room-closed");
            return;
          case "no-such-player":
          case "player-away": {
            if (status !== "ready" || msg.id === undefined) return;
            const id = msg.id;
            for (const fn of [...noticeListeners]) fn(msg.n, id);
            return;
          }
          default:
            return;
        }
      }
      case "pong": {
        // Only the pong for the pending ping of this socket counts.
        const pending = pendingPing;
        if (pending === null || current === null) return;
        if (pending.sockId !== current.id || pending.n !== msg.n) return;
        clearPing();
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
      default:
        // Every other type is unexpected.
        return;
    }
  }

  function isStopped(): boolean {
    return (
      status === "replaced" ||
      status === "room-closed" ||
      status === "server-full" ||
      status === "room-lost"
    );
  }

  // A request started by a page load, "New room" or the retry button: the
  // failed-try count and the give-up clock start again (11.20, 11.28).
  function beginRequest(m: "auto" | "new"): void {
    mode = m;
    clearRetry();
    cancelTryTimer();
    restartGiveUp();
    setStatus("connecting");
  }

  function start(m: "auto" | "new"): void {
    if (disposed) return;
    beginRequest(m);
    beginTry(lobbyRequest());
  }

  // The page is back or the network is back (11.38-11.41).
  function handleWake(): void {
    if (disposed) return;
    // Burst filter: too soon after the last acted-on wake, ignore it and do
    // not move the window (11.41).
    const now = deps.now();
    if (lastWakeAt !== null && now - lastWakeAt < WAKE_DEBOUNCE_MS) return;
    lastWakeAt = now;
    if (status === "ready") {
      // `sendPing` sends nothing while a ping waits and keeps its deadline (11.40).
      sendPing();
      return;
    }
    if (status !== "reconnecting" || req === "give-up") return;
    if (req !== null) {
      // A try is in flight and may be stuck: discard it, count it as failed.
      cancelTryTimer();
      dropCurrent();
      req = null;
      tries += 1;
    } else {
      cancelRetryTimer();
    }
    // The give-up clock keeps running.
    retryNow();
  }

  const cancelWake = deps.onWake(handleWake);

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    cancelWake();
    cancelRetryTimer();
    cancelGiveUp();
    cancelTryTimer();
    clearSilence();
    clearPing();
    dropCurrent(); // detaches handlers and closes; no close-room; store kept
  }

  return {
    start,
    dispose,
    newRoom() {
      if (disposed) return;
      const cur = current;
      if (cur === null || !cur.opened) {
        start("new");
        return;
      }
      // Same socket: it is already a screen connection (11.17, 11.18).
      beginRequest("new");
      const r = lobbyRequest();
      req = r.req;
      cur.sock.send(encode(r.msg));
      armTryTimer(cur.id);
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
      return sendIfReady({ type: "private", to, p });
    },
    broadcast(p) {
      return sendIfReady({ type: "broadcast", p });
    },
    lock() {
      return sendIfReady({ type: "lock" });
    },
    unlock() {
      return sendIfReady({ type: "unlock" });
    },
    kick(id) {
      return sendIfReady({ type: "kick", id });
    },
    get status() {
      return status;
    },
    get lostReason() {
      return lostReason;
    },
    get room() {
      return room;
    },
    get players() {
      return players;
    },
  };
}
