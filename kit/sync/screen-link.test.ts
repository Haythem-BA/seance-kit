// Example tests for the screen link (tasks 7.1 to 7.7).
// Requirements 4.3, 9.4, 9.5, 11.4, 11.7, 11.11, 11.17 to 11.52, 13.1.

import { describe, expect, it } from "vitest";
import { encode } from "./messages.ts";
import type { Msg } from "./messages.ts";
import {
  GIVE_UP_MS,
  PING_TIMEOUT_MS,
  SILENCE_MS,
  TRY_TIMEOUT_MS,
  WAKE_DEBOUNCE_MS,
} from "./phone-link.ts";
import type { SocketLike } from "./phone-link.ts";
import { createScreenLink } from "./screen-link.ts";
import type { PlayerEntry, ScreenStatus, ScreenStore } from "./screen-link.ts";

type FakeSocket = SocketLike & { sent: string[]; closed: boolean };
// `at` is the clock value when the timer was armed, so `advance` can fire it
// when it is due.
type FakeTimer = { ms: number; at: number; fn: () => void; cancelled: boolean; fired: boolean };
type Stored = { tok: string; room: string };

const STORED: Stored = { tok: "T", room: "ABCD" };
const ROOM: Msg = { type: "room", room: "ABCD", tok: "T" };

function setup(stored: Stored | null = null) {
  const sockets: FakeSocket[] = [];
  const timers: FakeTimer[] = [];
  let clock = 0;
  let openThrows = 0; // how many of the next `openSocket` calls throw
  let openCalls = 0;
  let value = stored;
  const wakeFns = new Set<() => void>();
  const store: ScreenStore = {
    get: () => value,
    set: (v) => {
      value = v;
    },
    clear: () => {
      value = null;
    },
  };
  const link = createScreenLink({
    url: "ws://test/ws",
    openSocket: () => {
      openCalls += 1;
      if (openThrows > 0) {
        openThrows -= 1;
        throw new Error("openSocket failed");
      }
      const s: FakeSocket = {
        sent: [],
        closed: false,
        send(text) {
          s.sent.push(text);
        },
        close() {
          s.closed = true;
        },
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
      };
      sockets.push(s);
      return s;
    },
    now: () => clock,
    setTimer: (ms, fn) => {
      const timer: FakeTimer = { ms, at: clock, fn, cancelled: false, fired: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
    onWake: (fn) => {
      wakeFns.add(fn);
      return () => {
        wakeFns.delete(fn);
      };
    },
    store,
  });
  const statuses: ScreenStatus[] = [];
  link.onStatus((s) => statuses.push(s));
  const active = () => timers.filter((x) => !x.cancelled && !x.fired);
  return {
    link,
    sockets,
    store,
    statuses,
    setClock: (t: number) => void (clock = t),
    clock: () => clock,
    wake: () => void [...wakeFns].forEach((f) => f()),
    wakeListeners: () => wakeFns.size,
    wakeFnList: () => [...wakeFns],
    failNextOpen: (n = 1) => void (openThrows = n),
    openCalls: () => openCalls,
    // Move the clock forward to `to`, firing every timer that comes due on the
    // way, earliest first, with the clock set to its due time.
    advance: (to: number) => {
      for (;;) {
        const due = active()
          .filter((x) => x.at + x.ms <= to)
          .sort((a, b) => a.at + a.ms - (b.at + b.ms))[0];
        if (due === undefined) break;
        clock = Math.max(clock, due.at + due.ms);
        due.fired = true;
        due.fn();
      }
      clock = to;
    },
    activeTimers: active,
    activeMs: () => active().map((x) => x.ms),
    open: (s: FakeSocket) => s.onopen?.(),
    receive: (s: FakeSocket, msg: Msg | string) =>
      s.onmessage?.({ data: typeof msg === "string" ? msg : encode(msg) }),
  };
}

type T = ReturnType<typeof setup>;

function sentMsgs(s: FakeSocket): Record<string, unknown>[] {
  return s.sent.map((x) => JSON.parse(x) as Record<string, unknown>);
}

function typesOf(s: FakeSocket): unknown[] {
  return sentMsgs(s).map((m) => m["type"]);
}

function pingsOf(s: FakeSocket): Record<string, unknown>[] {
  return sentMsgs(s).filter((m) => m["type"] === "ping");
}

// A link that has started, opened its socket and received the `room` reply.
function ready(stored: Stored | null = null): T {
  const t = setup(stored);
  t.link.start("auto");
  t.open(t.sockets[0]!);
  t.receive(t.sockets[0]!, ROOM);
  expect(t.link.status).toBe("ready");
  return t;
}

// The handlers of a socket as they are now, to call them late.
function handlersOf(s: FakeSocket) {
  return { onopen: s.onopen, onmessage: s.onmessage, onclose: s.onclose, onerror: s.onerror };
}

describe("screen link start and lobby requests", () => {
  // Requirements 11.4, 11.17, 11.18.
  it("sends screen-rejoin, close-room or screen-create, and only after the socket opens", () => {
    for (const [stored, mode, type] of [
      [STORED, "auto", "screen-rejoin"],
      [STORED, "new", "close-room"],
      [null, "auto", "screen-create"],
      [null, "new", "screen-create"],
    ] as const) {
      const t = setup(stored);
      t.link.start(mode);
      expect(t.link.status).toBe("connecting");
      expect(t.sockets).toHaveLength(1);
      expect(t.sockets[0]!.sent).toEqual([]);
      t.open(t.sockets[0]!);
      const msgs = sentMsgs(t.sockets[0]!);
      expect(msgs).toHaveLength(1);
      expect(msgs[0]!["type"]).toBe(type);
      if (stored !== null) expect(msgs[0]!["tok"]).toBe("T");
    }
  });

  it("goes ready on room, stores the token and room, and keeps the base", () => {
    const t = setup();
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "room", room: "WXYZ", tok: "T2", base: "https://x" });
    expect(t.link.status).toBe("ready");
    expect(t.store.get()).toEqual({ tok: "T2", room: "WXYZ" });
    expect(t.link.room).toEqual({ code: "WXYZ", base: "https://x", lost: false });
    expect(t.statuses).toEqual(["ready"]); // the link starts as "connecting"
  });

  // Requirements 11.17, 11.18.
  it("newRoom on the open socket sends close-room with the token, or screen-create without one", () => {
    const withTok = ready(STORED);
    withTok.link.newRoom();
    expect(withTok.sockets).toHaveLength(1);
    expect(withTok.link.status).toBe("connecting");
    expect(sentMsgs(withTok.sockets[0]!).at(-1)).toEqual({ type: "close-room", tok: "T" });

    const noTok = ready(null);
    noTok.store.clear();
    noTok.link.newRoom();
    expect(noTok.sockets).toHaveLength(1);
    expect(sentMsgs(noTok.sockets[0]!).at(-1)).toEqual({ type: "screen-create" });
  });

  it("newRoom without an open socket starts a new link", () => {
    const t = setup(STORED);
    t.link.newRoom();
    expect(t.sockets).toHaveLength(1);
    t.open(t.sockets[0]!);
    expect(typesOf(t.sockets[0]!)).toEqual(["close-room"]);
  });

  it("drops sends while not ready", () => {
    const t = setup();
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.link.lock();
    t.link.broadcast("x");
    t.link.sendPrivate(1, "x");
    t.link.kick(1);
    expect(typesOf(t.sockets[0]!)).toEqual(["screen-create"]);
    t.receive(t.sockets[0]!, ROOM);
    t.link.lock();
    t.link.broadcast("x");
    expect(typesOf(t.sockets[0]!)).toEqual(["screen-create", "lock", "broadcast"]);
  });
});

// Requirement 13.1.
describe("screen link input echo", () => {
  it("writes the echo before any onInput listener runs", () => {
    const t = ready();
    const s = t.sockets[0]!;
    const seen: string[] = [];
    t.link.onInput((from, v, tm) => seen.push(`first ${from} ${v.join(",")} ${tm} sent=${s.sent.length}`));
    t.link.onInput(() => seen.push(`second sent=${s.sent.length}`));
    t.receive(s, { type: "input", seq: 5, t: 77, v: [1, 2], from: 3 });
    expect(sentMsgs(s).at(-1)).toEqual({ type: "echo", to: 3, seq: 5 });
    // The lobby request and the echo were already written inside the listener.
    expect(seen).toEqual(["first 3 1,2 77 sent=2", "second sent=2"]);
  });

  it("echoes every input to its sender, with no listener registered", () => {
    const t = ready();
    const s = t.sockets[0]!;
    t.receive(s, { type: "input", seq: 1, t: 1, v: [0], from: 3 });
    t.receive(s, { type: "input", seq: 1, t: 1, v: [0], from: 4 });
    t.receive(s, { type: "input", seq: 2, t: 2, v: [0], from: 3 });
    expect(sentMsgs(s).filter((m) => m["type"] === "echo")).toEqual([
      { type: "echo", to: 3, seq: 1 },
      { type: "echo", to: 4, seq: 1 },
      { type: "echo", to: 3, seq: 2 },
    ]);
  });

  it("neither echoes nor delivers an input before ready", () => {
    const t = setup();
    t.link.start("auto");
    t.open(t.sockets[0]!);
    const got: number[] = [];
    t.link.onInput((from) => got.push(from));
    t.receive(t.sockets[0]!, { type: "input", seq: 1, t: 1, v: [0], from: 3 });
    expect(typesOf(t.sockets[0]!)).toEqual(["screen-create"]);
    expect(got).toEqual([]);
  });
});

