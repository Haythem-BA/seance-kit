// Phone-side connection, shared by the Phone_Client and Phantoms.
// The socket factory, clock, timers and scheduler are passed in, so the same
// code runs in a browser, in Node, and in tests with fakes.
//
// Core (task 6.1): join/rejoin, tokens, Send_Loop and DelayTracker wiring,
// echo, private and broadcast. Task 6.2 adds `sendEvent`. Task 6.4 adds notices
// and endings. Reconnect and the wake ping come in tasks 6.5 and 6.6.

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

export type TokenStore = {
  get(room: string): string | null;
  set(room: string, tok: string): void;
  delete(room: string): void;
};

export type PhoneLinkDeps = {
  url: string; // ".../ws"
  openSocket: (url: string) => SocketLike;
  now: () => Ms;
  setTimer: (ms: Ms, fn: () => void) => Cancel; // used by reconnect and ping (later tasks)
  scheduler: Scheduler; // for the Send_Loop
  onWake: (fn: () => void) => Cancel; // used by reconnect and ping (later tasks)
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
  | "gave-up";

export type LinkEvent =
  | { e: "status"; status: LinkStatus }
  | { e: "joined"; room: string; id: PlayerId; name: string; slot: number }
  | { e: "reject"; r: string }
  | { e: "ended"; why: EndReason }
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
  readonly status: LinkStatus;
  readonly player: LinkPlayer | null;
  readonly rejects: readonly string[];
  readonly notices: readonly string[];
};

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

  const sendLoop = createSendLoop({
    scheduler: deps.scheduler,
    now: deps.now,
    canSend: () => status === "connected" || status === "screen-away",
    write: (msg) => writeToCurrent(msg),
    takeSamples: () => delay.take(),
    onSent: (seq, t) => delay.sent(seq, t),
  });

  function emit(ev: LinkEvent): void {
    for (const fn of [...listeners]) fn(ev);
  }

  function setStatus(next: LinkStatus): void {
    if (status === next) return;
    status = next;
    emit({ e: "status", status });
  }

  function writeToCurrent(msg: Msg): void {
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

  function openNew(): CurrentSocket {
    if (current !== null) {
      const old = current;
      current = null;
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
      handleText(e.data);
    };
    sock.onclose = () => {
      if (current?.id !== id) return;
      current = null;
      // Unexpected close while waiting for a reply: allow a new try.
      // Closes of a linked socket are handled by reconnect (task 6.5).
      if (status === "joining") setStatus("idle");
    };
    sock.onerror = () => {
      if (current?.id !== id) return;
      // A close event follows an error; nothing to do here.
    };
    return cur;
  }

  // Send `msg` once the current socket is open. Reuse the socket of an earlier
  // attempt (idle after a `reject`, or still waiting for a reply); open a
  // fresh one when the link is already connected.
  function sendLobby(msg: Msg): void {
    const reuse = current !== null && (status === "idle" || status === "joining");
    const cur = reuse && current !== null ? current : openNew();
    const text = encode(msg);
    if (cur.opened) cur.sock.send(text);
    else cur.outbox = text;
  }

  function handleText(text: string): void {
    const res = checkMessage(text);
    if (!res.ok) return;
    const msg = res.msg;
    switch (msg.type) {
      case "joined": {
        if (status !== "joining") return;
        deps.tokens.set(msg.room, msg.tok);
        delay.resetPending();
        if (attempt === "join") {
          sendLoop.reset();
          eventSeq = 0;
        }
        player = { room: msg.room, id: msg.id, name: msg.name, slot: msg.slot };
        sendLoop.start();
        setStatus("connected");
        emit({ e: "joined", room: msg.room, id: msg.id, name: msg.name, slot: msg.slot });
        return;
      }
      case "reject": {
        if (status !== "joining") return;
        rejects.push(msg.r);
        // The socket stays open for the next try.
        setStatus("idle");
        emit({ e: "reject", r: msg.r });
        return;
      }
      case "echo": {
        if (player === null) return;
        delay.echo(msg.seq, deps.now());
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
      default:
        // Pong and every other type: later tasks, or unexpected.
        return;
    }
  }

  function isLinked(): boolean {
    return player !== null && (status === "connected" || status === "screen-away");
  }

  // Stop for good: no reconnect. `current` is set to null before the socket is
  // closed, so the close event of that socket is ignored.
  function endLink(why: EndReason, deleteToken: boolean): void {
    if (deleteToken && player !== null) deps.tokens.delete(player.room);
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

  return {
    join(room, name) {
      attempt = "join";
      sendLobby({ type: "join", room, name });
      setStatus("joining");
    },
    rejoin(room) {
      const tok = deps.tokens.get(room);
      if (tok === null) return false;
      attempt = "rejoin";
      sendLobby({ type: "rejoin", room, tok });
      setStatus("joining");
      return true;
    },
    leave() {
      if (player === null || status === "ended") return;
      writeToCurrent({ type: "leave" });
      endLink("left", true);
    },
    setInput(v) {
      sendLoop.set(v);
    },
    sendEvent(p) {
      // Only while connected. No seq is used and nothing is kept for later.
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
