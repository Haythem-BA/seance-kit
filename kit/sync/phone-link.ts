// Phone-side connection, shared by the Phone_Client and Phantoms.
// The socket factory, clock, timers and scheduler are passed in, so the same
// code runs in a browser, in Node, and in tests with fakes.
//
// Core (task 6.1): join/rejoin, tokens, Send_Loop and DelayTracker wiring,
// echo, private and broadcast. Task 6.2 adds `sendEvent`. Task 6.4 adds notices
// and endings. Task 6.5 adds reconnect. Task 6.6 adds the wake ping. Task 6.8
// adds the Try_Time_Limit and lets a wake cancel a stuck reconnect try. Task
// 6.9 adds the wake ping in the Screen_Away_State, `dispose()`, and the
// "join-failed" / "rejoin-failed" endings. Task 6.11 adds the silence check.
// Task 6.12 adds the wake burst filter and handles `openSocket` throwing.

import { checkMessage } from "./check.ts";
import { createDelayTracker } from "./delay.ts";
import { encode } from "./messages.ts";
import type { Cancel, Json, Ms, Msg, PlayerId } from "./messages.ts";
import { createSendLoop } from "./send-loop.ts";
import type { Scheduler } from "./send-loop.ts";

export type SocketLike = {
  send(text: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
};

export const PING_TIMEOUT_MS = 1000;
// Try_Time_Limit: a join, a page-load rejoin or a reconnect try must get a
// reply within this time, counted from the start of the attempt (10.21).
export const TRY_TIMEOUT_MS = 5000;
// Waits before reconnect tries 1, 2, 3, 4; every later try waits the last one.
export const RECONNECT_DELAYS_MS: readonly number[] = [250, 500, 1000, 2000];
export const GIVE_UP_MS = 120_000;
// Silence_Limit: with no text on the linked socket for this long, send a ping
// (10.29). Also used by screen-link.ts.
export const SILENCE_MS = 3000;
// Wake_Events closer than this to the last acted-on wake count once (10.32),
// so `visibilitychange` and `online` fired together on unlock act once.
export const WAKE_DEBOUNCE_MS = 500;

export type TokenStore = {
  get(room: string): string | null;
  set(room: string, tok: string): void;
  delete(room: string): void;
};

export type PhoneLinkDeps = {
  url: string; // ".../ws"
  openSocket: (url: string) => SocketLike;
  now: () => Ms;
  setTimer: (ms: Ms, fn: () => void) => Cancel; // reconnect backoff, give-up, ping timeout, try timer, silence timer
  scheduler: Scheduler; // for the Send_Loop
  onWake: (fn: () => void) => Cancel; // reconnect now; wake ping
  tokens: TokenStore;
};

export type LinkStatus =
  | "idle"
  | "joining"
  | "connected"
  | "screen-away"
  | "reconnecting"
  | "ended";

export type EndReason =
  | "kicked"
  | "replaced"
  | "room-closed"
  | "left"
  | "bad-token"
  | "gave-up"
  | "join-failed"
  | "rejoin-failed";

export type LinkEvent =
  | { e: "status"; status: LinkStatus }
  | { e: "joined"; room: string; id: PlayerId; name: string; slot: number }
  | { e: "reject"; r: string }
  | { e: "ended"; why: EndReason }
  | { e: "delay"; ms: number }
  | { e: "private"; p: Json }
  | { e: "broadcast"; p: Json };

export type LinkPlayer = { room: string; id: PlayerId; name: string; slot: number };

export type PhoneLink = {
  join(room: string, name: string): void;
  rejoin(room: string): boolean; // false when no token is stored for that room
  leave(): void;
  setInput(v: readonly number[]): void;
  sendEvent(p: Json): "sent" | "not sent";
  on(fn: (ev: LinkEvent) => void): Cancel;
  dispose(): void; // tear down silently; every later call is a no-op (10.24–10.28)
  readonly status: LinkStatus;
  readonly player: LinkPlayer | null;
  readonly rejects: readonly string[];
  readonly notices: readonly string[];
};

// The one ping waiting for its pong, shared by the wake check and the silence
// check (10.31). It belongs to one socket and one `n`.
type PendingPing = { n: number; sockId: number; cancel: Cancel };

type CurrentSocket = {
  id: number; // from a counter that only goes up
  sock: SocketLike;
  opened: boolean;
  outbox: string | null; // text to send as soon as the socket opens
};

export function createPhoneLink(deps: PhoneLinkDeps): PhoneLink {
  const delay = createDelayTracker();
  const listeners = new Set<(ev: LinkEvent) => void>();
  const rejects: string[] = [];
  const notices: string[] = [];

  let status: LinkStatus = "idle";
  let player: LinkPlayer | null = null;
  let current: CurrentSocket | null = null;
  let nextSocketId = 0;
  // What the pending join/rejoin attempt is, so `joined` knows whether the
  // Player is new (Send_Loop seq starts again) or restored.
  let attempt: "join" | "rejoin" = "join";
  // Event seq belongs to the Player: it continues across reconnects and starts
  // again only on a new `join`. The input seq lives in the Send_Loop.
  let eventSeq = 0;
  // Room of the pending rejoin, so a "bad-token" reject deletes the right token.
  let rejoinRoom: string | null = null;

  // Reconnect state. `closedAt` is set when the link drops and cleared when a
  // rejoin works or the link ends. It is not reset by a wake.
  let closedAt: Ms | null = null;
  let tries = 0; // failed tries since the drop; picks the next wait
  let tryInFlight = false;
  let cancelWait: Cancel | null = null; // the timer before the next try
  let cancelGiveUp: Cancel | null = null; // the timer at closedAt + 120 s

  // Ping: at most one pending, from the wake check or the silence check.
  let pingCounter = 0;
  let pendingPing: PendingPing | null = null;

  // Liveness while linked (10.29). `lastRx` is the time the last text arrived
  // on the current socket (or of `joined`). One lazy timer runs only while
  // `connected` or `screen-away`; it is not re-armed per message.
  let lastRx: Ms = 0;
  let silence: { cancel: Cancel } | null = null;

  // The Try_Time_Limit of the attempt in flight, bound to its socket id. At
  // most one exists; arming a new one cancels the old one.
  let tryTimer: { sockId: number; cancel: Cancel } | null = null;

  // Time of the last Wake_Event the link acted on (10.32).
  let lastWakeAt: Ms | null = null;

  // Set by `dispose()`. Every method, timer callback and socket handler checks
  // it first, so nothing happens after the link is torn down (10.28).
  let disposed = false;

  const sendLoop = createSendLoop({
    scheduler: deps.scheduler,
    now: deps.now,
    canSend: () => !disposed && (status === "connected" || status === "screen-away"),
    write: (msg) => writeToCurrent(msg),
    takeSamples: () => delay.take(),
    onSent: (seq, t) => delay.sent(seq, t),
  });

  function emit(ev: LinkEvent): void {
    for (const fn of [...listeners]) fn(ev);
  }

  function setStatus(next: LinkStatus): void {
    if (status === next) return;
    const wasLinked = status === "connected" || status === "screen-away";
    const nowLinked = next === "connected" || next === "screen-away";
    status = next;
    // Moving between `connected` and `screen-away` keeps the running timer.
    if (nowLinked && !wasLinked) armSilence(SILENCE_MS);
    else if (!nowLinked) clearSilence();
    emit({ e: "status", status });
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

  // Silence check (10.29): if a text arrived less than SILENCE_MS ago, wait
  // for the rest; otherwise ping (unless one is pending) and wait again.
  function checkSilence(): void {
    if (status !== "connected" && status !== "screen-away") return;
    const quiet = deps.now() - lastRx;
    if (quiet < SILENCE_MS) {
      armSilence(SILENCE_MS - quiet);
      return;
    }
    sendPing();
    // `sendPing` may not change the status, so the link is still linked here.
    armSilence(SILENCE_MS);
  }

  function writeToCurrent(msg: Msg): void {
    if (disposed) return;
    const cur = current;
    if (cur === null || !cur.opened) return;
    cur.sock.send(encode(msg));
  }

  // Detach the handlers and close a socket we no longer care about.
  function discard(cur: CurrentSocket): void {
    cur.sock.onopen = null;
    cur.sock.onmessage = null;
    cur.sock.onclose = null;
    cur.sock.onerror = null;
    cur.sock.close();
  }

  // The one place that calls `deps.openSocket` (10.33, 10.34). Closes and
  // detaches the old socket first. Returns null when `openSocket` throws; then
  // `current` stays null and no try timer is left armed, and the caller treats
  // it like that socket closing before a reply.
  function openCurrent(): CurrentSocket | null {
    if (current !== null) {
      const old = current;
      current = null;
      clearPing();
      discard(old);
    }
    nextSocketId += 1;
    const id = nextSocketId;
    let sock: SocketLike;
    try {
      sock = deps.openSocket(deps.url);
    } catch {
      clearTryTimer();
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
      // Any text proves the socket is alive, valid or not (10.29).
      lastRx = deps.now();
      handleText(e.data);
    };
    sock.onclose = () => {
      if (disposed || current?.id !== id) return;
      current = null;
      clearPing();
      clearTryTimer();
      if (status === "joining") {
        // A join or page-load rejoin lost its socket before a reply (3.23, 10.22).
        failJoin();
      } else if (status === "reconnecting" && tryInFlight) {
        // The try failed: the socket closed before `joined`.
        failTry();
      } else if (isLinked()) {
        // Close of a linked socket without a notice that ends the link.
        startReconnect();
      }
    };
    sock.onerror = () => {
      if (disposed || current?.id !== id) return;
      // A close event normally follows an error. A try that fails to open
      // counts as failed at once, whichever of the two events comes first.
      if (status === "reconnecting" && tryInFlight) {
        current = null;
        clearPing();
        discard(cur);
        failTry();
      } else if (status === "joining") {
        // A join or page-load rejoin fails at once on an error (3.23, 10.22).
        failJoin();
      }
    };
    return cur;
  }

  function clearTryTimer(): void {
    if (tryTimer === null) return;
    const t = tryTimer;
    tryTimer = null;
    t.cancel();
  }

  // Arm the Try_Time_Limit for the attempt on the current socket (10.21).
  function armTryTimer(): void {
    clearTryTimer();
    const cur = current;
    if (cur === null) return;
    const sockId = cur.id;
    const cancel = deps.setTimer(TRY_TIMEOUT_MS, () => {
      if (disposed) return;
      if (tryTimer === null || tryTimer.sockId !== sockId) return;
      tryTimer = null;
      const stuck = current;
      if (stuck === null || stuck.id !== sockId) return;
      if (status === "reconnecting" && tryInFlight) {
        // No `joined` in time: the try failed. Its close event is ignored
        // because `current` is null before the socket is closed.
        current = null;
        clearPing();
        discard(stuck);
        failTry();
      } else if (status === "joining") {
        // A join or page-load rejoin got no reply in time (3.23, 10.22).
        failJoin();
      }
    });
    tryTimer = { sockId, cancel };
  }

  // A join or page-load rejoin got no reply: its socket closed, errored or the
  // Try_Time_Limit passed. End the link; `endLink` discards the socket (if it
  // is still current) and cancels the try timer. The token store is not
  // touched: a join has none to delete, a page-load rejoin keeps its token.
  function failJoin(): void {
    endLink(attempt === "join" ? "join-failed" : "rejoin-failed", false);
  }

  // Send `msg` once the current socket is open. Reuse the socket of an earlier
  // attempt (idle after a `reject`, or still waiting for a reply); open a
  // fresh one when the link is already connected. Returns false when opening
  // the socket threw.
  function sendLobby(msg: Msg): boolean {
    const reuse = current !== null && (status === "idle" || status === "joining");
    const cur = reuse && current !== null ? current : openCurrent();
    if (cur === null) return false;
    const text = encode(msg);
    if (cur.opened) cur.sock.send(text);
    else cur.outbox = text;
    return true;
  }

  function handleText(text: string): void {
    const res = checkMessage(text);
    if (!res.ok) return;
    const msg = res.msg;
    switch (msg.type) {
      case "joined": {
        if (!awaitingReply()) return;
        deps.tokens.set(msg.room, msg.tok);
        clearReconnect(); // also cancels the try timer
        delay.resetPending();
        if (attempt === "join") {
          sendLoop.reset();
          eventSeq = 0;
        }
        player = { room: msg.room, id: msg.id, name: msg.name, slot: msg.slot };
        lastRx = deps.now();
        sendLoop.start();
        setStatus("connected");
        emit({ e: "joined", room: msg.room, id: msg.id, name: msg.name, slot: msg.slot });
        return;
      }
      case "reject": {
        if (!awaitingReply()) return;
        clearTryTimer();
        if (attempt === "rejoin" && msg.r === "bad-token") {
          // The token is no good: forget it and let the player join again.
          const room = status === "reconnecting" ? (player?.room ?? rejoinRoom) : rejoinRoom;
          if (room !== null) deps.tokens.delete(room);
          endLink("bad-token", false);
          return;
        }
        if (status === "reconnecting") {
          // Any other refusal of a try counts as a failed try.
          const old = current;
          current = null;
          if (old !== null) discard(old);
          failTry();
          return;
        }
        rejects.push(msg.r);
        // The socket stays open for the next try.
        setStatus("idle");
        emit({ e: "reject", r: msg.r });
        return;
      }
      case "echo": {
        if (player === null) return;
        const sample = delay.echo(msg.seq, deps.now());
        if (sample !== null) emit({ e: "delay", ms: sample });
        return;
      }
      case "private": {
        if (player === null) return;
        emit({ e: "private", p: msg.p });
        return;
      }
      case "broadcast": {
        if (player === null) return;
        emit({ e: "broadcast", p: msg.p });
        return;
      }
      case "notice": {
        handleNotice(msg.n);
        return;
      }
      case "pong": {
        // Only the pong for the pending ping of this socket counts. Socket
        // ownership is already checked by `onmessage`; the id is checked again
        // here because the ping belongs to one socket.
        const pending = pendingPing;
        if (pending === null || current === null) return;
        if (pending.sockId !== current.id || pending.n !== msg.n) return;
        clearPing();
        return;
      }
      default:
        // Every other type is unexpected.
        return;
    }
  }

  function isLinked(): boolean {
    return player !== null && (status === "connected" || status === "screen-away");
  }

  // A reply (`joined` or `reject`) is expected: a join or rejoin was sent, or
  // a reconnect try is in flight.
  function awaitingReply(): boolean {
    return status === "joining" || (status === "reconnecting" && tryInFlight);
  }

  // Cancel the reconnect timers and forget the drop.
  function clearReconnect(): void {
    if (cancelWait !== null) {
      cancelWait();
      cancelWait = null;
    }
    if (cancelGiveUp !== null) {
      cancelGiveUp();
      cancelGiveUp = null;
    }
    clearTryTimer();
    closedAt = null;
    tries = 0;
    tryInFlight = false;
  }

  function clearPing(): void {
    if (pendingPing === null) return;
    const pending = pendingPing;
    pendingPing = null;
    pending.cancel();
  }

  // Wake check (10.18, 10.19) and silence check (10.29, 10.30): ask the Server
  // for a pong. If none comes in time, the socket is treated as dead. At most
  // one ping is pending; while one is, no new ping is sent and its deadline is
  // kept (10.31).
  function sendPing(): void {
    const cur = current;
    if (!isLinked() || cur === null || !cur.opened) return;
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
      // Same path as an unexpected close: the close event of this socket is
      // ignored because `current` is null before the socket is closed.
      current = null;
      discard(dead);
      if (isLinked()) startReconnect();
    });
    pendingPing = { n, sockId, cancel };
    cur.sock.send(encode({ type: "ping", n }));
  }

  // The linked socket closed without an ending notice (10.6).
  function startReconnect(): void {
    closedAt = deps.now();
    tries = 0;
    tryInFlight = false;
    setStatus("reconnecting");
    armGiveUp(GIVE_UP_MS);
    scheduleTry();
  }

  function armGiveUp(ms: Ms): void {
    cancelGiveUp = deps.setTimer(ms, () => {
      if (disposed) return;
      cancelGiveUp = null;
      if (status !== "reconnecting" || closedAt === null) return;
      const elapsed = deps.now() - closedAt;
      if (elapsed >= GIVE_UP_MS) giveUp();
      else armGiveUp(GIVE_UP_MS - elapsed); // the timer fired early
    });
  }

  function giveUp(): void {
    // Keep the token and `player`, so the UI still knows the room code.
    endLink("gave-up", false);
  }

  function scheduleTry(): void {
    const wait = RECONNECT_DELAYS_MS[Math.min(tries, RECONNECT_DELAYS_MS.length - 1)]!;
    cancelWait = deps.setTimer(wait, () => {
      if (disposed) return;
      cancelWait = null;
      tryNow();
    });
  }

  // A try failed (close, error, or a refusal other than "bad-token").
  function failTry(): void {
    clearTryTimer();
    tryInFlight = false;
    tries += 1;
    if (closedAt !== null && deps.now() - closedAt >= GIVE_UP_MS) {
      giveUp();
      return;
    }
    scheduleTry();
  }

  function tryNow(): void {
    if (status !== "reconnecting" || tryInFlight || closedAt === null) return;
    if (deps.now() - closedAt >= GIVE_UP_MS) {
      giveUp();
      return;
    }
    const room = player?.room ?? null;
    const tok = room === null ? null : deps.tokens.get(room);
    if (room === null || tok === null) {
      // Nothing to rejoin with.
      endLink("bad-token", false);
      return;
    }
    tryInFlight = true;
    attempt = "rejoin";
    rejoinRoom = room;
    const cur = openCurrent();
    if (cur === null) {
      // `openSocket` threw: the try failed, next try after the backoff (10.33).
      failTry();
      return;
    }
    cur.outbox = encode({ type: "rejoin", room, tok });
    armTryTimer();
  }

  // The page is back or the network is back (10.9).
  function handleWake(): void {
    if (disposed) return;
    // Burst filter (10.32): a wake too soon after the last acted-on wake is
    // ignored and does not move the window.
    const now = deps.now();
    if (lastWakeAt !== null && now - lastWakeAt < WAKE_DEBOUNCE_MS) return;
    lastWakeAt = now;
    if (status === "connected" || status === "screen-away") {
      // If a ping is pending, `sendPing` sends nothing and keeps its deadline (10.31).
      sendPing();
      return;
    }
    if (status !== "reconnecting") return;
    if (tryInFlight) {
      // A try may be stuck (for example a socket opened while the phone slept).
      // Discard it, count it as failed so the backoff moves on, and try again
      // at once. `closedAt` is kept, so the 120 s limit is unchanged.
      clearTryTimer();
      const stuck = current;
      current = null;
      clearPing();
      if (stuck !== null) discard(stuck);
      tryInFlight = false;
      tries += 1;
      tryNow();
      return;
    }
    if (cancelWait !== null) {
      cancelWait();
      cancelWait = null;
      tryNow();
    }
  }

  // Stop for good: no reconnect. `current` is set to null before the socket is
  // closed, so the close event of that socket is ignored.
  function endLink(why: EndReason, deleteToken: boolean): void {
    if (deleteToken && player !== null) deps.tokens.delete(player.room);
    clearReconnect();
    clearPing();
    sendLoop.stop();
    if (current !== null) {
      const old = current;
      current = null;
      discard(old);
    }
    setStatus("ended");
    emit({ e: "ended", why });
  }

  function handleNotice(n: string): void {
    // Notices only matter while linked to a Player.
    if (!isLinked()) return;
    switch (n) {
      case "kicked":
        notices.push(n);
        endLink("kicked", true);
        return;
      case "room-closed":
        notices.push(n);
        endLink("room-closed", true);
        return;
      case "replaced":
        // Another connection owns this Player now: keep the token.
        notices.push(n);
        endLink("replaced", false);
        return;
      case "screen-away":
        notices.push(n);
        setStatus("screen-away");
        return;
      case "screen-back":
        notices.push(n);
        setStatus("connected");
        return;
      default:
        return;
    }
  }

  // Kept so that `dispose()` can stop listening for wake events (10.25).
  const cancelWake = deps.onWake(handleWake);

  return {
    join(room, name) {
      if (disposed) return;
      clearReconnect();
      attempt = "join";
      if (!sendLobby({ type: "join", room, name })) {
        failJoin(); // `openSocket` threw (10.34)
        return;
      }
      armTryTimer();
      setStatus("joining");
    },
    rejoin(room) {
      if (disposed) return false;
      const tok = deps.tokens.get(room);
      if (tok === null) return false;
      clearReconnect();
      attempt = "rejoin";
      rejoinRoom = room;
      if (!sendLobby({ type: "rejoin", room, tok })) {
        failJoin(); // `openSocket` threw: "rejoin-failed", token kept (10.34)
        return true;
      }
      armTryTimer();
      setStatus("joining");
      return true;
    },
    leave() {
      if (disposed) return;
      if (player === null || status === "ended") return;
      if (isLinked()) writeToCurrent({ type: "leave" });
      endLink("left", true);
    },
    setInput(v) {
      if (disposed) return;
      sendLoop.set(v);
    },
    sendEvent(p) {
      // Only while connected. No seq is used and nothing is kept for later.
      if (disposed) return "not sent";
      if (status !== "connected") return "not sent";
      const cur = current;
      if (cur === null || !cur.opened) return "not sent";
      eventSeq += 1;
      cur.sock.send(encode({ type: "event", seq: eventSeq, t: deps.now(), p }));
      return "sent";
    },
    on(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    dispose() {
      // Silent and final (10.24–10.28): no `leave`, token kept, no events.
      if (disposed) return;
      disposed = true;
      cancelWake();
      clearReconnect(); // reconnect wait, give-up and try timer
      clearPing();
      clearSilence();
      sendLoop.stop();
      if (current !== null) {
        const old = current;
        current = null;
        discard(old);
      }
    },
    get status() {
      return status;
    },
    get player() {
      return player;
    },
    get rejects() {
      return rejects;
    },
    get notices() {
      return notices;
    },
  };
}