describe("screen link old sockets", () => {
  // Requirement 11.21.
  it("a socket replaced by start() can no longer change anything", () => {
    const t = ready(STORED);
    const old = t.sockets[0]!;
    t.receive(old, {
      type: "players",
      list: [{ id: 1, name: "Ann", slot: 1, st: "connected" }],
    });
    expect(t.link.players).toHaveLength(1);
    const h = handlersOf(old);

    t.link.start("auto");
    expect(old.closed).toBe(true);
    expect(t.sockets).toHaveLength(2);
    expect(t.link.status).toBe("connecting");
    const timersBefore = t.activeMs();

    h.onopen?.();
    h.onmessage?.({ data: encode({ type: "notice", n: "replaced" }) });
    h.onmessage?.({ data: encode({ type: "notice", n: "room-closed" }) });
    h.onmessage?.({ data: encode({ type: "room", room: "ZZZZ", tok: "X" }) });
    h.onmessage?.({ data: encode({ type: "players", list: [] }) });
    h.onmessage?.({ data: encode({ type: "reject", r: "server-full" }) });
    h.onmessage?.({ data: "not json" });
    h.onerror?.();
    h.onclose?.();

    expect(t.link.status).toBe("connecting");
    expect(t.store.get()).toEqual(STORED);
    expect(t.link.room).toEqual({ code: "ABCD", base: null, lost: false });
    expect(t.link.players).toHaveLength(1);
    expect(t.sockets).toHaveLength(2);
    expect(t.sockets[1]!.closed).toBe(false);
    expect(t.activeMs()).toEqual(timersBefore);
    expect(t.statuses).toEqual(["ready", "connecting"]);
  });

  it("a socket that closed and was replaced by a reconnect can no longer change anything", () => {
    const t = ready(STORED);
    const old = t.sockets[0]!;
    const h = handlersOf(old);
    old.onclose?.();
    expect(t.link.status).toBe("reconnecting");
    t.advance(250);
    const cur = t.sockets[1]!;
    t.open(cur);
    t.receive(cur, ROOM);
    expect(t.link.status).toBe("ready");
    const statusesBefore = [...t.statuses];

    h.onmessage?.({ data: encode({ type: "notice", n: "replaced" }) });
    h.onmessage?.({ data: encode({ type: "notice", n: "room-closed" }) });
    h.onmessage?.({ data: encode({ type: "reject", r: "server-full" }) });
    h.onerror?.();
    h.onclose?.();

    expect(t.link.status).toBe("ready");
    expect(t.statuses).toEqual(statusesBefore);
    expect(t.store.get()).toEqual(STORED);
    expect(cur.closed).toBe(false);
    expect(t.sockets).toHaveLength(2);
    expect(t.activeMs()).toEqual([SILENCE_MS]); // only the silence timer
  });

  it("a socket closed after a replaced or room-closed notice cannot restart the link", () => {
    for (const n of ["replaced", "room-closed"] as const) {
      const t = ready(STORED);
      const s = t.sockets[0]!;
      const h = handlersOf(s);
      t.receive(s, { type: "notice", n });
      expect(t.link.status).toBe(n);
      h.onclose?.();
      h.onerror?.();
      h.onmessage?.({ data: encode(ROOM) });
      t.advance(10 * 60_000);
      expect(t.link.status).toBe(n);
      expect(t.sockets).toHaveLength(1);
    }
  });
});

describe("screen link endings", () => {
  // Requirement 11.11.
  it("replaced stops the link: socket closed, token kept, no timers, no rejoin", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.receive(s, { type: "notice", n: "replaced" });
    expect(t.link.status).toBe("replaced");
    expect(s.closed).toBe(true);
    expect(t.store.get()).toEqual(STORED);
    expect(t.activeTimers()).toEqual([]);
    t.advance(10 * 60_000);
    expect(t.sockets).toHaveLength(1);
    expect(t.openCalls()).toBe(1);
  });

  it("room-closed stops the link and clears the stored token", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.receive(s, { type: "notice", n: "room-closed" });
    expect(t.link.status).toBe("room-closed");
    expect(s.closed).toBe(true);
    expect(t.store.get()).toBeNull();
    expect(t.activeTimers()).toEqual([]);
    t.advance(10 * 60_000);
    expect(t.openCalls()).toBe(1);
  });

  it("server-full stops the link with no timers and no later try", () => {
    const t = setup();
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "reject", r: "server-full" });
    expect(t.link.status).toBe("server-full");
    expect(t.sockets[0]!.closed).toBe(true);
    expect(t.store.get()).toBeNull();
    expect(t.activeTimers()).toEqual([]);
    t.advance(10 * 60_000);
    expect(t.openCalls()).toBe(1);
  });
});

// Requirements 11.19, 11.20.
describe("screen link reconnect backoff", () => {
  const WAITS = [250, 500, 1000, 2000, 2000, 2000];

  it("waits 250, 500, 1000, 2000 ms, then 2000 ms again, until the 120 s give-up", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");

    let expected = 0;
    for (;;) {
      const wait = WAITS[Math.min(expected, WAITS.length - 1)]!;
      if (t.clock() + wait >= GIVE_UP_MS) break;
      // The give-up clock and exactly one wait timer.
      expect(t.activeMs()).toEqual([GIVE_UP_MS, wait]);
      const socketsBefore = t.sockets.length;
      t.advance(t.clock() + wait - 1);
      expect(t.sockets).toHaveLength(socketsBefore); // not early
      t.advance(t.clock() + 1);
      expect(t.sockets).toHaveLength(socketsBefore + 1);

      const s = t.sockets.at(-1)!;
      t.open(s);
      expect(sentMsgs(s)).toEqual([{ type: "screen-rejoin", tok: "T" }]);
      // Fail the try, alternating between a close and an error.
      if (expected % 2 === 0) s.onclose?.();
      else s.onerror?.();
      expect(t.link.status).toBe("reconnecting");
      expected += 1;
    }

    // At 120 s: one give-up close-room on a new socket.
    const before = t.sockets.length;
    t.advance(GIVE_UP_MS);
    expect(t.sockets).toHaveLength(before + 1);
    expect(t.link.status).toBe("reconnecting");
    const g = t.sockets.at(-1)!;
    t.open(g);
    expect(sentMsgs(g)).toEqual([{ type: "close-room", tok: "T" }]);
    g.onclose?.();
    expect(t.link.status).toBe("room-lost");
    expect(t.link.lostReason).toBe("gave-up");
    expect(t.activeTimers()).toEqual([]);
    t.advance(10 * 60_000);
    expect(t.sockets).toHaveLength(before + 1);
  });

  it("a room reply resets the waits: the next drop starts at 250 ms", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    t.advance(250);
    t.sockets[1]!.onclose?.();
    t.advance(750);
    const s = t.sockets[2]!;
    t.open(s);
    t.receive(s, ROOM);
    expect(t.link.status).toBe("ready");
    expect(t.activeMs()).toEqual([SILENCE_MS]);
    s.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
  });

  it("sends screen-create on a try when no token is stored", () => {
    const t = setup();
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");
    t.advance(250);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "screen-create" }]);
  });

  // Requirement 11.26: a "new" start keeps sending close-room.
  it("a close before the first reply of a start also reconnects, with the same request", () => {
    const t = setup(STORED);
    t.link.start("new");
    t.open(t.sockets[0]!);
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");
    t.advance(250);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "close-room", tok: "T" }]);
  });

  // Requirement 11.25.
  it("a try with no reply is closed at 5 s and counted as failed", () => {
    const t = setup(STORED);
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.advance(TRY_TIMEOUT_MS - 1);
    expect(t.sockets[0]!.closed).toBe(false);
    t.advance(TRY_TIMEOUT_MS);
    expect(t.sockets[0]!.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
  });

  // Requirement 11.51.
  it("a reject other than server-full closes the try and waits for the next one", () => {
    const t = setup(STORED);
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "reject", r: "bad-token" });
    expect(t.sockets[0]!.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
  });

  // Requirements 11.31, 11.35.
  it("with no token at 120 s: room-lost unreachable with no socket, and start(auto) starts again", () => {
    const t = setup();
    t.failNextOpen(1000);
    t.link.start("auto");
    t.advance(GIVE_UP_MS);
    expect(t.link.status).toBe("room-lost");
    expect(t.link.lostReason).toBe("unreachable");
    expect(t.activeTimers()).toEqual([]);
    const calls = t.openCalls();
    t.advance(10 * 60_000);
    expect(t.openCalls()).toBe(calls);

    t.failNextOpen(0);
    t.link.start("auto");
    expect(t.link.status).toBe("connecting");
    expect(t.link.lostReason).toBeNull();
    t.open(t.sockets[0]!);
    expect(sentMsgs(t.sockets[0]!)).toEqual([{ type: "screen-create" }]);
  });
});

