// Example tests for the screen link (tasks 7.1 to 7.4).
// Requirements 11.4, 11.11, 11.17 to 11.31, 13.1.

import { describe, expect, it } from "vitest";
import { encode } from "./messages.ts";
import type { Msg } from "./messages.ts";
import { GIVE_UP_MS, PING_TIMEOUT_MS, SILENCE_MS, TRY_TIMEOUT_MS } from "./phone-link.ts";
import type { SocketLike } from "./phone-link.ts";
import { createScreenLink } from "./screen-link.ts";
import type { ScreenStatus, ScreenStore } from "./screen-link.ts";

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