// Feature: lobby-sync, Property 35 (example test)
// Requirements 11.22, 11.23, 11.24.
describe("Property 35: The screen link replaces a silent dead socket", () => {
  it("nothing arrives: one ping at 3 s, close and reconnecting at 4 s, then screen-rejoin after the backoff", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;

    t.advance(SILENCE_MS - 1);
    expect(pingsOf(s)).toEqual([]);
    t.advance(SILENCE_MS);
    expect(pingsOf(s)).toEqual([{ type: "ping", n: 1 }]);
    expect(t.link.status).toBe("ready");

    t.advance(SILENCE_MS + PING_TIMEOUT_MS - 1);
    expect(t.link.status).toBe("ready");
    expect(s.closed).toBe(false);
    t.advance(SILENCE_MS + PING_TIMEOUT_MS);
    expect(s.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
    expect(pingsOf(s)).toHaveLength(1); // one ping only

    // Only the give-up clock and the backoff wait are left: no silence
    // timer, no ping timer.
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
    t.advance(4000 + 250);
    expect(t.sockets).toHaveLength(2);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "screen-rejoin", tok: "T" }]);
  });

  it("a late close event of the replaced dead socket does not start a second reconnect", () => {
    const t = ready(STORED);
    const h = handlersOf(t.sockets[0]!);
    t.advance(4000);
    expect(t.link.status).toBe("reconnecting");
    h.onclose?.();
    h.onerror?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
    expect(t.sockets).toHaveLength(1);
  });

  it("a pong with the same n keeps the link ready", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.advance(SILENCE_MS);
    t.advance(3500);
    t.receive(s, { type: "pong", n: 1 });
    t.advance(4500); // past the 4 s deadline of the first ping
    expect(t.link.status).toBe("ready");
    expect(s.closed).toBe(false);
    expect(t.sockets).toHaveLength(1);
  });

  it("pings again 3 s after the last text, not 3 s after the last ping", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.advance(SILENCE_MS);
    t.advance(3500);
    t.receive(s, { type: "pong", n: 1 });
    t.advance(6499);
    expect(pingsOf(s)).toHaveLength(1);
    t.advance(6500);
    expect(pingsOf(s)).toEqual([
      { type: "ping", n: 1 },
      { type: "ping", n: 2 },
    ]);
  });

  it("a pong with another n does not count", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.advance(SILENCE_MS);
    t.advance(3500);
    t.receive(s, { type: "pong", n: 99 });
    t.advance(4000);
    expect(s.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
  });

  it("any other message while a ping is pending does not clear it", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.advance(SILENCE_MS);
    t.advance(3300);
    t.receive(s, { type: "players", list: [] });
    t.receive(s, { type: "input", seq: 1, t: 1, v: [0], from: 2 });
    t.receive(s, "not json");
    t.advance(3999);
    expect(t.link.status).toBe("ready");
    t.advance(4000);
    expect(s.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
    expect(pingsOf(s)).toHaveLength(1); // no second ping while one was pending
  });

  it("any text, valid or not, resets the silence time", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.advance(2000);
    t.receive(s, "not json");
    t.advance(4999);
    expect(pingsOf(s)).toEqual([]);
    t.advance(5000);
    expect(pingsOf(s)).toEqual([{ type: "ping", n: 1 }]);
  });

  it("a healthy ready link with no input stays ready over 60 s when it answers each ping", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    let answered = 0;
    for (let at = 100; at <= 60_000; at += 100) {
      t.advance(at);
      const pings = pingsOf(s);
      while (answered < pings.length) {
        t.receive(s, { type: "pong", n: pings[answered]!["n"] as number });
        answered += 1;
      }
    }
    expect(answered).toBeGreaterThanOrEqual(15);
    expect(t.link.status).toBe("ready");
    expect(s.closed).toBe(false);
    expect(t.sockets).toHaveLength(1);
    expect(t.statuses).toEqual(["ready"]);
  });

  it("has no silence timer before ready, while reconnecting, or after an ending", () => {
    const t = setup(STORED);
    t.link.start("auto");
    expect(t.activeMs()).toEqual([GIVE_UP_MS, TRY_TIMEOUT_MS]); // connecting
    t.open(t.sockets[0]!);
    t.advance(TRY_TIMEOUT_MS - 1);
    expect(pingsOf(t.sockets[0]!)).toEqual([]);

    t.receive(t.sockets[0]!, ROOM);
    expect(t.activeMs()).toEqual([SILENCE_MS]);
    t.sockets[0]!.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]); // reconnecting: no silence timer

    for (const n of ["replaced", "room-closed"] as const) {
      const r = ready(STORED);
      r.receive(r.sockets[0]!, { type: "notice", n });
      expect(r.activeTimers()).toEqual([]);
    }
    const full = setup();
    full.link.start("auto");
    full.open(full.sockets[0]!);
    full.receive(full.sockets[0]!, { type: "reject", r: "server-full" });
    expect(full.activeTimers()).toEqual([]);
  });

  describe("when openSocket throws", () => {
    it("start with a stored token: next try after the 250 ms wait sends screen-rejoin", () => {
      const t = setup(STORED);
      t.failNextOpen();
      t.link.start("auto");
      expect(t.link.status).toBe("reconnecting");
      expect(t.sockets).toHaveLength(0);
      expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
      t.advance(249);
      expect(t.sockets).toHaveLength(0);
      t.advance(250);
      expect(t.sockets).toHaveLength(1);
      t.open(t.sockets[0]!);
      expect(sentMsgs(t.sockets[0]!)).toEqual([{ type: "screen-rejoin", tok: "T" }]);
    });

    it("start without a token: next try sends screen-create", () => {
      const t = setup();
      t.failNextOpen();
      t.link.start("new");
      expect(t.link.status).toBe("reconnecting");
      t.advance(250);
      t.open(t.sockets[0]!);
      expect(sentMsgs(t.sockets[0]!)).toEqual([{ type: "screen-create" }]);
    });

    // Requirement 11.26.
    it("close-room start: next try sends close-room again, never screen-rejoin", () => {
      const t = setup(STORED);
      t.failNextOpen();
      t.link.start("new");
      expect(t.link.status).toBe("reconnecting");
      t.advance(250);
      t.open(t.sockets[0]!);
      expect(sentMsgs(t.sockets[0]!)).toEqual([{ type: "close-room", tok: "T" }]);
    });

    it("newRoom on a link with no open socket: same as a close", () => {
      const t = setup(STORED);
      t.failNextOpen();
      t.link.newRoom();
      expect(t.link.status).toBe("reconnecting");
      expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
    });

    it("a reconnect try that throws: the next try comes after the next backoff wait", () => {
      const t = ready(STORED);
      t.sockets[0]!.onclose?.();
      t.failNextOpen();
      t.advance(250); // try 1 throws
      expect(t.sockets).toHaveLength(1);
      expect(t.link.status).toBe("reconnecting");
      expect(t.activeMs()).toEqual([GIVE_UP_MS, 500]);
      t.advance(250 + 499);
      expect(t.sockets).toHaveLength(1);
      t.advance(250 + 500);
      expect(t.sockets).toHaveLength(2);
      t.open(t.sockets[1]!);
      expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "screen-rejoin", tok: "T" }]);
    });

    // Requirements 11.28, 11.30.
    it("keeps trying until 120 s, then a give-up that throws ends as room-lost", () => {
      const t = ready(STORED);
      t.sockets[0]!.onclose?.();
      t.failNextOpen(1000);
      const waits = [250, 500, 1000, 2000, 2000, 2000];
      let i = 0;
      for (;;) {
        const wait = waits[Math.min(i, waits.length - 1)]!;
        if (t.clock() + wait >= GIVE_UP_MS) break;
        expect(t.activeMs()).toEqual([GIVE_UP_MS, wait]);
        t.advance(t.clock() + wait);
        expect(t.link.status).toBe("reconnecting");
        i += 1;
      }
      const calls = t.openCalls();
      t.advance(GIVE_UP_MS);
      expect(t.openCalls()).toBe(calls + 1); // the give-up request, which threw
      expect(t.sockets).toHaveLength(1);
      expect(t.link.status).toBe("room-lost");
      expect(t.link.lostReason).toBe("gave-up");
      expect(t.activeTimers()).toEqual([]);
    });

    it("leaves no silence timer or ping behind after a throw", () => {
      const t = ready(STORED);
      t.advance(SILENCE_MS); // ping pending
      t.failNextOpen();
      t.sockets[0]!.onclose?.();
      t.advance(SILENCE_MS + 250); // try throws
      expect(t.activeMs()).toEqual([GIVE_UP_MS, 500]);
    });
  });
});

// ---------------------------------------------------------------------------
// Tasks 7.4 to 7.6: tries, give-up, wake, dispose, player list, game API.
// ---------------------------------------------------------------------------

// Waits after the 1st, 2nd, ... failed try (11.20).
const WAIT_MS = [250, 500, 1000, 2000, 2000, 2000];
const waitAfter = (failed: number): number => WAIT_MS[Math.min(failed, WAIT_MS.length - 1)]!;

type Request = Record<string, unknown>;
const REJOIN: Request = { type: "screen-rejoin", tok: "T" };
const CLOSE_ROOM: Request = { type: "close-room", tok: "T" };
const CREATE: Request = { type: "screen-create" };

// [name, stored token, start mode, the request every try sends]
const MODES: readonly (readonly [string, Stored | null, "auto" | "new", Request])[] = [
  ["auto with a token", STORED, "auto", REJOIN],
  ["new with a token", STORED, "new", CLOSE_ROOM],
  ["auto without a token", null, "auto", CREATE],
  ["new without a token", null, "new", CREATE],
];

function plist(...entries: [number, string, string?][]): Msg {
  return {
    type: "players",
    list: entries.map(([id, name, st]) => ({ id, name, slot: id, st: st ?? "connected" })),
  };
}

function inputFrom(from: number, d: number[] = []): Msg {
  return { type: "input", seq: 1, t: 1, v: [0], d, from };
}

// A link that lost its Room socket at once and failed its tries by closing
// them, until the 120 s give-up. Returns with the give-up `close-room` socket
// open (or, with `throws`, with the give-up request having thrown).
function reachGiveUp(throws = false): T {
  const t = ready(STORED);
  t.sockets[0]!.onclose?.();
  for (let i = 0; ; i++) {
    if (t.clock() + waitAfter(i) >= GIVE_UP_MS) break;
    t.advance(t.clock() + waitAfter(i));
    t.sockets.at(-1)!.onclose?.();
  }
  if (throws) {
    t.failNextOpen(1);
    t.advance(GIVE_UP_MS);
    return t;
  }
  t.advance(GIVE_UP_MS);
  const g = t.sockets.at(-1)!;
  t.open(g);
  expect(sentMsgs(g)).toEqual([CLOSE_ROOM]);
  return t;
}

// The same, but stops with a reconnect try in flight when the 120 s come.
// Returns with the socket of that try open.
function reachTryInFlightAtGiveUp(): T {
  const t = ready(STORED);
  t.sockets[0]!.onclose?.();
  for (let i = 0; ; i++) {
    t.advance(t.clock() + waitAfter(i)); // the try starts
    if (t.clock() + TRY_TIMEOUT_MS > GIVE_UP_MS) break;
    t.sockets.at(-1)!.onclose?.();
  }
  t.open(t.sockets.at(-1)!);
  return t;
}

function giveUpClock(t: T): { ms: number; at: number } | undefined {
  return t.activeTimers().find((x) => x.ms === GIVE_UP_MS);
}

// Property 36: every try ends within the Try_Time_Limit.
// Feature: lobby-sync, Property 36 (example test)
describe("Property 36: Every screen try ends within the Try_Time_Limit", () => {
  // Hangs six tries in a row at the 5 s limit; each next try follows after
  // 250, 500, 1000, 2000, 2000, 2000 ms with the mode's request.
  function hungRounds(t: T, request: Request, opens: boolean): void {
    for (let i = 0; i < WAIT_MS.length; i++) {
      const s = t.sockets.at(-1)!;
      const begin = t.clock();
      if (opens) {
        t.open(s);
        // The newRoom() socket also carries the earlier screen-rejoin.
        expect(sentMsgs(s).at(-1)).toEqual(request);
      } else {
        expect(s.sent).toEqual([]);
      }
      t.advance(begin + TRY_TIMEOUT_MS - 1);
      expect(s.closed).toBe(false);
      t.advance(begin + TRY_TIMEOUT_MS);
      expect(s.closed).toBe(true);
      expect(t.link.status).toBe("reconnecting");
      expect(t.activeMs()).toEqual([GIVE_UP_MS, WAIT_MS[i]]);
      const n = t.sockets.length;
      t.advance(t.clock() + WAIT_MS[i]! - 1);
      expect(t.sockets).toHaveLength(n);
      t.advance(t.clock() + 1);
      expect(t.sockets).toHaveLength(n + 1);
    }
    const last = t.sockets.at(-1)!;
    t.open(last);
    expect(sentMsgs(last)).toEqual([request]);
    expect(t.link.status).toBe("reconnecting");
  }

  for (const [name, stored, mode, request] of MODES) {
    it(`start(${name}): a socket that never opens is closed at 5 s, every time`, () => {
      const t = setup(stored);
      t.link.start(mode);
      expect(t.link.status).toBe("connecting");
      hungRounds(t, request, false);
    });

    it(`start(${name}): a socket that opens and gets no reply is closed at 5 s, every time`, () => {
      const t = setup(stored);
      t.link.start(mode);
      hungRounds(t, request, true);
    });
  }

  it("newRoom() on an open socket: the close-room that gets no reply is closed at 5 s, every time", () => {
    const t = ready(STORED);
    const first = t.sockets[0]!;
    t.setClock(10_000);
    t.link.newRoom();
    expect(t.sockets).toHaveLength(1);
    expect(t.link.status).toBe("connecting");
    expect(sentMsgs(first)).toEqual([REJOIN, CLOSE_ROOM]); // the first start, then newRoom()
    expect(t.activeMs()).toEqual([GIVE_UP_MS, TRY_TIMEOUT_MS]);
    hungRounds(t, CLOSE_ROOM, true);
  });

  it("a close or error before the reply fails the try at once and cancels its 5 s timer", () => {
    for (const how of ["close", "error"] as const) {
      const t = setup(STORED);
      t.link.start("auto");
      t.open(t.sockets[0]!);
      if (how === "close") t.sockets[0]!.onclose?.();
      else t.sockets[0]!.onerror?.();
      expect(t.link.status).toBe("reconnecting");
      expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
    }
  });

  it("the failed-try count restarts at start() and newRoom(), and start() restarts the 120 s clock", () => {
    const t = setup(STORED);
    t.link.start("auto");
    for (let i = 0; i < 3; i++) {
      t.sockets.at(-1)!.onclose?.();
      t.advance(t.clock() + WAIT_MS[i]!);
    }
    t.sockets.at(-1)!.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 2000]); // the next wait would be 2 s

    t.setClock(60_000);
    t.link.start("auto");
    expect(giveUpClock(t)!.at).toBe(60_000);
    t.sockets.at(-1)!.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);

    // newRoom() with no open socket is the same as start("new").
    t.advance(t.clock() + 250);
    t.sockets.at(-1)!.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 500]);
    t.link.newRoom();
    t.sockets.at(-1)!.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
  });

  it("a reject other than server-full closes the socket and the next try follows after the backoff wait", () => {
    for (const reason of ["bad-token", "something-new"]) {
      const t = setup(STORED);
      t.link.start("auto");
      t.open(t.sockets[0]!);
      t.receive(t.sockets[0]!, { type: "reject", r: reason });
      expect(t.sockets[0]!.closed).toBe(true);
      expect(t.link.status).toBe("reconnecting");
      expect(t.store.get()).toEqual(STORED); // the token is kept
      expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);

      t.advance(250);
      expect(t.sockets).toHaveLength(2);
      t.open(t.sockets[1]!);
      expect(sentMsgs(t.sockets[1]!)).toEqual([REJOIN]);
      t.receive(t.sockets[1]!, { type: "reject", r: reason });
      expect(t.sockets[1]!.closed).toBe(true);
      expect(t.activeMs()).toEqual([GIVE_UP_MS, 500]);
      t.advance(250 + 500);
      expect(t.sockets).toHaveLength(3);
    }
  });

  it("a reject on a socket that is not the current one is ignored", () => {
    const t = setup(STORED);
    t.link.start("auto");
    t.open(t.sockets[0]!);
    const h = handlersOf(t.sockets[0]!);
    t.sockets[0]!.onclose?.();
    t.advance(250);
    h.onmessage?.({ data: encode({ type: "reject", r: "bad-token" }) });
    expect(t.sockets[1]!.closed).toBe(false);
    expect(t.activeMs()).toEqual([GIVE_UP_MS, TRY_TIMEOUT_MS]);
  });
});

// Feature: lobby-sync, Property 37 (example test)
describe("Property 37: The mode picks every try's request", () => {
  type Kind = "close" | "error" | "timeout" | "reject" | "reject-other" | "never-opens";
  const KINDS: Kind[] = ["close", "error", "timeout", "reject", "never-opens", "reject-other", "close"];

  function failWith(t: T, s: FakeSocket, kind: Kind, begin: number): void {
    switch (kind) {
      case "close":
        s.onclose?.();
        return;
      case "error":
        s.onerror?.();
        return;
      case "timeout":
      case "never-opens":
        t.advance(begin + TRY_TIMEOUT_MS);
        return;
      case "reject":
        t.receive(s, { type: "reject", r: "bad-token" });
        return;
      case "reject-other":
        t.receive(s, { type: "reject", r: "nope" });
        return;
    }
  }

  for (const [name, stored, mode, request] of MODES) {
    it(`${name}: every try sends the same request, whichever way the last one failed`, () => {
      const t = setup(stored);
      t.link.start(mode);
      const types: unknown[] = [];
      KINDS.forEach((kind, i) => {
        const s = t.sockets.at(-1)!;
        const begin = t.clock();
        if (kind !== "never-opens") {
          t.open(s);
          expect(sentMsgs(s)).toEqual([request]);
          types.push(typesOf(s)[0]);
        }
        failWith(t, s, kind, begin);
        expect(t.link.status).toBe("reconnecting");
        const n = t.sockets.length;
        t.advance(t.clock() + waitAfter(i));
        expect(t.sockets).toHaveLength(n + 1);
      });
      const last = t.sockets.at(-1)!;
      t.open(last);
      expect(sentMsgs(last)).toEqual([request]);
      if (mode === "new") expect(types).not.toContain("screen-rejoin");
    });

    it(`${name}: a try whose openSocket throws is followed by a try with the same request`, () => {
      const t = setup(stored);
      t.failNextOpen(2);
      t.link.start(mode);
      expect(t.link.status).toBe("reconnecting");
      t.advance(250); // throws again
      expect(t.sockets).toHaveLength(0);
      t.advance(250 + 500);
      expect(t.sockets).toHaveLength(1);
      t.open(t.sockets[0]!);
      expect(sentMsgs(t.sockets[0]!)).toEqual([request]);
    });
  }

  it("mode new: when the token is removed between tries, the next try creates a Room", () => {
    const t = setup(STORED);
    t.link.start("new");
    t.sockets[0]!.onclose?.();
    t.store.clear();
    t.advance(250);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([CREATE]);
  });

  it("after a room reply the mode is auto: a lost socket is followed by screen-rejoin with the new token", () => {
    const t = setup(STORED);
    t.link.start("new");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "room", room: "WXYZ", tok: "T2" });
    t.sockets[0]!.onclose?.();
    t.advance(250);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "screen-rejoin", tok: "T2" }]);
  });

  it("newRoom() on a ready link sends close-room, and a close then retries close-room", () => {
    const t = ready(STORED);
    t.link.newRoom();
    t.sockets[0]!.onclose?.();
    t.advance(250);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([CLOSE_ROOM]);
  });
});

// Feature: lobby-sync, Property 38 (example test)
describe("Property 38: The give-up clock ends the tries", () => {
  const FAILURES: readonly (readonly [string, (t: T, g: FakeSocket) => void])[] = [
    ["a timeout", (t) => t.advance(t.clock() + TRY_TIMEOUT_MS)],
    ["a close", (_t, g) => g.onclose?.()],
    ["an error", (_t, g) => g.onerror?.()],
    ["a bad-token reject", (t, g) => t.receive(g, { type: "reject", r: "bad-token" })],
    ["an unknown reject", (t, g) => t.receive(g, { type: "reject", r: "nope" })],
  ];

  for (const [name, fail] of FAILURES) {
    it(`a give-up close-room that ends in ${name} gives room-lost "gave-up" and keeps the token`, () => {
      const t = reachGiveUp();
      const g = t.sockets.at(-1)!;
      const n = t.sockets.length;
      expect(t.link.status).toBe("reconnecting");
      fail(t, g);
      expect(t.link.status).toBe("room-lost");
      expect(t.link.lostReason).toBe("gave-up");
      expect(t.store.get()).toEqual(STORED);
      expect(t.activeTimers()).toEqual([]);
      const calls = t.openCalls();
      t.advance(t.clock() + 10 * 60_000);
      t.wake();
      expect(t.sockets).toHaveLength(n);
      expect(t.openCalls()).toBe(calls);
    });
  }

  // Requirements 11.30, 11.33: a status listener sees `lostReason` already set.
  it("a status listener reads lostReason \"gave-up\" inside the room-lost callback", () => {
    const t = reachGiveUp();
    const seen: (string | null)[] = [];
    t.link.onStatus((s) => {
      if (s === "room-lost") seen.push(t.link.lostReason);
    });
    t.sockets.at(-1)!.onclose?.();
    expect(seen).toEqual(["gave-up"]);
  });

  // Requirements 11.31, 11.34.
  it("a status listener reads lostReason \"unreachable\" inside the room-lost callback", () => {
    const t = setup();
    const seen: (string | null)[] = [];
    t.link.onStatus((s) => {
      if (s === "room-lost") seen.push(t.link.lostReason);
    });
    t.failNextOpen(1000);
    t.link.start("auto");
    t.advance(GIVE_UP_MS);
    expect(seen).toEqual(["unreachable"]);
  });

  it("a give-up close-room whose openSocket throws gives room-lost gave-up with no socket", () => {
    const t = reachGiveUp(true);
    expect(t.link.status).toBe("room-lost");
    expect(t.link.lostReason).toBe("gave-up");
    expect(t.activeTimers()).toEqual([]);
  });

  it("a give-up close-room with no reply is closed at 5 s", () => {
    const t = reachGiveUp();
    const g = t.sockets.at(-1)!;
    t.advance(t.clock() + TRY_TIMEOUT_MS - 1);
    expect(t.link.status).toBe("reconnecting");
    expect(g.closed).toBe(false);
    t.advance(t.clock() + 1);
    expect(g.closed).toBe(true);
    expect(t.link.status).toBe("room-lost");
  });

  it("server-full to the give-up request ends as server-full", () => {
    const t = reachGiveUp();
    const g = t.sockets.at(-1)!;
    t.receive(g, { type: "reject", r: "server-full" });
    expect(t.link.status).toBe("server-full");
    expect(t.link.lostReason).toBeNull();
    expect(g.closed).toBe(true);
    expect(t.activeTimers()).toEqual([]);
  });

  it("with no token at 120 s: room-lost unreachable, the try in flight is closed and no socket is opened", () => {
    const t = setup();
    t.link.start("auto"); // hung tries all the way
    t.advance(GIVE_UP_MS - 1);
    expect(t.link.status).toBe("reconnecting");
    const n = t.sockets.length;
    t.advance(GIVE_UP_MS);
    expect(t.link.status).toBe("room-lost");
    expect(t.link.lostReason).toBe("unreachable");
    expect(t.sockets).toHaveLength(n);
    expect(t.sockets.every((s) => s.closed || s.onclose === null)).toBe(true);
    expect(t.activeTimers()).toEqual([]);
    t.advance(10 * 60_000);
    expect(t.sockets).toHaveLength(n);
  });

  it("a try in flight at 120 s is closed, and the give-up request goes out on a new socket", () => {
    const t = reachTryInFlightAtGiveUp();
    const inFlight = t.sockets.at(-1)!;
    const n = t.sockets.length;
    expect(sentMsgs(inFlight)).toEqual([REJOIN]);
    t.advance(GIVE_UP_MS);
    expect(inFlight.closed).toBe(true);
    expect(t.sockets).toHaveLength(n + 1);
    const g = t.sockets.at(-1)!;
    t.open(g);
    expect(sentMsgs(g)).toEqual([CLOSE_ROOM]);
    expect(t.link.status).toBe("reconnecting");
    // The closed try cannot change anything any more.
    t.advance(GIVE_UP_MS + TRY_TIMEOUT_MS);
    expect(t.link.status).toBe("room-lost");
    expect(t.sockets).toHaveLength(n + 1);
  });

  it("failed tries do not move the 120 s", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    expect(giveUpClock(t)!.at).toBe(0);
    t.advance(GIVE_UP_MS - 1); // hung tries, closed at 5 s each
    expect(giveUpClock(t)!.at).toBe(0);
    expect(t.link.status).toBe("reconnecting");
    const n = t.sockets.length;
    t.advance(GIVE_UP_MS);
    expect(t.sockets).toHaveLength(n + 1);
    const g = t.sockets.at(-1)!;
    t.open(g);
    expect(sentMsgs(g)).toEqual([CLOSE_ROOM]);
  });

  it("wakes do not move the 120 s", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    for (let at = 700; at < GIVE_UP_MS; at += 700) {
      t.advance(at);
      t.wake();
      expect(giveUpClock(t)!.at).toBe(0);
    }
    t.advance(GIVE_UP_MS - 1);
    const n = t.sockets.length;
    expect(t.link.status).toBe("reconnecting");
    t.advance(GIVE_UP_MS);
    expect(t.sockets).toHaveLength(n + 1);
    expect(t.sockets.at(-2)!.closed).toBe(true); // the try in flight
    const g = t.sockets.at(-1)!;
    t.open(g);
    expect(sentMsgs(g)).toEqual([CLOSE_ROOM]);
  });

  it("losing a linked socket restarts the clock from that moment", () => {
    const t = ready(STORED);
    t.setClock(50_000);
    t.sockets[0]!.onclose?.();
    expect(giveUpClock(t)!.at).toBe(50_000);
  });

  it("a ping timeout while ready starts the clock at the timeout", () => {
    const t = ready(STORED);
    t.advance(SILENCE_MS + PING_TIMEOUT_MS);
    expect(t.link.status).toBe("reconnecting");
    expect(giveUpClock(t)!.at).toBe(SILENCE_MS + PING_TIMEOUT_MS);
  });

  it("a room reply cancels the clock", () => {
    const t = setup(STORED);
    t.link.start("auto");
    expect(giveUpClock(t)).toBeDefined();
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, ROOM);
    expect(giveUpClock(t)).toBeUndefined();
    expect(t.link.status).toBe("ready");
  });

  describe("a room reply with a new token", () => {
    it("to a late reconnect try in mode auto sets room.lost", () => {
      const t = ready(STORED);
      t.sockets[0]!.onclose?.();
      t.advance(250);
      t.open(t.sockets[1]!);
      t.receive(t.sockets[1]!, { type: "room", room: "WXYZ", tok: "T2" });
      expect(t.link.status).toBe("ready");
      expect(t.link.room).toEqual({ code: "WXYZ", base: null, lost: true });
      expect(t.store.get()).toEqual({ tok: "T2", room: "WXYZ" });
    });

    it("to the give-up request in mode auto sets room.lost", () => {
      const t = reachGiveUp();
      t.receive(t.sockets.at(-1)!, { type: "room", room: "WXYZ", tok: "T2" });
      expect(t.link.status).toBe("ready");
      expect(t.link.room).toEqual({ code: "WXYZ", base: null, lost: true });
      expect(t.activeMs()).toEqual([SILENCE_MS]);
    });

    it("to a try in mode new does not set room.lost", () => {
      const t = setup(STORED);
      t.link.start("new");
      t.sockets[0]!.onclose?.();
      t.advance(250);
      t.open(t.sockets[1]!);
      t.receive(t.sockets[1]!, { type: "room", room: "WXYZ", tok: "T2" });
      expect(t.link.room).toEqual({ code: "WXYZ", base: null, lost: false });
    });

    it("to the give-up request in mode new does not set room.lost", () => {
      const t = setup(STORED);
      t.link.start("new");
      t.advance(GIVE_UP_MS); // hung tries, then the give-up request
      const g = t.sockets.at(-1)!;
      t.open(g);
      expect(sentMsgs(g)).toEqual([CLOSE_ROOM]);
      t.receive(g, { type: "room", room: "WXYZ", tok: "T2" });
      expect(t.link.status).toBe("ready");
      expect(t.link.room).toEqual({ code: "WXYZ", base: null, lost: false });
    });

    it("to newRoom() on an open socket does not set room.lost", () => {
      const t = ready(STORED);
      t.link.newRoom();
      t.receive(t.sockets[0]!, { type: "room", room: "WXYZ", tok: "T2" });
      expect(t.link.room).toEqual({ code: "WXYZ", base: null, lost: false });
    });

    it("with the same token does not set room.lost", () => {
      const t = ready(STORED);
      t.sockets[0]!.onclose?.();
      t.advance(250);
      t.open(t.sockets[1]!);
      t.receive(t.sockets[1]!, ROOM);
      expect(t.link.room).toEqual({ code: "ABCD", base: null, lost: false });
    });

    it("a later room reply in mode auto after the mode was used up is a plain reply", () => {
      const t = setup(STORED);
      t.link.start("new");
      t.open(t.sockets[0]!);
      t.receive(t.sockets[0]!, { type: "room", room: "WXYZ", tok: "T2" });
      t.sockets[0]!.onclose?.();
      t.advance(250);
      t.open(t.sockets[1]!);
      t.receive(t.sockets[1]!, { type: "room", room: "QQQQ", tok: "T3" });
      expect(t.link.room!.lost).toBe(true); // a rejoin that got a new Room
    });
  });

  it("start(auto) after room-lost starts again as on a page load", () => {
    const t = reachGiveUp();
    t.receive(t.sockets.at(-1)!, { type: "reject", r: "nope" });
    expect(t.link.status).toBe("room-lost");
    t.setClock(t.clock() + 1000);
    t.link.start("auto");
    expect(t.link.status).toBe("connecting");
    expect(t.link.lostReason).toBeNull();
    expect(giveUpClock(t)!.at).toBe(t.clock());
    const s = t.sockets.at(-1)!;
    t.open(s);
    expect(sentMsgs(s)).toEqual([REJOIN]);
    t.receive(s, ROOM);
    expect(t.link.status).toBe("ready");
  });
});

// Feature: lobby-sync, Property 39 (example test)
describe("Property 39: Screen wakes", () => {
  it("while reconnecting with a try in flight: the try is closed and counted failed, a new try starts in the same call", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    t.advance(250);
    const stuck = t.sockets[1]!;
    t.open(stuck);
    expect(sentMsgs(stuck)).toEqual([REJOIN]);
    t.advance(300);
    t.wake();
    expect(stuck.closed).toBe(true);
    expect(t.sockets).toHaveLength(3);
    expect(t.link.status).toBe("reconnecting");
    expect(t.activeMs()).toEqual([GIVE_UP_MS, TRY_TIMEOUT_MS]);
    expect(giveUpClock(t)!.at).toBe(0);
    t.open(t.sockets[2]!);
    expect(sentMsgs(t.sockets[2]!)).toEqual([REJOIN]);
    // Counted as failed: the failure of the new try waits 1000 ms, not 500.
    t.sockets[2]!.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 1000]);
  });

  it("while reconnecting and waiting: the wait is skipped and a try starts at once", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    t.advance(100);
    expect(t.sockets).toHaveLength(1);
    t.wake();
    expect(t.sockets).toHaveLength(2);
    expect(t.activeMs()).toEqual([GIVE_UP_MS, TRY_TIMEOUT_MS]);
    expect(giveUpClock(t)!.at).toBe(0);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([REJOIN]);
    // Not counted as failed: the wait after this try is the second one.
    t.sockets[1]!.onclose?.();
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 500]);
  });

  it("in mode new the wake try sends close-room", () => {
    const t = setup(STORED);
    t.link.start("new");
    t.sockets[0]!.onclose?.();
    t.wake();
    expect(t.sockets).toHaveLength(2);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([CLOSE_ROOM]);
  });

  it("while the give-up request is in flight a wake does nothing", () => {
    const t = reachGiveUp();
    const g = t.sockets.at(-1)!;
    const n = t.sockets.length;
    t.wake();
    expect(t.sockets).toHaveLength(n);
    expect(g.closed).toBe(false);
    expect(sentMsgs(g)).toEqual([CLOSE_ROOM]);
  });

  it("while connecting or in an end state a wake does nothing", () => {
    const t = setup(STORED);
    t.link.start("auto");
    t.wake();
    expect(t.sockets).toHaveLength(1);
    expect(t.sockets[0]!.closed).toBe(false);
    expect(t.activeMs()).toEqual([GIVE_UP_MS, TRY_TIMEOUT_MS]);

    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "notice", n: "replaced" });
    t.advance(WAKE_DEBOUNCE_MS);
    t.wake();
    expect(t.sockets).toHaveLength(1);
    expect(t.link.status).toBe("replaced");
    expect(t.activeTimers()).toEqual([]);
  });

  it("while ready: one ping; a second wake with a ping pending sends nothing and keeps the deadline", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.wake();
    expect(pingsOf(s)).toEqual([{ type: "ping", n: 1 }]);
    t.advance(WAKE_DEBOUNCE_MS);
    t.wake();
    expect(pingsOf(s)).toHaveLength(1);
    t.advance(PING_TIMEOUT_MS - 1);
    expect(t.link.status).toBe("ready");
    expect(s.closed).toBe(false);
    t.advance(PING_TIMEOUT_MS); // the deadline of the first ping, not 500 ms later
    expect(s.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
    expect(giveUpClock(t)!.at).toBe(PING_TIMEOUT_MS);
    expect(t.activeMs()).toEqual([GIVE_UP_MS, 250]);
    t.advance(PING_TIMEOUT_MS + 250);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([REJOIN]);
  });

  it("while ready: a pong clears the ping, so a later wake pings again", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.wake();
    t.receive(s, { type: "pong", n: 1 });
    t.advance(WAKE_DEBOUNCE_MS);
    t.wake();
    expect(pingsOf(s)).toEqual([
      { type: "ping", n: 1 },
      { type: "ping", n: 2 },
    ]);
    t.receive(s, { type: "pong", n: 2 });
    t.advance(WAKE_DEBOUNCE_MS + PING_TIMEOUT_MS + 1000); // past both ping deadlines
    expect(t.link.status).toBe("ready");
    expect(s.closed).toBe(false);
  });

  it("burst filter while ready: a wake at 499 ms is ignored, a wake at 500 ms is acted on", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    t.wake();
    t.receive(s, { type: "pong", n: 1 });
    t.advance(WAKE_DEBOUNCE_MS - 1);
    t.wake();
    expect(pingsOf(s)).toHaveLength(1);
    t.advance(WAKE_DEBOUNCE_MS);
    t.wake();
    expect(pingsOf(s)).toHaveLength(2);
  });

  it("burst filter while reconnecting: a wake at 499 ms changes nothing and does not move the window", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    t.wake(); // acted on at 0
    expect(t.sockets).toHaveLength(2);
    t.advance(WAKE_DEBOUNCE_MS - 1);
    t.wake(); // ignored
    expect(t.sockets).toHaveLength(2);
    expect(t.sockets[1]!.closed).toBe(false);
    t.advance(WAKE_DEBOUNCE_MS);
    t.wake(); // acted on: 500 ms after the first, not 1 ms after the ignored one
    expect(t.sockets[1]!.closed).toBe(true);
    expect(t.sockets).toHaveLength(3);
    t.advance(2 * WAKE_DEBOUNCE_MS - 1);
    t.wake(); // 499 ms after the last acted-on wake
    expect(t.sockets).toHaveLength(3);
    t.advance(2 * WAKE_DEBOUNCE_MS);
    t.wake();
    expect(t.sockets).toHaveLength(4);
  });

  it("two wakes in one burst (visibilitychange and online) start one try", () => {
    const t = ready(STORED);
    t.sockets[0]!.onclose?.();
    t.wake();
    t.wake();
    expect(t.sockets).toHaveLength(2);
    expect(t.sockets[1]!.closed).toBe(false);
  });
});

// Every status a link can be in when it is disposed.
const BUILDERS: readonly (readonly [string, () => T, boolean])[] = [
  [
    "connecting, socket not open",
    () => {
      const t = setup(STORED);
      t.link.start("auto");
      return t;
    },
    true,
  ],
  [
    "connecting, socket open",
    () => {
      const t = setup(STORED);
      t.link.start("auto");
      t.open(t.sockets[0]!);
      return t;
    },
    true,
  ],
  [
    "ready",
    () => {
      const t = ready(STORED);
      t.receive(t.sockets[0]!, plist([1, "Ann"], [2, "Bob", "dropped"]));
      return t;
    },
    true,
  ],
  [
    "ready, ping pending",
    () => {
      const t = ready(STORED);
      t.receive(t.sockets[0]!, plist([1, "Ann"]));
      t.advance(SILENCE_MS);
      return t;
    },
    true,
  ],
  [
    "reconnecting, waiting",
    () => {
      const t = ready(STORED);
      t.sockets[0]!.onclose?.();
      return t;
    },
    false,
  ],
  [
    "reconnecting, try in flight",
    () => {
      const t = ready(STORED);
      t.sockets[0]!.onclose?.();
      t.advance(250);
      t.open(t.sockets[1]!);
      return t;
    },
    true,
  ],
  ["reconnecting, give-up request in flight", () => reachGiveUp(), true],
  [
    "replaced",
    () => {
      const t = ready(STORED);
      t.receive(t.sockets[0]!, { type: "notice", n: "replaced" });
      return t;
    },
    true,
  ],
  [
    "room-closed",
    () => {
      const t = ready(STORED);
      t.receive(t.sockets[0]!, { type: "notice", n: "room-closed" });
      return t;
    },
    true,
  ],
  [
    "server-full",
    () => {
      const t = setup();
      t.link.start("auto");
      t.open(t.sockets[0]!);
      t.receive(t.sockets[0]!, { type: "reject", r: "server-full" });
      return t;
    },
    true,
  ],
  [
    "room-lost",
    () => {
      const t = setup();
      t.failNextOpen(1000);
      t.link.start("auto");
      t.advance(GIVE_UP_MS);
      return t;
    },
    true,
  ],
];

const LATE_MESSAGES: Msg[] = [
  ROOM,
  plist([1, "Ann"]),
  { type: "notice", n: "replaced" },
  { type: "notice", n: "room-closed" },
  { type: "notice", n: "player-away", id: 1 },
  { type: "event", seq: 1, t: 1, p: 1, from: 1 },
  inputFrom(1),
  { type: "pong", n: 1 },
  { type: "reject", r: "server-full" },
];

// Feature: lobby-sync, Property 40 (example test)
describe("Property 40: Screen dispose is silent and final", () => {
  for (const [name, build, expectClosed] of BUILDERS) {
    it(`dispose while ${name}`, () => {
      const t = build();
      const calls: string[] = [];
      t.link.onStatus(() => calls.push("status"));
      t.link.onPlayers(() => calls.push("players"));
      t.link.onNotice(() => calls.push("notice"));
      t.link.onEvent(() => calls.push("event"));
      t.link.onInput(() => calls.push("input"));
      const status = t.link.status;
      const storeBefore = t.store.get();
      const sentBefore = t.sockets.map((s) => s.sent.length);
      const socketCount = t.sockets.length;
      const openCalls = t.openCalls();
      const handlers = t.sockets.map(handlersOf);
      const pendingTimers = t.activeTimers();
      const wakes = t.wakeFnList();
      expect(t.wakeListeners()).toBe(1);

      t.link.dispose();

      const last = t.sockets.at(-1);
      if (last !== undefined && expectClosed) expect(last.closed).toBe(true);
      expect(t.wakeListeners()).toBe(0);
      expect(t.activeTimers()).toEqual([]);

      const afterwards = (): void => {
        expect(calls).toEqual([]);
        expect(t.sockets).toHaveLength(socketCount);
        expect(t.sockets.map((s) => s.sent.length)).toEqual(sentBefore);
        expect(t.openCalls()).toBe(openCalls);
        expect(t.store.get()).toEqual(storeBefore);
        expect(t.link.status).toBe(status);
        expect(t.activeTimers()).toEqual([]);
      };
      afterwards();

      // Late socket callbacks, late timer callbacks and late wakes.
      for (const h of handlers) {
        h.onopen?.();
        for (const m of LATE_MESSAGES) h.onmessage?.({ data: encode(m) });
        h.onmessage?.({ data: "not json" });
        h.onerror?.();
        h.onclose?.();
      }
      for (const x of pendingTimers) x.fn();
      for (const w of wakes) w();
      afterwards();

      // Later calls do nothing; sends return "not sent".
      t.link.start("auto");
      t.link.start("new");
      t.link.newRoom();
      t.link.dispose();
      expect(t.link.sendPrivate(1, "x")).toBe("not sent");
      expect(t.link.broadcast("x")).toBe("not sent");
      expect(t.link.lock()).toBe("not sent");
      expect(t.link.unlock()).toBe("not sent");
      expect(t.link.kick(1)).toBe("not sent");
      t.advance(t.clock() + 10 * 60_000);
      afterwards();
    });
  }

  it("never sends close-room on dispose, also with a give-up request in flight", () => {
    const t = reachGiveUp();
    const g = t.sockets.at(-1)!;
    expect(sentMsgs(g)).toEqual([CLOSE_ROOM]);
    t.link.dispose();
    expect(g.closed).toBe(true);
    expect(sentMsgs(g)).toEqual([CLOSE_ROOM]); // only the one sent before dispose
  });
});

// Feature: lobby-sync, Property 41 (example test)
describe("Property 41: The player list follows the link", () => {
  function listen(t: T): PlayerEntry[][] {
    const lists: PlayerEntry[][] = [];
    t.link.onPlayers((l) => lists.push(l.map((p) => ({ ...p }))));
    return lists;
  }

  it("lists after a join, a leave and a kick each replace the shown list", () => {
    const t = ready(STORED);
    const lists = listen(t);
    const s = t.sockets[0]!;
    t.receive(s, plist([1, "Ann"]));
    expect(t.link.players).toEqual([{ id: 1, name: "Ann", slot: 1, st: "connected" }]);
    t.receive(s, plist([1, "Ann"], [2, "Bob", "dropped"]));
    expect(t.link.players.map((p) => [p.id, p.st])).toEqual([
      [1, "connected"],
      [2, "dropped"],
    ]);
    t.receive(s, inputFrom(1, [10]));
    t.receive(s, inputFrom(2, [20]));
    expect(t.link.stats(1).median).toBe(10);

    t.receive(s, plist([2, "Bob"])); // Ann left
    expect(t.link.players.map((p) => p.name)).toEqual(["Bob"]);
    expect(t.link.stats(1).median).toBeNull(); // forgotten
    expect(t.link.stats(2).median).toBe(20);

    t.receive(s, plist()); // Bob kicked
    expect(t.link.players).toEqual([]);
    expect(t.link.stats(2).median).toBeNull();
    expect(lists.map((l) => l.length)).toEqual([1, 2, 1, 0]);
  });

  const WAYS: readonly (readonly [string, (t: T) => void])[] = [
    ["a close", (t) => t.sockets[0]!.onclose?.()],
    ["a ping timeout", (t) => t.advance(SILENCE_MS + PING_TIMEOUT_MS)],
    ["a replaced notice", (t) => t.receive(t.sockets[0]!, { type: "notice", n: "replaced" })],
    ["a room-closed notice", (t) => t.receive(t.sockets[0]!, { type: "notice", n: "room-closed" })],
    ["newRoom() on the open socket", (t) => t.link.newRoom()],
  ];

  for (const [name, leave] of WAYS) {
    it(`${name}: every entry becomes unknown with one notify, stats are kept`, () => {
      const t = ready(STORED);
      const lists = listen(t);
      t.receive(t.sockets[0]!, plist([1, "Ann"], [2, "Bob", "dropped"]));
      t.receive(t.sockets[0]!, inputFrom(1, [10]));
      const before = lists.length;
      leave(t);
      expect(lists).toHaveLength(before + 1);
      expect(lists.at(-1)).toEqual([
        { id: 1, name: "Ann", slot: 1, st: "unknown" },
        { id: 2, name: "Bob", slot: 2, st: "unknown" },
      ]);
      expect(t.link.players.map((p) => p.st)).toEqual(["unknown", "unknown"]);
      expect(t.link.stats(1).median).toBe(10);
      t.advance(t.clock() + 2000);
      expect(lists).toHaveLength(before + 1); // no second notify
    });
  }

  it("the unknown entries stay through the reconnect and are replaced by the next server list", () => {
    const t = ready(STORED);
    const lists = listen(t);
    t.receive(t.sockets[0]!, plist([1, "Ann"], [2, "Bob"]));
    t.sockets[0]!.onclose?.();
    t.advance(250);
    t.open(t.sockets[1]!);
    t.receive(t.sockets[1]!, ROOM); // same token: not a new Room
    expect(t.link.status).toBe("ready");
    expect(t.link.players.map((p) => p.st)).toEqual(["unknown", "unknown"]);
    expect(lists).toHaveLength(2); // the list, then the unknown list
    t.receive(t.sockets[1]!, plist([1, "Ann"], [2, "Bob", "dropped"]));
    expect(t.link.players.map((p) => p.st)).toEqual(["connected", "dropped"]);
    expect(lists).toHaveLength(3);
  });

  it("an empty list is not notified when the link leaves ready", () => {
    const t = ready(STORED);
    const lists = listen(t);
    t.sockets[0]!.onclose?.();
    expect(lists).toEqual([]);
  });

  it("a room reply with a new token clears the list and the stats and notifies once with []", () => {
    const t = ready(STORED);
    const lists = listen(t);
    t.receive(t.sockets[0]!, plist([1, "Ann"], [2, "Bob"]));
    t.receive(t.sockets[0]!, inputFrom(1, [10]));
    t.receive(t.sockets[0]!, inputFrom(2, [20]));
    t.sockets[0]!.onclose?.();
    const before = lists.length;
    t.advance(250);
    t.open(t.sockets[1]!);
    t.receive(t.sockets[1]!, { type: "room", room: "WXYZ", tok: "T2", base: "https://x" });
    expect(lists).toHaveLength(before + 1);
    expect(lists.at(-1)).toEqual([]);
    expect(t.link.players).toEqual([]);
    expect(t.link.stats(1).median).toBeNull();
    expect(t.link.stats(2).median).toBeNull();
    expect(t.store.get()).toEqual({ tok: "T2", room: "WXYZ" });
    expect(t.link.room).toEqual({ code: "WXYZ", base: "https://x", lost: true });
    expect(t.link.status).toBe("ready");
  });

  it("a room reply with the same token keeps the list and notifies nobody", () => {
    const t = ready(STORED);
    const lists = listen(t);
    t.receive(t.sockets[0]!, plist([1, "Ann"]));
    t.link.start("auto");
    const before = lists.length;
    t.open(t.sockets[1]!);
    t.receive(t.sockets[1]!, ROOM);
    expect(lists).toHaveLength(before);
    expect(t.link.players).toHaveLength(1);
  });

  it("a room reply with no token stored notifies once with []", () => {
    const fresh = setup();
    const freshLists = listen(fresh);
    fresh.link.start("auto");
    fresh.open(fresh.sockets[0]!);
    fresh.receive(fresh.sockets[0]!, ROOM);
    expect(freshLists).toEqual([[]]);
    expect(fresh.link.room).toEqual({ code: "ABCD", base: null, lost: false });

    // The token was removed while the link was running.
    const t = ready(STORED);
    t.receive(t.sockets[0]!, plist([1, "Ann"]));
    t.receive(t.sockets[0]!, inputFrom(1, [10]));
    const lists = listen(t);
    t.store.clear();
    t.sockets[0]!.onclose?.();
    t.advance(250);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([CREATE]);
    t.receive(t.sockets[1]!, ROOM);
    expect(lists.map((l) => l.length)).toEqual([1, 0]); // unknown list, then []
    expect(t.link.stats(1).median).toBeNull();
    expect(t.link.room!.lost).toBe(false); // a create is not a rejoin
  });

  it("a new Room from newRoom() clears the list and the stats", () => {
    const t = ready(STORED);
    const lists = listen(t);
    t.receive(t.sockets[0]!, plist([1, "Ann"]));
    t.receive(t.sockets[0]!, inputFrom(1, [10]));
    t.link.newRoom();
    t.receive(t.sockets[0]!, { type: "room", room: "WXYZ", tok: "T2" });
    expect(lists.map((l) => l.length)).toEqual([1, 1, 0]);
    expect(t.link.players).toEqual([]);
    expect(t.link.stats(1).median).toBeNull();
    expect(t.link.room).toEqual({ code: "WXYZ", base: null, lost: false });
  });

  it("a list from the server is ignored when the link is not ready", () => {
    const t = setup(STORED);
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, plist([1, "Ann"]));
    expect(t.link.players).toEqual([]);
  });
});

// Feature: lobby-sync, Property 42 (example test)
describe("Property 42: Game API sends and deliveries", () => {
  it("while ready, each send method writes exactly its message during the call and returns sent", () => {
    const t = ready(STORED);
    const s = t.sockets[0]!;
    const calls: [() => string, Request][] = [
      [() => t.link.sendPrivate(2, { role: "seer" }), { type: "private", to: 2, p: { role: "seer" } }],
      [() => t.link.broadcast([1, "a"]), { type: "broadcast", p: [1, "a"] }],
      [() => t.link.lock(), { type: "lock" }],
      [() => t.link.unlock(), { type: "unlock" }],
      [() => t.link.kick(3), { type: "kick", id: 3 }],
    ];
    for (const [call, expected] of calls) {
      const before = s.sent.length;
      expect(call()).toBe("sent");
      expect(s.sent).toHaveLength(before + 1);
      expect(JSON.parse(s.sent.at(-1)!)).toEqual(expected);
    }
  });

  for (const [name, build] of BUILDERS) {
    if (name.startsWith("ready")) continue;
    it(`while ${name}, nothing is written or queued and the result is not sent`, () => {
      const t = build();
      const sentBefore = t.sockets.map((s) => s.sent.length);
      expect(t.link.sendPrivate(2, "x")).toBe("not sent");
      expect(t.link.broadcast("x")).toBe("not sent");
      expect(t.link.lock()).toBe("not sent");
      expect(t.link.unlock()).toBe("not sent");
      expect(t.link.kick(2)).toBe("not sent");
      expect(t.sockets.map((s) => s.sent.length)).toEqual(sentBefore);
      // Nothing was queued: a later room reply releases nothing.
      const cur = t.sockets.at(-1);
      if (cur !== undefined && (t.link.status === "connecting" || t.link.status === "reconnecting")) {
        t.receive(cur, ROOM);
        expect(t.sockets.map((s) => s.sent.length)).toEqual(sentBefore);
      }
    });
  }

  it("a socket that has not opened yet gets nothing", () => {
    const t = setup(STORED);
    t.link.start("auto");
    expect(t.link.lock()).toBe("not sent");
    expect(t.sockets[0]!.sent).toEqual([]);
    t.open(t.sockets[0]!);
    expect(typesOf(t.sockets[0]!)).toEqual(["screen-rejoin"]);
  });

  it("relayed events reach onEvent with from, p and seq, and only while ready", () => {
    const t = setup(STORED);
    const got: unknown[] = [];
    t.link.onEvent((from, p, seq) => got.push([from, p, seq]));
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "event", seq: 1, t: 1, p: "early", from: 3 });
    expect(got).toEqual([]);
    t.receive(t.sockets[0]!, ROOM);
    t.receive(t.sockets[0]!, { type: "event", seq: 7, t: 1, p: { vote: 2 }, from: 3 });
    t.receive(t.sockets[0]!, { type: "event", seq: 8, t: 2, p: null, from: 4 });
    expect(got).toEqual([
      [3, { vote: 2 }, 7],
      [4, null, 8],
    ]);
  });

  it("onEvent, onInput and onNotice listeners can be cancelled", () => {
    const t = ready(STORED);
    const got: string[] = [];
    const cancelEvent = t.link.onEvent(() => got.push("event"));
    const cancelNotice = t.link.onNotice(() => got.push("notice"));
    cancelEvent();
    cancelNotice();
    t.receive(t.sockets[0]!, { type: "event", seq: 1, t: 1, p: 1, from: 3 });
    t.receive(t.sockets[0]!, { type: "notice", n: "player-away", id: 3 });
    expect(got).toEqual([]);
  });

  it("no-such-player and player-away reach onNotice with the id, only while ready", () => {
    const t = setup(STORED);
    const got: unknown[] = [];
    t.link.onNotice((n, id) => got.push([n, id]));
    t.link.start("auto");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "notice", n: "no-such-player", id: 9 });
    expect(got).toEqual([]);
    t.receive(t.sockets[0]!, ROOM);
    t.receive(t.sockets[0]!, { type: "notice", n: "no-such-player", id: 9 });
    t.receive(t.sockets[0]!, { type: "notice", n: "player-away", id: 4 });
    t.receive(t.sockets[0]!, { type: "notice", n: "player-away" }); // no id: dropped
    t.receive(t.sockets[0]!, { type: "notice", n: "unknown-notice", id: 1 });
    expect(got).toEqual([
      ["no-such-player", 9],
      ["player-away", 4],
    ]);
    expect(t.link.status).toBe("ready");
  });
});

// Feature: lobby-sync, Property 43 (example test)
describe("Property 43: End notices stop the screen link", () => {
  const WITH_CURRENT_SOCKET = BUILDERS.filter(
    ([name]) =>
      name === "connecting, socket open" ||
      name === "ready" ||
      name === "ready, ping pending" ||
      name === "reconnecting, try in flight" ||
      name === "reconnecting, give-up request in flight",
  );

  for (const [name, build] of WITH_CURRENT_SOCKET) {
    for (const n of ["replaced", "room-closed"] as const) {
      it(`${n} while ${name} stops the link; no socket opens until start()`, () => {
        const t = build();
        const s = t.sockets.at(-1)!;
        const before = t.store.get();
        const calls = t.openCalls();
        const count = t.sockets.length;
        t.receive(s, { type: "notice", n });
        expect(t.link.status).toBe(n);
        expect(s.closed).toBe(true);
        expect(t.store.get()).toEqual(n === "room-closed" ? null : before);
        expect(t.activeTimers()).toEqual([]);

        t.advance(t.clock() + 10 * 60_000);
        t.wake();
        t.advance(t.clock() + 60 * 60_000);
        t.wake();
        expect(t.sockets).toHaveLength(count);
        expect(t.openCalls()).toBe(calls);
        expect(t.link.status).toBe(n);

        // start() works again; the old socket's notices then change nothing.
        const old = handlersOf(s);
        t.link.start("auto");
        expect(t.link.status).toBe("connecting");
        expect(t.sockets).toHaveLength(count + 1);
        old.onmessage?.({ data: encode({ type: "notice", n: "replaced" }) });
        old.onmessage?.({ data: encode({ type: "notice", n: "room-closed" }) });
        old.onclose?.();
        expect(t.link.status).toBe("connecting");
        expect(t.sockets).toHaveLength(count + 1);
        expect(t.sockets.at(-1)!.closed).toBe(false);
      });
    }
  }

  it("room-closed clears the store, replaced keeps it", () => {
    const a = ready(STORED);
    a.receive(a.sockets[0]!, { type: "notice", n: "room-closed" });
    expect(a.store.get()).toBeNull();
    const b = ready(STORED);
    b.receive(b.sockets[0]!, { type: "notice", n: "replaced" });
    expect(b.store.get()).toEqual(STORED);
  });

  it("the same notices on an old socket change nothing", () => {
    const t = ready(STORED);
    const old = handlersOf(t.sockets[0]!);
    t.link.newRoom();
    t.receive(t.sockets[0]!, { type: "room", room: "WXYZ", tok: "T2" });
    t.sockets[0]!.onclose?.();
    t.advance(250);
    const cur = t.sockets[1]!;
    t.open(cur);
    t.receive(cur, { type: "room", room: "WXYZ", tok: "T2" });
    for (const n of ["replaced", "room-closed"] as const) {
      old.onmessage?.({ data: encode({ type: "notice", n }) });
    }
    expect(t.link.status).toBe("ready");
    expect(t.store.get()).toEqual({ tok: "T2", room: "WXYZ" });
    expect(cur.closed).toBe(false);
  });
});
