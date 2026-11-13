import { describe, expect, it } from "vitest";
import { encode } from "./messages.ts";
import type { Json, Msg } from "./messages.ts";
import {
  createPhoneLink,
  GIVE_UP_MS,
  PING_TIMEOUT_MS,
  RECONNECT_DELAYS_MS,
  SILENCE_MS,
  TRY_TIMEOUT_MS,
} from "./phone-link.ts";
import type { LinkEvent, SocketLike } from "./phone-link.ts";

type FakeSocket = SocketLike & { sent: string[]; closed: boolean };
// `at` is the clock value when the timer was armed, so `advance` can fire it
// when it is due.
type FakeTimer = { ms: number; at: number; fn: () => void; cancelled: boolean; fired: boolean };

function setup() {
  const sockets: FakeSocket[] = [];
  const tokens = new Map<string, string>();
  const loops: { fn: () => void; cancelled: boolean }[] = [];
  const timers: FakeTimer[] = [];
  const wakeFns = new Set<() => void>();
  let clock = 0;
  let openThrows = 0; // how many of the next `openSocket` calls throw
  const link = createPhoneLink({
    url: "ws://test/ws",
    openSocket: () => {
      if (openThrows > 0) {
        openThrows -= 1;
        throw new Error("openSocket failed");
      }
      const s: FakeSocket = {
        sent: [],
        closed: false,
        send(text) {
          this.sent.push(text);
        },
        close() {
          this.closed = true;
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
    scheduler: {
      every(_ms, fn) {
        const loop = { fn, cancelled: false };
        loops.push(loop);
        return () => {
          loop.cancelled = true;
        };
      },
    },
    onWake: (fn) => {
      // A fresh wrapper per call, so each registration is removed on its own.
      const wrapped = () => fn();
      wakeFns.add(wrapped);
      return () => {
        wakeFns.delete(wrapped);
      };
    },
    tokens: {
      get: (room) => tokens.get(room) ?? null,
      set: (room, tok) => void tokens.set(room, tok),
      delete: (room) => void tokens.delete(room),
    },
  });
  const events: LinkEvent[] = [];
  link.on((ev) => events.push(ev));
  const active = () => timers.filter((x) => !x.cancelled && !x.fired);
  return {
    link,
    sockets,
    tokens,
    events,
    setClock: (t: number) => void (clock = t),
    failNextOpen: (n = 1) => void (openThrows = n),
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
    tick: () => loops.filter((l) => !l.cancelled).forEach((l) => l.fn()),
    wake: () => [...wakeFns].forEach((fn) => fn()),
    wakeListeners: () => wakeFns.size,
    activeLoops: () => loops.filter((l) => !l.cancelled).length,
    timers,
    activeTimers: () => timers.filter((x) => !x.cancelled && !x.fired),
    fire: (x: FakeTimer) => {
      x.fired = true;
      x.fn();
    },
    open: (s: FakeSocket) => s.onopen?.(),
    receive: (s: FakeSocket, msg: Msg | string) =>
      s.onmessage?.({ data: typeof msg === "string" ? msg : encode(msg) }),
  };
}

const JOINED: Msg = { type: "joined", room: "ABCD", id: 7, name: "Ann", slot: 0, tok: "tok-1" };

function sentMsgs(s: FakeSocket): Record<string, unknown>[] {
  return s.sent.map((t) => JSON.parse(t) as Record<string, unknown>);
}

describe("phone-link core", () => {
  it("sends join only after the socket opens", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    expect(t.link.status).toBe("joining");
    expect(t.sockets[0]!.sent).toEqual([]);
    t.open(t.sockets[0]!);
    expect(sentMsgs(t.sockets[0]!)).toEqual([{ type: "join", room: "ABCD", name: "Ann" }]);
  });

  it("rejoin sends the stored token on open, and returns false without one", () => {
    const t = setup();
    expect(t.link.rejoin("ABCD")).toBe(false);
    expect(t.sockets).toHaveLength(0);
    t.tokens.set("ABCD", "old-tok");
    expect(t.link.rejoin("ABCD")).toBe(true);
    t.open(t.sockets[0]!);
    expect(sentMsgs(t.sockets[0]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "old-tok" }]);
  });

  it("keeps the socket after a reject and reuses it for the next join", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "reject", r: "name-taken" });
    expect(t.link.rejects).toEqual(["name-taken"]);
    expect(t.events).toContainEqual({ e: "reject", r: "name-taken" });
    expect(t.sockets[0]!.closed).toBe(false);
    t.link.join("ABCD", "Bea");
    expect(t.sockets).toHaveLength(1);
    expect(sentMsgs(t.sockets[0]!)[1]).toEqual({ type: "join", room: "ABCD", name: "Bea" });
  });

  it("joined stores the token, sets connected and emits joined", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    expect(t.tokens.get("ABCD")).toBe("tok-1");
    expect(t.link.status).toBe("connected");
    expect(t.link.player).toEqual({ room: "ABCD", id: 7, name: "Ann", slot: 0 });
    expect(t.events).toContainEqual({ e: "joined", room: "ABCD", id: 7, name: "Ann", slot: 0 });
  });

  it("sends input only when connected, and an echo becomes a sample on the next input", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.link.setInput([1, 2]);
    t.tick();
    expect(sentMsgs(t.sockets[0]!)).toHaveLength(1); // only the join: not connected yet
    t.receive(t.sockets[0]!, JOINED);

    t.setClock(100);
    t.link.setInput([3, 4]);
    t.tick();
    const first = sentMsgs(t.sockets[0]!)[1]!;
    expect(first).toEqual({ type: "input", seq: 1, t: 100, v: [3, 4] });

    t.setClock(140);
    t.receive(t.sockets[0]!, { type: "echo", to: 7, seq: 1 });
    t.link.setInput([5, 6]);
    t.tick();
    expect(sentMsgs(t.sockets[0]!)[2]).toEqual({ type: "input", seq: 2, t: 140, v: [5, 6], d: [20] });
  });

  it("emits a delay event per echo and leaves the samples for the Send_Loop", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    t.setClock(100);
    t.link.setInput([3, 4]);
    t.tick();
    t.setClock(140);
    t.receive(t.sockets[0]!, { type: "echo", to: 7, seq: 1 });
    t.receive(t.sockets[0]!, { type: "echo", to: 7, seq: 99 }); // unknown seq: no event
    expect(t.events.filter((e) => e.e === "delay")).toEqual([{ e: "delay", ms: 20 }]);
    t.link.setInput([5, 6]);
    t.tick();
    expect(sentMsgs(t.sockets[0]!)[2]).toMatchObject({ d: [20] });
  });
  it("an accepted rejoin clears pending entries, so a late echo gives no sample", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    t.setClock(100);
    t.link.setInput([1]);
    t.tick(); // seq 1 pending

    expect(t.link.rejoin("ABCD")).toBe(true);
    expect(t.sockets).toHaveLength(2);
    t.open(t.sockets[1]!);
    t.receive(t.sockets[1]!, JOINED);

    t.setClock(130);
    t.receive(t.sockets[1]!, { type: "echo", to: 7, seq: 1 });
    t.link.setInput([2]);
    t.tick();
    const last = sentMsgs(t.sockets[1]!).at(-1)!;
    expect(last).toEqual({ type: "input", seq: 2, t: 130, v: [2] }); // seq continues, no d
  });

  it("ignores events from a replaced socket and detaches its handlers", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    const oldMessage = t.sockets[0]!.onmessage!;
    const oldClose = t.sockets[0]!.onclose!;

    t.link.rejoin("ABCD");
    const old = t.sockets[0]!;
    expect(old.closed).toBe(true);
    expect(old.onmessage).toBeNull();
    expect(old.onopen).toBeNull();
    expect(old.onclose).toBeNull();
    expect(old.onerror).toBeNull();

    const before = t.events.length;
    oldMessage({ data: encode({ type: "private", to: 7, p: "late" }) });
    oldClose();
    expect(t.events).toHaveLength(before);
    expect(t.link.status).toBe("joining"); // not changed by the old socket's close
  });

  it("ignores invalid and unexpected messages, and emits private and broadcast", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, "not json");
    t.receive(t.sockets[0]!, '{"type":"nope"}');
    t.receive(t.sockets[0]!, { type: "pong", n: 1 });
    t.receive(t.sockets[0]!, { type: "private", to: 7, p: "too early" });
    expect(t.link.status).toBe("joining");
    expect(t.events.filter((e) => e.e !== "status")).toEqual([]);

    t.receive(t.sockets[0]!, JOINED);
    t.receive(t.sockets[0]!, { type: "private", to: 7, p: { role: "seer" } });
    t.receive(t.sockets[0]!, { type: "broadcast", p: [1, 2] });
    expect(t.events).toContainEqual({ e: "private", p: { role: "seer" } });
    expect(t.events).toContainEqual({ e: "broadcast", p: [1, 2] });
  });
});

// Feature: lobby-sync, Property 21 (example test)
describe("phone-link events", () => {
  function connected() {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    expect(t.link.status).toBe("connected");
    return t;
  }

  function eventsOf(s: FakeSocket): Record<string, unknown>[] {
    return sentMsgs(s).filter((m) => m["type"] === "event");
  }

  function inputsOf(s: FakeSocket): Record<string, unknown>[] {
    return sentMsgs(s).filter((m) => m["type"] === "input");
  }

  it("writes the event during the same call, with seq, t and p, and no timer tick", () => {
    const t = connected();
    const before = t.sockets[0]!.sent.length;
    t.setClock(250);
    expect(t.link.sendEvent({ tap: 1 })).toBe("sent");
    expect(t.sockets[0]!.sent).toHaveLength(before + 1);
    expect(JSON.parse(t.sockets[0]!.sent.at(-1)!)).toEqual({
      type: "event",
      seq: 1,
      t: 250,
      p: { tap: 1 },
    });
  });

  it("takes t from the clock at each call", () => {
    const t = connected();
    t.setClock(10);
    t.link.sendEvent("a");
    t.setClock(75);
    t.link.sendEvent("b");
    expect(eventsOf(t.sockets[0]!).map((m) => m["t"])).toEqual([10, 75]);
  });

  it("counts event seq 1, 2, 3 apart from the input seq", () => {
    const t = connected();
    t.setClock(100);
    t.link.setInput([1]);
    t.tick(); // input seq 1
    t.link.sendEvent("a");
    t.link.sendEvent("b");
    t.setClock(134);
    t.link.setInput([2]);
    t.tick(); // input seq 2
    t.link.sendEvent("c");

    expect(eventsOf(t.sockets[0]!).map((m) => m["seq"])).toEqual([1, 2, 3]);
    expect(inputsOf(t.sockets[0]!).map((m) => m["seq"])).toEqual([1, 2]);
  });

  it("sends N events within one Send_Loop interval as N messages, in order, unmerged", () => {
    const t = connected();
    const payloads = ["a", "b", "c", "d", "e"];
    for (const p of payloads) t.link.sendEvent(p);
    const evs = eventsOf(t.sockets[0]!);
    expect(evs).toHaveLength(payloads.length);
    expect(evs.map((m) => m["p"])).toEqual(payloads);
    expect(evs.map((m) => m["seq"])).toEqual([1, 2, 3, 4, 5]);
    t.tick(); // the loop adds no event and does not merge them
    expect(eventsOf(t.sockets[0]!)).toHaveLength(payloads.length);
  });

  it("sends equal payloads as separate events", () => {
    const t = connected();
    t.link.sendEvent({ vote: 2 });
    t.link.sendEvent({ vote: 2 });
    expect(eventsOf(t.sockets[0]!).map((m) => m["p"])).toEqual([{ vote: 2 }, { vote: 2 }]);
  });

  it("leaves the Send_Loop and the input seq unchanged", () => {
    function run(withEvents: boolean): Record<string, unknown>[] {
      const t = connected();
      for (let i = 1; i <= 4; i++) {
        t.setClock(i * 34);
        t.link.setInput([i]);
        if (withEvents) {
          t.link.sendEvent({ n: i });
          t.link.sendEvent({ n: -i });
        }
        t.tick();
        if (withEvents) t.link.sendEvent("after-tick");
      }
      return inputsOf(t.sockets[0]!);
    }
    const plain = run(false);
    expect(plain.map((m) => m["seq"])).toEqual([1, 2, 3, 4]);
    expect(run(true)).toEqual(plain);
  });

  it("an event does not make the loop send a value it had nothing new for", () => {
    const t = connected();
    t.setClock(50);
    t.link.setInput([1]);
    t.tick();
    const inputs = inputsOf(t.sockets[0]!).length;
    t.link.sendEvent("x");
    t.tick(); // no new input since the last send
    expect(inputsOf(t.sockets[0]!)).toHaveLength(inputs);
  });

  it("passes the payload through unchanged", () => {
    const t = connected();
    const payloads: Json[] = [
      null,
      true,
      0,
      -1.5,
      "",
      "tap 👻",
      [],
      [1, "two", [3], { four: 4 }],
      {},
      { a: { b: { c: [null, false] } }, tap: 3 },
    ];
    for (const p of payloads) expect(t.link.sendEvent(p)).toBe("sent");
    expect(eventsOf(t.sockets[0]!).map((m) => m["p"])).toEqual(payloads);
  });

  it("returns 'not sent' before joining, writes nothing and uses no event seq", () => {
    const t = setup();
    // idle: no socket at all
    expect(t.link.sendEvent("early")).toBe("not sent");
    expect(t.sockets).toHaveLength(0);

    // joining, socket not yet open, then open and waiting for the reply
    t.link.join("ABCD", "Ann");
    expect(t.link.sendEvent("joining")).toBe("not sent");
    t.open(t.sockets[0]!);
    expect(t.link.sendEvent("joining, open")).toBe("not sent");
    expect(eventsOf(t.sockets[0]!)).toEqual([]);
    expect(t.sockets[0]!.sent).toHaveLength(1); // only the join request

    // nothing was queued: the first event after joining has seq 1 and is the only one
    t.receive(t.sockets[0]!, JOINED);
    expect(eventsOf(t.sockets[0]!)).toEqual([]);
    expect(t.link.sendEvent("first")).toBe("sent");
    expect(eventsOf(t.sockets[0]!)).toEqual([{ type: "event", seq: 1, t: 0, p: "first" }]);
  });

  it("returns 'not sent' after a reject, writes nothing and uses no event seq", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "reject", r: "name-taken" });
    expect(t.link.status).toBe("idle");
    expect(t.link.sendEvent("rejected")).toBe("not sent");
    expect(eventsOf(t.sockets[0]!)).toEqual([]);

    t.link.join("ABCD", "Bea");
    t.receive(t.sockets[0]!, JOINED);
    expect(t.link.sendEvent("ok")).toBe("sent");
    expect(eventsOf(t.sockets[0]!).map((m) => m["seq"])).toEqual([1]);
  });

  it("keeps event seq across a rejoin and starts again on a new join", () => {
    const t = connected();
    t.link.sendEvent("a");
    t.link.sendEvent("b");

    expect(t.link.rejoin("ABCD")).toBe(true);
    expect(t.link.sendEvent("while rejoining")).toBe("not sent");
    t.open(t.sockets[1]!);
    t.receive(t.sockets[1]!, JOINED);
    t.link.sendEvent("c");
    expect(eventsOf(t.sockets[1]!).map((m) => m["seq"])).toEqual([3]);

    t.link.join("ABCD", "Ann");
    t.open(t.sockets[2]!);
    t.receive(t.sockets[2]!, JOINED);
    t.link.sendEvent("d");
    expect(eventsOf(t.sockets[2]!).map((m) => m["seq"])).toEqual([1]);
  });

  // Requirements 8.7, 11.12, 11.13.
  it("returns 'not sent' in the screen-away state, writes nothing, queues nothing, uses no seq", () => {
    const t = connected();
    const s = t.sockets[0]!;
    t.link.sendEvent("a"); // seq 1
    t.receive(s, { type: "notice", n: "screen-away" });
    expect(t.link.status).toBe("screen-away");
    const before = s.sent.length;
    expect(t.link.sendEvent("away 1")).toBe("not sent");
    expect(t.link.sendEvent("away 2")).toBe("not sent");
    expect(s.sent).toHaveLength(before);

    t.receive(s, { type: "notice", n: "screen-back" });
    expect(t.link.status).toBe("connected");
    expect(s.sent).toHaveLength(before); // nothing kept for later
    expect(t.link.sendEvent("b")).toBe("sent");
    expect(eventsOf(s).map((m) => [m["seq"], m["p"]])).toEqual([
      [1, "a"],
      [2, "b"],
    ]);
  });

  // Requirements 8.7, 10.16.
  it("returns 'not sent' while reconnecting, writes nothing, queues nothing, uses no seq", () => {
    const t = connected();
    t.link.sendEvent("a"); // seq 1
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");
    expect(t.link.sendEvent("waiting")).toBe("not sent");

    // A try is in flight on an open socket: still nothing is written to it.
    const w = t.activeTimers().find((x) => x.ms === RECONNECT_DELAYS_MS[0])!;
    t.fire(w);
    const s = t.sockets[1]!;
    t.open(s);
    expect(t.link.sendEvent("in flight")).toBe("not sent");
    expect(sentMsgs(s)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);

    t.receive(s, JOINED);
    expect(eventsOf(s)).toEqual([]); // nothing was queued
    expect(t.link.sendEvent("b")).toBe("sent");
    expect(eventsOf(s).map((m) => [m["seq"], m["p"]])).toEqual([[2, "b"]]);
  });
});

// Task 6.10: screen-away, input while reconnecting, failed joins and rejoins,
// wake in screen-away, Try_Time_Limit and dispose.
describe("phone-link screen-away and input around reconnect", () => {
  type T = ReturnType<typeof setup>;

  function connected(): T {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    return t;
  }

  function inputsOf(s: FakeSocket): Record<string, unknown>[] {
    return sentMsgs(s).filter((m) => m["type"] === "input");
  }

  // Requirement 11.9, 11.13.
  it("screen-away and screen-back notices switch the status and emit it", () => {
    const t = connected();
    t.receive(t.sockets[0]!, { type: "notice", n: "screen-away" });
    expect(t.link.status).toBe("screen-away");
    expect(t.events.at(-1)).toEqual({ e: "status", status: "screen-away" });
    t.receive(t.sockets[0]!, { type: "notice", n: "screen-back" });
    expect(t.link.status).toBe("connected");
    expect(t.events.at(-1)).toEqual({ e: "status", status: "connected" });
    expect(t.link.notices).toEqual(["screen-away", "screen-back"]);
    expect(t.sockets[0]!.closed).toBe(false);
  });

  // Requirements 7.7, 7.8, 10.16.
  it("sends no input while reconnecting, then exactly one with the latest value at the first check", () => {
    const t = connected();
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");

    t.link.setInput([1]);
    t.tick();
    t.fire(t.activeTimers().find((x) => x.ms === RECONNECT_DELAYS_MS[0])!);
    const s = t.sockets[1]!;
    t.open(s);
    t.link.setInput([2]);
    t.tick();
    t.link.setInput([3]);
    t.tick();
    expect(inputsOf(s)).toEqual([]);
    expect(inputsOf(t.sockets[0]!)).toEqual([]);

    t.receive(s, JOINED);
    expect(inputsOf(s)).toEqual([]); // nothing queued for the rejoin
    t.setClock(500);
    t.tick();
    expect(inputsOf(s)).toEqual([{ type: "input", seq: 1, t: 500, v: [3] }]);
    t.tick();
    t.tick();
    expect(inputsOf(s)).toHaveLength(1);
  });

  // Requirements 10.18, 10.19.
  it("a wake in screen-away sends a ping; no pong in 1 s closes the socket and reconnects", () => {
    const t = connected();
    const s = t.sockets[0]!;
    t.receive(s, { type: "notice", n: "screen-away" });
    t.wake();
    expect(sentMsgs(s).filter((m) => m["type"] === "ping")).toEqual([{ type: "ping", n: 1 }]);
    const ping = t.activeTimers().find((x) => x.ms === PING_TIMEOUT_MS)!;
    expect(ping).toBeDefined();

    t.fire(ping);
    expect(s.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
    const wait = t.activeTimers().find((x) => x.ms === RECONNECT_DELAYS_MS[0])!;
    t.fire(wait);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
  });

  it("a pong to the screen-away wake ping keeps the link in screen-away", () => {
    const t = connected();
    const s = t.sockets[0]!;
    t.receive(s, { type: "notice", n: "screen-away" });
    t.wake();
    t.receive(s, { type: "pong", n: 1 });
    expect(t.activeTimers().map((x) => x.ms)).toEqual([SILENCE_MS]); // only the silence timer
    expect(t.link.status).toBe("screen-away");
  });
});

// Feature: lobby-sync, Property 30 (example test)
// Requirements 3.23, 10.8, 10.9, 10.18, 10.19, 10.21, 10.22.
describe("Property 30: every attempt ends within the Try_Time_Limit", () => {
  type T = ReturnType<typeof setup>;
  type Kind = "join" | "page-load rejoin" | "reconnect try";
  type Failure = "never opens" | "opens, no reply" | "closes" | "errors";

  const kinds: Kind[] = ["join", "page-load rejoin", "reconnect try"];
  const failures: Failure[] = ["never opens", "opens, no reply", "closes", "errors"];

  function tryTimer(t: T) {
    return t.activeTimers().find((x) => x.ms === TRY_TIMEOUT_MS);
  }

  // Start the attempt at clock 1000 and return its socket.
  function start(t: T, kind: Kind): FakeSocket {
    if (kind === "join") {
      t.setClock(1000);
      t.link.join("ABCD", "Ann");
    } else if (kind === "page-load rejoin") {
      t.tokens.set("ABCD", "tok-1");
      t.setClock(1000);
      expect(t.link.rejoin("ABCD")).toBe(true);
    } else {
      t.link.join("ABCD", "Ann");
      t.open(t.sockets[0]!);
      t.receive(t.sockets[0]!, JOINED);
      t.sockets[0]!.onclose?.();
      t.setClock(1000);
      t.fire(t.activeTimers().find((x) => x.ms === RECONNECT_DELAYS_MS[0])!);
    }
    return t.sockets.at(-1)!;
  }

  for (const kind of kinds) {
    for (const failure of failures) {
      it(`${kind} that ${failure} is discarded within 5 s and ends as specified`, () => {
        const t = setup();
        const s = start(t, kind);
        const timer = tryTimer(t)!;
        expect(timer).toBeDefined(); // armed at the attempt's start, for at most 5 s
        expect(timer.ms).toBeLessThanOrEqual(5000);
        const socketsBefore = t.sockets.length;

        if (failure === "never opens") {
          t.setClock(1000 + TRY_TIMEOUT_MS);
          t.fire(timer);
          expect(s.sent).toEqual([]);
        } else if (failure === "opens, no reply") {
          t.open(s);
          expect(s.sent).toHaveLength(1);
          t.setClock(1000 + TRY_TIMEOUT_MS);
          t.fire(timer);
        } else if (failure === "closes") {
          t.open(s);
          s.onclose?.();
        } else {
          s.onerror?.();
        }

        expect(timer.cancelled || timer.fired).toBe(true);
        if (failure !== "closes") {
          // The link closed it itself and detached its handlers.
          expect(s.closed).toBe(true);
          expect(s.onmessage).toBeNull();
        } else {
          // Already closed by the other side; a late message is ignored.
          const before = t.events.length;
          s.onmessage?.({ data: encode(JOINED) });
          expect(t.events).toHaveLength(before);
        }
        expect(t.sockets).toHaveLength(socketsBefore); // no new try at once

        if (kind === "join") {
          expect(t.link.status).toBe("ended");
          expect(t.events.filter((e) => e.e === "ended")).toEqual([{ e: "ended", why: "join-failed" }]);
          expect(t.tokens.size).toBe(0);
          expect(t.activeTimers()).toEqual([]);
        } else if (kind === "page-load rejoin") {
          expect(t.link.status).toBe("ended");
          expect(t.events.filter((e) => e.e === "ended")).toEqual([{ e: "ended", why: "rejoin-failed" }]);
          expect(t.tokens.get("ABCD")).toBe("tok-1");
          expect(t.activeTimers()).toEqual([]);
        } else {
          expect(t.link.status).toBe("reconnecting");
          const waits = t.activeTimers().filter((x) => x.ms !== GIVE_UP_MS);
          expect(waits.map((x) => x.ms)).toEqual([RECONNECT_DELAYS_MS[1]]);
          t.fire(waits[0]!);
          expect(t.sockets).toHaveLength(socketsBefore + 1);
        }
      });
    }
  }

  it("a reject before the limit ends a join attempt without join-failed", () => {
    const t = setup();
    const s = start(t, "join");
    t.open(s);
    t.receive(s, { type: "reject", r: "room-full" });
    expect(tryTimer(t)).toBeUndefined();
    expect(t.link.status).toBe("idle");
    expect(t.events.filter((e) => e.e === "ended")).toEqual([]);
  });

  it("a hung reconnect try (socket never opens) is replaced at once by a wake, keeping closedAt", () => {
    const t = setup();
    const hung = start(t, "reconnect try");
    const giveUp = t.activeTimers().find((x) => x.ms === GIVE_UP_MS)!;
    t.setClock(3000); // before the 5 s limit
    t.wake();
    expect(hung.closed).toBe(true);
    expect(hung.sent).toEqual([]);
    expect(t.sockets).toHaveLength(3);
    expect(tryTimer(t)).toBeDefined();
    expect(giveUp.cancelled).toBe(false);
    t.open(t.sockets[2]!);
    expect(sentMsgs(t.sockets[2]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
    t.receive(t.sockets[2]!, JOINED);
    expect(t.link.status).toBe("connected");
  });

  it("a wake in connected or screen-away sends one ping; no pong in 1 s starts the reconnect", () => {
    for (const away of [false, true]) {
      const t = setup();
      t.link.join("ABCD", "Ann");
      t.open(t.sockets[0]!);
      t.receive(t.sockets[0]!, JOINED);
      if (away) t.receive(t.sockets[0]!, { type: "notice", n: "screen-away" });
      t.wake();
      t.wake();
      expect(sentMsgs(t.sockets[0]!).filter((m) => m["type"] === "ping")).toHaveLength(1);
      t.fire(t.activeTimers().find((x) => x.ms === PING_TIMEOUT_MS)!);
      expect(t.sockets[0]!.closed).toBe(true);
      expect(t.link.status).toBe("reconnecting");
    }
  });
});

// Feature: lobby-sync, Property 31 (example test)
// Requirements 10.24, 10.25, 10.26, 10.27, 10.28.
describe("Property 31: dispose is silent and final", () => {
  type T = ReturnType<typeof setup>;

  function linked(t: T): void {
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
  }

  // `current: false` marks states where the link holds no socket: idle, and
  // waiting between tries (the dropped socket was closed by the other side).
  const states: { name: string; current?: false; reach: (t: T) => void }[] = [
    { name: "idle", current: false, reach: () => {} },
    { name: "joining, socket not open", reach: (t) => t.link.join("ABCD", "Ann") },
    {
      name: "joining, socket open",
      reach: (t) => {
        t.link.join("ABCD", "Ann");
        t.open(t.sockets[0]!);
      },
    },
    { name: "connected", reach: linked },
    {
      name: "connected, wake ping pending",
      reach: (t) => {
        linked(t);
        t.wake();
      },
    },
    {
      name: "screen-away",
      reach: (t) => {
        linked(t);
        t.receive(t.sockets[0]!, { type: "notice", n: "screen-away" });
      },
    },
    {
      name: "reconnecting, waiting",
      current: false,
      reach: (t) => {
        linked(t);
        t.sockets[0]!.onclose?.();
      },
    },
    {
      name: "reconnecting, try in flight",
      reach: (t) => {
        linked(t);
        t.sockets[0]!.onclose?.();
        t.fire(t.activeTimers().find((x) => x.ms === RECONNECT_DELAYS_MS[0])!);
        t.open(t.sockets[1]!);
      },
    },
    {
      name: "ended",
      reach: (t) => {
        linked(t);
        t.receive(t.sockets[0]!, { type: "notice", n: "replaced" });
      },
    },
  ];

  for (const { name, current, reach } of states) {
    it(`dispose in ${name}: closes without leave, keeps the token, emits nothing, leaves nothing pending`, () => {
      const t = setup();
      reach(t);
      const tokensBefore = new Map(t.tokens);
      const statusBefore = t.link.status;
      const cur = t.sockets.at(-1);
      const sentBefore = t.sockets.map((s) => s.sent.length);
      const eventsBefore = t.events.length;
      // Keep every socket's handlers, to call them late after dispose.
      const handlers = t.sockets.map((s) => ({
        onopen: s.onopen,
        onmessage: s.onmessage,
        onclose: s.onclose,
        onerror: s.onerror,
      }));
      expect(t.wakeListeners()).toBe(1);

      t.link.dispose();

      if (current !== false) expect(cur!.closed).toBe(true);
      expect(t.sockets.map((s) => s.sent.length)).toEqual(sentBefore); // no leave
      expect(t.tokens).toEqual(tokensBefore);
      expect(t.events).toHaveLength(eventsBefore);
      expect(t.link.status).toBe(statusBefore);
      expect(t.wakeListeners()).toBe(0);
      expect(t.activeTimers()).toEqual([]);
      expect(t.activeLoops()).toBe(0);

      // Every later call, late timer and late socket callback is a no-op.
      const socketCount = t.sockets.length;
      const timerCount = t.timers.length;
      t.tokens.set("WXYZ", "other");
      t.link.join("ABCD", "Bea");
      expect(t.link.rejoin("ABCD")).toBe(false);
      expect(t.link.rejoin("WXYZ")).toBe(false);
      t.link.leave();
      t.link.setInput([9]);
      expect(t.link.sendEvent("late")).toBe("not sent");
      t.link.dispose();
      t.wake();
      t.tick();
      for (const timer of t.timers) timer.fn();
      for (const h of handlers) {
        h.onopen?.();
        h.onmessage?.({ data: encode(JOINED) });
        h.onmessage?.({ data: encode({ type: "notice", n: "kicked" }) });
        h.onmessage?.({ data: encode({ type: "pong", n: 1 }) });
        h.onerror?.();
        h.onclose?.();
      }

      expect(t.sockets).toHaveLength(socketCount);
      expect(t.timers).toHaveLength(timerCount);
      expect(t.sockets.map((s) => s.sent.length)).toEqual(sentBefore);
      expect(t.events).toHaveLength(eventsBefore);
      expect(t.link.status).toBe(statusBefore);
      expect(t.tokens.get("ABCD")).toBe(tokensBefore.get("ABCD"));
      expect(t.activeLoops()).toBe(0);
    });
  }
});

// Task 6.7: example tests for reconnect, endings and wake.
// Requirements 5.5, 10.6, 10.7, 10.9, 10.10, 10.11, 10.14, 10.18, 10.19, 10.20, 12.5.
describe("phone-link reconnect, endings and wake", () => {
  type T = ReturnType<typeof setup>;

  function connected(): T {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    expect(t.link.status).toBe("connected");
    return t;
  }

  // The reconnect wait timer: the active timer that is not the give-up timer.
  function waitTimer(t: T) {
    return t.activeTimers().filter((x) => x.ms !== GIVE_UP_MS).at(-1);
  }

  function giveUpTimer(t: T) {
    return t.activeTimers().find((x) => x.ms === GIVE_UP_MS);
  }

  function endedEvents(t: T): LinkEvent[] {
    return t.events.filter((e) => e.e === "ended");
  }

  // Drop the first socket with no notice. Returns the clock value of the drop.
  function drop(t: T, at = 1000): number {
    t.setClock(at);
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");
    return at;
  }

  describe("backoff (10.6, 10.7)", () => {
    it("exports the wait sequence 250, 500, 1000, 2000", () => {
      expect(RECONNECT_DELAYS_MS).toEqual([250, 500, 1000, 2000]);
      expect(GIVE_UP_MS).toBe(120_000);
    });

    it("waits 250, 500, 1000, 2000 and then 2000 ms again, one rejoin per try", () => {
      const t = connected();
      const start = drop(t);
      const waits: number[] = [];
      let clock = start;
      for (let i = 0; i < 6; i++) {
        const w = waitTimer(t)!;
        expect(w).toBeDefined();
        waits.push(w.ms);
        clock += w.ms;
        t.setClock(clock);
        t.fire(w);
        expect(t.sockets).toHaveLength(i + 2);
        const s = t.sockets[i + 1]!;
        t.open(s);
        expect(sentMsgs(s)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
        s.onclose?.(); // the try fails
        expect(t.link.status).toBe("reconnecting");
      }
      expect(waits).toEqual([250, 500, 1000, 2000, 2000, 2000]);
    });

    it("counts a socket error on a try as a failed try", () => {
      const t = connected();
      drop(t);
      t.fire(waitTimer(t)!);
      t.sockets[1]!.onerror?.();
      expect(waitTimer(t)!.ms).toBe(500);
    });

    it("starts again at 250 ms after a rejoin works and the link drops again", () => {
      const t = connected();
      drop(t);
      t.fire(waitTimer(t)!);
      t.sockets[1]!.onclose?.();
      expect(waitTimer(t)!.ms).toBe(500);

      t.fire(waitTimer(t)!);
      t.open(t.sockets[2]!);
      t.receive(t.sockets[2]!, JOINED);
      expect(t.link.status).toBe("connected");
      expect(t.activeTimers().map((x) => x.ms)).toEqual([SILENCE_MS]); // only the silence timer // wait and give-up timers are gone

      t.setClock(5000);
      t.sockets[2]!.onclose?.();
      expect(t.link.status).toBe("reconnecting");
      expect(waitTimer(t)!.ms).toBe(250);
      expect(giveUpTimer(t)).toBeDefined();
    });

    it("arms the give-up timer for 120 s when the link drops", () => {
      const t = connected();
      drop(t);
      expect(giveUpTimer(t)).toBeDefined();
      expect(t.activeTimers().map((x) => x.ms).sort((a, b) => a - b)).toEqual([250, 120_000]);
    });
  });

  describe("wake (10.9, 10.10)", () => {
    it("skips the wait: a pending wait timer is cancelled and the try starts at once", () => {
      const t = connected();
      drop(t);
      const w = waitTimer(t)!;
      expect(w.ms).toBe(250);
      t.setClock(1100);
      t.wake();
      expect(w.cancelled).toBe(true);
      expect(t.sockets).toHaveLength(2);
      t.open(t.sockets[1]!);
      expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
    });

    it("a second wake while a try is in flight replaces that try instead of adding one", () => {
      const t = connected();
      const start = drop(t);
      t.wake();
      // Past the 500 ms wake burst filter (10.32), so this wake acts too.
      t.setClock(start + 500);
      t.wake();
      expect(t.sockets).toHaveLength(3);
      expect(t.sockets[1]!.closed).toBe(true);
      expect(t.sockets[2]!.closed).toBe(false);
    });

    it("does not reset closedAt: the 120 s limit still counts from the first drop", () => {
      const t = connected();
      const start = drop(t);
      t.setClock(start + 60_000);
      t.wake();
      expect(t.sockets).toHaveLength(2);
      // The give-up timer was not re-armed by the wake.
      expect(giveUpTimer(t)).toBeDefined();
      expect(t.link.status).toBe("reconnecting");

      // 120 s after the first drop (not after the wake), a failed try gives up.
      t.setClock(start + GIVE_UP_MS);
      t.sockets[1]!.onclose?.();
      expect(t.link.status).toBe("ended");
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "gave-up" }]);
    });

    it("does nothing while idle", () => {
      const t = setup();
      t.wake();
      expect(t.sockets).toHaveLength(0);
      expect(t.link.status).toBe("idle");
    });
  });

  describe("give-up at 120 s (10.11)", () => {
    it("ends with gave-up when the give-up timer fires at 120 s, and keeps the token", () => {
      const t = connected();
      const start = drop(t);
      t.setClock(start + GIVE_UP_MS - 1);
      expect(t.link.status).toBe("reconnecting");
      t.setClock(start + GIVE_UP_MS);
      t.fire(giveUpTimer(t)!);
      expect(t.link.status).toBe("ended");
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "gave-up" }]);
      expect(t.tokens.get("ABCD")).toBe("tok-1");
      expect(t.activeTimers()).toEqual([]); // no more tries
    });

    it("re-arms for the rest when the timer fires early", () => {
      const t = connected();
      const start = drop(t);
      t.setClock(start + 100_000);
      t.fire(giveUpTimer(t)!);
      expect(t.link.status).toBe("reconnecting");
      expect(giveUpTimer(t)).toBeUndefined();
      const rearmed = t.activeTimers().find((x) => x.ms === 20_000);
      expect(rearmed).toBeDefined();
      t.setClock(start + GIVE_UP_MS);
      t.fire(rearmed!);
      expect(t.link.status).toBe("ended");
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "gave-up" }]);
    });

    it("gives up instead of waiting again when a try fails after 120 s", () => {
      const t = connected();
      const start = drop(t);
      t.fire(waitTimer(t)!);
      t.setClock(start + GIVE_UP_MS + 5);
      t.sockets[1]!.onclose?.();
      expect(t.link.status).toBe("ended");
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "gave-up" }]);
      expect(t.activeTimers()).toEqual([]);
    });

    it("makes no further try after giving up, even if the page wakes", () => {
      const t = connected();
      const start = drop(t);
      t.setClock(start + GIVE_UP_MS);
      t.fire(giveUpTimer(t)!);
      t.wake();
      expect(t.sockets).toHaveLength(1);
      expect(t.link.status).toBe("ended");
    });
  });

  describe("endings and the token store (5.5, 10.14, 12.5)", () => {
    function expectNoReconnect(t: T, socketCount = 1) {
      expect(t.link.status).toBe("ended");
      expect(t.activeTimers()).toEqual([]);
      expect(t.sockets).toHaveLength(socketCount);
    }

    it("stores the token on joined", () => {
      const t = connected();
      expect(t.tokens.get("ABCD")).toBe("tok-1");
    });

    it("kicked: ends, deletes the token, closes the socket, makes no reconnect try", () => {
      const t = connected();
      const s = t.sockets[0]!;
      const onclose = s.onclose!;
      t.receive(s, { type: "notice", n: "kicked" });
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "kicked" }]);
      expect(t.link.notices).toEqual(["kicked"]);
      expect(t.tokens.has("ABCD")).toBe(false);
      expect(s.closed).toBe(true);
      onclose(); // the close that follows must not start a reconnect
      expectNoReconnect(t);
    });

    it("room-closed: ends, deletes the token, makes no reconnect try", () => {
      const t = connected();
      const onclose = t.sockets[0]!.onclose!;
      t.receive(t.sockets[0]!, { type: "notice", n: "room-closed" });
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "room-closed" }]);
      expect(t.link.notices).toEqual(["room-closed"]);
      expect(t.tokens.has("ABCD")).toBe(false);
      onclose();
      expectNoReconnect(t);
    });

    it("replaced: ends, keeps the token, makes no reconnect try", () => {
      const t = connected();
      const onclose = t.sockets[0]!.onclose!;
      t.receive(t.sockets[0]!, { type: "notice", n: "replaced" });
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "replaced" }]);
      expect(t.link.notices).toEqual(["replaced"]);
      expect(t.tokens.get("ABCD")).toBe("tok-1");
      onclose();
      expectNoReconnect(t);
    });

    it("bad-token on a rejoin try during reconnect: ends and deletes the token", () => {
      const t = connected();
      drop(t);
      t.fire(waitTimer(t)!);
      t.open(t.sockets[1]!);
      t.receive(t.sockets[1]!, { type: "reject", r: "bad-token" });
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "bad-token" }]);
      expect(t.tokens.has("ABCD")).toBe(false);
      expectNoReconnect(t, 2);
    });

    it("bad-token on a first rejoin: ends and deletes the token", () => {
      const t = setup();
      t.tokens.set("ABCD", "stale");
      expect(t.link.rejoin("ABCD")).toBe(true);
      t.open(t.sockets[0]!);
      t.receive(t.sockets[0]!, { type: "reject", r: "bad-token" });
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "bad-token" }]);
      expect(t.tokens.has("ABCD")).toBe(false);
      expect(t.link.rejects).toEqual([]); // not a join reject
    });

    it("leave: sends leave, deletes the token, ends and makes no reconnect try", () => {
      const t = connected();
      const s = t.sockets[0]!;
      const onclose = s.onclose!;
      t.link.leave();
      expect(sentMsgs(s).at(-1)).toEqual({ type: "leave" });
      expect(endedEvents(t)).toEqual([{ e: "ended", why: "left" }]);
      expect(t.tokens.has("ABCD")).toBe(false);
      onclose();
      expectNoReconnect(t);
    });

    it("keeps the token while reconnecting and after a plain drop", () => {
      const t = connected();
      drop(t);
      expect(t.tokens.get("ABCD")).toBe("tok-1");
    });

    it("ignores an ending notice when no Player is linked", () => {
      const t = setup();
      t.link.join("ABCD", "Ann");
      t.open(t.sockets[0]!);
      t.receive(t.sockets[0]!, { type: "notice", n: "kicked" });
      expect(t.link.status).toBe("joining");
      expect(endedEvents(t)).toEqual([]);
    });
  });

  describe("old sockets are ignored (10.20)", () => {
    it("ignores messages, errors and closes of a failed try's socket after a new try starts", () => {
      const t = connected();
      drop(t);
      t.fire(waitTimer(t)!); // try 1 on sockets[1]
      const old = t.sockets[1]!;
      const oldMessage = old.onmessage!;
      const oldClose = old.onclose!;
      const oldError = old.onerror!;
      oldClose(); // try 1 fails
      t.fire(waitTimer(t)!); // try 2 on sockets[2]
      expect(t.sockets).toHaveLength(3);
      const waitsBefore = t.activeTimers().length;

      t.tokens.set("ABCD", "changed");
      oldMessage({ data: encode({ ...JOINED, tok: "from-old" }) });
      oldMessage({ data: encode({ type: "reject", r: "bad-token" }) });
      oldMessage({ data: encode({ type: "notice", n: "kicked" }) });
      oldError();
      oldClose();

      expect(t.link.status).toBe("reconnecting");
      expect(t.tokens.get("ABCD")).toBe("changed");
      expect(endedEvents(t)).toEqual([]);
      expect(t.activeTimers()).toHaveLength(waitsBefore); // no extra failed try counted
      expect(t.sockets).toHaveLength(3);
    });

    it("ignores messages, errors and closes of a socket replaced by rejoin()", () => {
      const t = connected();
      const old = t.sockets[0]!;
      const oldMessage = old.onmessage!;
      const oldClose = old.onclose!;
      const oldError = old.onerror!;
      expect(t.link.rejoin("ABCD")).toBe(true);
      const before = t.events.length;

      oldMessage({ data: encode({ type: "notice", n: "kicked" }) });
      oldMessage({ data: encode({ type: "private", to: 7, p: "late" }) });
      oldError();
      oldClose();

      expect(t.events).toHaveLength(before);
      expect(t.link.status).toBe("joining");
      expect(t.tokens.get("ABCD")).toBe("tok-1");
      // Only the rejoin's own Try_Time_Limit is pending.
      expect(t.activeTimers().map((x) => x.ms)).toEqual([TRY_TIMEOUT_MS]);
    });

    it("ignores the close of a socket the link already ended", () => {
      const t = connected();
      const onclose = t.sockets[0]!.onclose!;
      t.receive(t.sockets[0]!, { type: "notice", n: "replaced" });
      onclose();
      expect(t.link.status).toBe("ended");
      expect(t.activeTimers()).toEqual([]);
    });
  });

  describe("wake ping (10.18, 10.19, 10.20)", () => {
    function pingsOf(s: FakeSocket): Record<string, unknown>[] {
      return sentMsgs(s).filter((m) => m["type"] === "ping");
    }

    function pingTimer(t: T) {
      return t.activeTimers().find((x) => x.ms === PING_TIMEOUT_MS);
    }

    it("a wake while connected sends one ping and waits 1 s", () => {
      const t = connected();
      t.wake();
      expect(pingsOf(t.sockets[0]!)).toEqual([{ type: "ping", n: 1 }]);
      expect(pingTimer(t)).toBeDefined();
      t.wake(); // one ping at a time
      expect(pingsOf(t.sockets[0]!)).toHaveLength(1);
    });

    it("a pong within 1 s changes nothing and cancels the timeout", () => {
      const t = connected();
      t.wake();
      const timer = pingTimer(t)!;
      const eventsBefore = t.events.length;
      t.receive(t.sockets[0]!, { type: "pong", n: 1 });
      expect(timer.cancelled).toBe(true);
      expect(t.link.status).toBe("connected");
      expect(t.sockets).toHaveLength(1);
      expect(t.sockets[0]!.closed).toBe(false);
      expect(t.events).toHaveLength(eventsBefore);
      expect(t.activeTimers().map((x) => x.ms)).toEqual([SILENCE_MS]); // only the silence timer
    });

    it("a pong with the wrong n does not count", () => {
      const t = connected();
      t.wake();
      const timer = pingTimer(t)!;
      t.receive(t.sockets[0]!, { type: "pong", n: 99 });
      expect(timer.cancelled).toBe(false);
    });

    it("no pong in 1 s closes the current socket and starts reconnecting", () => {
      const t = connected();
      t.setClock(2000);
      t.wake();
      t.setClock(3000);
      t.fire(pingTimer(t)!);
      expect(t.sockets[0]!.closed).toBe(true);
      expect(t.link.status).toBe("reconnecting");
      expect(giveUpTimer(t)).toBeDefined();
      expect(waitTimer(t)!.ms).toBe(250);

      t.fire(waitTimer(t)!);
      expect(t.sockets).toHaveLength(2);
      t.open(t.sockets[1]!);
      expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
    });

    it("the close event of the timed-out socket does not start a second reconnect", () => {
      const t = connected();
      const oldClose = t.sockets[0]!.onclose!;
      t.wake();
      t.fire(pingTimer(t)!);
      const timersBefore = t.activeTimers().length;
      oldClose();
      expect(t.activeTimers()).toHaveLength(timersBefore);
      expect(t.link.status).toBe("reconnecting");
    });

    it("a late pong on an old socket is ignored and does not cancel a newer ping", () => {
      const t = connected();
      const oldMessage = t.sockets[0]!.onmessage!;
      t.wake();
      t.fire(pingTimer(t)!); // socket 0 timed out
      t.fire(waitTimer(t)!);
      t.open(t.sockets[1]!);
      t.receive(t.sockets[1]!, JOINED);
      expect(t.link.status).toBe("connected");

      // Past the 500 ms wake burst filter (10.32) since the first wake.
      t.setClock(10_000);
      t.wake(); // ping n=2 on the new socket
      expect(pingsOf(t.sockets[1]!)).toEqual([{ type: "ping", n: 2 }]);
      const timer = pingTimer(t)!;

      oldMessage({ data: encode({ type: "pong", n: 1 }) });
      oldMessage({ data: encode({ type: "pong", n: 2 }) });
      expect(timer.cancelled).toBe(false);
      expect(t.link.status).toBe("connected");

      t.receive(t.sockets[1]!, { type: "pong", n: 2 });
      expect(timer.cancelled).toBe(true);
    });

    it("replacing the socket cancels a pending ping timeout", () => {
      const t = connected();
      t.wake();
      const timer = pingTimer(t)!;
      t.link.rejoin("ABCD");
      expect(timer.cancelled).toBe(true);
      expect(t.link.status).toBe("joining");
    });

    it("sends no ping when the link is not connected", () => {
      const t = setup();
      t.link.join("ABCD", "Ann");
      t.open(t.sockets[0]!);
      t.wake();
      expect(pingsOf(t.sockets[0]!)).toEqual([]);
    });
  });
});

// Task 6.8: Try_Time_Limit, and a wake that cancels a stuck try.
// Requirements 10.8, 10.9, 10.21.
describe("phone-link try time limit", () => {
  type T = ReturnType<typeof setup>;

  function connected(): T {
    const t = setup();
    t.link.join("ABCD", "Ann");
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    return t;
  }

  function tryTimer(t: T) {
    return t.activeTimers().find((x) => x.ms === TRY_TIMEOUT_MS);
  }

  // The reconnect wait: an active timer that is neither give-up nor try timer.
  function waitTimer(t: T) {
    return t.activeTimers().find((x) => x.ms !== GIVE_UP_MS && x.ms !== TRY_TIMEOUT_MS);
  }

  // Drop the linked socket at `at` and start the first try.
  function dropAndStartTry(t: T, at = 1000): void {
    t.setClock(at);
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");
    expect(tryTimer(t)).toBeUndefined(); // no try yet, only the wait
    t.fire(waitTimer(t)!);
    expect(t.sockets).toHaveLength(2);
  }

  it("exports a 5 s limit", () => {
    expect(TRY_TIMEOUT_MS).toBe(5000);
  });

  it("join() and page-load rejoin() arm one try timer; joined cancels it", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    const joinTimer = tryTimer(t)!;
    expect(joinTimer).toBeDefined();
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, JOINED);
    expect(joinTimer.cancelled).toBe(true);

    const u = setup();
    u.tokens.set("ABCD", "tok-1");
    u.link.rejoin("ABCD");
    expect(u.activeTimers().filter((x) => x.ms === TRY_TIMEOUT_MS)).toHaveLength(1);
    u.receive(u.sockets[0]!, JOINED);
    expect(u.activeTimers().map((x) => x.ms)).toEqual([SILENCE_MS]); // only the silence timer
  });

  it("a reject on join() cancels the try timer and keeps the socket", () => {
    const t = setup();
    t.link.join("ABCD", "Ann");
    const timer = tryTimer(t)!;
    t.open(t.sockets[0]!);
    t.receive(t.sockets[0]!, { type: "reject", r: "name-taken" });
    expect(timer.cancelled).toBe(true);
    expect(t.sockets[0]!.closed).toBe(false);
  });

  it("a reconnect try that opens but gets no joined in 5 s fails, and the next wait is used", () => {
    const t = connected();
    dropAndStartTry(t);
    const s = t.sockets[1]!;
    const onclose = s.onclose!;
    t.open(s);
    expect(sentMsgs(s)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);

    t.setClock(1250 + TRY_TIMEOUT_MS);
    t.fire(tryTimer(t)!);
    expect(s.closed).toBe(true);
    expect(s.onmessage).toBeNull(); // handlers detached
    expect(t.link.status).toBe("reconnecting");
    expect(waitTimer(t)!.ms).toBe(500); // the wait after the first one

    onclose(); // the discarded socket's close does not count a second failure
    expect(t.activeTimers().filter((x) => x.ms !== GIVE_UP_MS).map((x) => x.ms)).toEqual([500]);

    t.fire(waitTimer(t)!);
    expect(t.sockets).toHaveLength(3);
    expect(tryTimer(t)).toBeDefined();
  });

  it("a reconnect try whose socket never opens times out and backs off", () => {
    const t = connected();
    dropAndStartTry(t);
    t.fire(tryTimer(t)!); // never opened
    expect(t.sockets[1]!.closed).toBe(true);
    expect(t.sockets[1]!.sent).toEqual([]);
    expect(waitTimer(t)!.ms).toBe(500);

    t.fire(waitTimer(t)!);
    t.fire(tryTimer(t)!);
    expect(waitTimer(t)!.ms).toBe(1000);
  });

  it("joined on a reconnect try cancels the timer, so 5 s later nothing fails", () => {
    const t = connected();
    dropAndStartTry(t);
    const timer = tryTimer(t)!;
    t.open(t.sockets[1]!);
    t.receive(t.sockets[1]!, JOINED);
    expect(t.link.status).toBe("connected");
    expect(timer.cancelled).toBe(true);
    expect(t.activeTimers().map((x) => x.ms)).toEqual([SILENCE_MS]); // only the silence timer

    // Even a late call of the old callback changes nothing.
    t.setClock(10_000);
    timer.fn();
    expect(t.link.status).toBe("connected");
    expect(t.sockets[1]!.closed).toBe(false);
    expect(t.sockets).toHaveLength(2);
  });

  it("a wake during an in-flight try discards it, counts it failed and tries at once", () => {
    const t = connected();
    const start = 1000;
    dropAndStartTry(t, start);
    const stuck = t.sockets[1]!;
    const stuckClose = stuck.onclose!;
    const oldTimer = tryTimer(t)!;

    t.setClock(start + 3000);
    t.wake();
    expect(stuck.closed).toBe(true);
    expect(oldTimer.cancelled).toBe(true);
    expect(t.sockets).toHaveLength(3); // the new try started at once, no wait
    expect(waitTimer(t)).toBeUndefined();
    expect(tryTimer(t)).toBeDefined();
    t.open(t.sockets[2]!);
    expect(sentMsgs(t.sockets[2]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);

    stuckClose(); // ignored
    expect(t.sockets).toHaveLength(3);

    // The discarded try counted: the new try failing waits 1000 ms (the third wait).
    t.sockets[2]!.onclose?.();
    expect(waitTimer(t)!.ms).toBe(1000);
  });

  it("a wake during a try does not reset the 120 s give-up", () => {
    const t = connected();
    const start = 1000;
    dropAndStartTry(t, start);
    const giveUp = t.activeTimers().find((x) => x.ms === GIVE_UP_MS)!;

    t.setClock(start + 60_000);
    t.wake();
    expect(giveUp.cancelled).toBe(false);
    expect(t.activeTimers().filter((x) => x.ms === GIVE_UP_MS)).toHaveLength(1);

    t.setClock(start + GIVE_UP_MS);
    t.wake(); // a try is in flight; the 120 s check runs before a new try
    expect(t.link.status).toBe("ended");
    expect(t.events.filter((e) => e.e === "ended")).toEqual([{ e: "ended", why: "gave-up" }]);
    expect(t.activeTimers()).toEqual([]);
  });
});

function pingsOf(s: FakeSocket): Record<string, unknown>[] {
  return sentMsgs(s).filter((m) => m["type"] === "ping");
}

// Join at clock 0 and get `joined` at clock 0, so the last text arrived at 0.
function connectedLink(): ReturnType<typeof setup> {
  const t = setup();
  t.link.join("ABCD", "Ann");
  t.open(t.sockets[0]!);
  t.receive(t.sockets[0]!, JOINED);
  expect(t.link.status).toBe("connected");
  return t;
}

// Feature: lobby-sync, Property 32 (example test)
// Requirements 6.16, 10.19, 10.29, 10.30, 10.31.
describe("Property 32: a silent dead socket is replaced", () => {
  it("exports a 3 s silence limit", () => {
    expect(SILENCE_MS).toBe(3000);
  });

  for (const state of ["connected", "screen-away"] as const) {
    it(`in ${state}: ping 3 s after the last text, no pong → closed and reconnecting at +4 s, then rejoin`, () => {
      const t = connectedLink();
      const s = t.sockets[0]!;
      const last = 1500;
      t.advance(last);
      // The last text on the socket: the notice, or any other message.
      if (state === "screen-away") t.receive(s, { type: "notice", n: "screen-away" });
      else t.receive(s, { type: "broadcast", p: 1 });
      expect(t.link.status).toBe(state);

      t.advance(last + SILENCE_MS - 1);
      expect(pingsOf(s)).toEqual([]);
      t.advance(last + SILENCE_MS);
      expect(pingsOf(s)).toEqual([{ type: "ping", n: 1 }]);

      t.advance(last + SILENCE_MS + PING_TIMEOUT_MS - 1);
      expect(t.link.status).toBe(state);
      expect(s.closed).toBe(false);
      expect(pingsOf(s)).toHaveLength(1); // no second ping while one is pending

      t.advance(last + SILENCE_MS + PING_TIMEOUT_MS);
      expect(s.closed).toBe(true);
      expect(s.onmessage).toBeNull();
      expect(t.link.status).toBe("reconnecting");

      t.advance(last + SILENCE_MS + PING_TIMEOUT_MS + RECONNECT_DELAYS_MS[0]!);
      expect(t.sockets).toHaveLength(2);
      const next = t.sockets[1]!;
      t.open(next);
      expect(sentMsgs(next)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
      t.receive(next, JOINED);
      expect(t.link.status).toBe("connected");
    });
  }

  it("a healthy link that answers every ping stays connected over many silence periods", () => {
    const t = connectedLink();
    const s = t.sockets[0]!;
    let answered = 0;
    for (let now = 100; now <= 60_000; now += 100) {
      t.advance(now);
      // Answer each new ping 100 ms after it was sent.
      for (const p of pingsOf(s).slice(answered)) {
        t.receive(s, { type: "pong", n: p["n"] as number });
        answered += 1;
      }
      expect(t.link.status).toBe("connected");
    }
    expect(answered).toBeGreaterThanOrEqual(15); // about one ping per 3.1 s
    expect(pingsOf(s).map((p) => p["n"])).toEqual(
      Array.from({ length: answered }, (_, i) => i + 1),
    );
    expect(t.sockets).toHaveLength(1);
    expect(s.closed).toBe(false);
  });

  it("other messages during a pending ping do not clear it; a wake sends no second ping", () => {
    const t = connectedLink();
    const s = t.sockets[0]!;
    t.advance(SILENCE_MS);
    expect(pingsOf(s)).toEqual([{ type: "ping", n: 1 }]);

    t.advance(SILENCE_MS + 500);
    t.receive(s, { type: "broadcast", p: "hi" });
    t.receive(s, { type: "pong", n: 99 }); // wrong n
    t.receive(s, "not json");
    t.wake(); // acted on, but a ping is already pending
    expect(pingsOf(s)).toHaveLength(1);
    expect(t.link.status).toBe("connected");

    t.advance(SILENCE_MS + PING_TIMEOUT_MS); // the first ping's deadline still applies
    expect(s.closed).toBe(true);
    expect(t.link.status).toBe("reconnecting");
  });

  it("no silence timer runs while reconnecting or after the link ends", () => {
    const t = connectedLink();
    t.setClock(1000);
    t.sockets[0]!.onclose?.();
    expect(t.activeTimers().filter((x) => x.ms === SILENCE_MS)).toEqual([]);
    t.link.leave();
    expect(t.activeTimers()).toEqual([]);
  });
});

// Feature: lobby-sync, Property 33 (example test)
// Requirements 10.9, 10.18, 10.32.
describe("Property 33: wake bursts count once", () => {
  it("connected: a burst sends one ping; the window is not moved by ignored wakes", () => {
    const t = connectedLink();
    const s = t.sockets[0]!;
    t.setClock(1000);
    t.wake(); // visibilitychange
    t.setClock(1100);
    t.wake(); // online, same unlock
    expect(pingsOf(s)).toEqual([{ type: "ping", n: 1 }]);
    t.receive(s, { type: "pong", n: 1 });

    t.setClock(1499);
    t.wake(); // still within 500 ms of the wake at 1000
    expect(pingsOf(s)).toHaveLength(1);

    t.setClock(1500);
    t.wake(); // 500 ms after the last acted-on wake: acts again
    expect(pingsOf(s)).toEqual([
      { type: "ping", n: 1 },
      { type: "ping", n: 2 },
    ]);
  });

  it("reconnecting: a burst starts one try; a wake 500 ms later acts again", () => {
    const t = connectedLink();
    t.setClock(1000);
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");

    t.setClock(1100);
    t.wake(); // skips the wait
    t.setClock(1150);
    t.wake(); // ignored: would otherwise replace the try just started
    expect(t.sockets).toHaveLength(2);
    expect(t.sockets[1]!.closed).toBe(false);

    t.setClock(1600);
    t.wake(); // acts: replaces the in-flight try
    expect(t.sockets[1]!.closed).toBe(true);
    expect(t.sockets).toHaveLength(3);
    t.open(t.sockets[2]!);
    expect(sentMsgs(t.sockets[2]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
  });
});

// Feature: lobby-sync, Property 34 (example test)
// Requirements 10.6, 10.33, 10.34, 10.35, 10.36.
describe("Property 34: every failed open or reject on a reconnect try leads to the next try", () => {
  type T = ReturnType<typeof setup>;

  function tryTimer(t: T) {
    return t.activeTimers().find((x) => x.ms === TRY_TIMEOUT_MS);
  }

  function waitTimer(t: T) {
    return t
      .activeTimers()
      .find((x) => x.ms !== GIVE_UP_MS && x.ms !== TRY_TIMEOUT_MS && x.ms !== SILENCE_MS);
  }

  it("openSocket throwing on a reconnect try → next try after the next backoff wait", () => {
    const t = connectedLink();
    t.setClock(1000);
    t.sockets[0]!.onclose?.();
    t.failNextOpen();
    t.fire(waitTimer(t)!); // the 250 ms wait: this try's open throws
    expect(t.link.status).toBe("reconnecting");
    expect(t.sockets).toHaveLength(1);
    expect(tryTimer(t)).toBeUndefined(); // no try timer left armed
    expect(waitTimer(t)!.ms).toBe(RECONNECT_DELAYS_MS[1]);

    t.fire(waitTimer(t)!);
    expect(t.sockets).toHaveLength(2);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
    t.receive(t.sockets[1]!, JOINED);
    expect(t.link.status).toBe("connected");
  });

  it("openSocket throwing on join() → ended with join-failed, nothing left armed", () => {
    const t = setup();
    t.failNextOpen();
    t.link.join("ABCD", "Ann");
    expect(t.link.status).toBe("ended");
    expect(t.events.filter((e) => e.e === "ended")).toEqual([{ e: "ended", why: "join-failed" }]);
    expect(t.activeTimers()).toEqual([]);
  });

  it("openSocket throwing on a page-load rejoin() → ended with rejoin-failed, token kept", () => {
    const t = setup();
    t.tokens.set("ABCD", "old-tok");
    t.failNextOpen();
    expect(t.link.rejoin("ABCD")).toBe(true);
    expect(t.link.status).toBe("ended");
    expect(t.events.filter((e) => e.e === "ended")).toEqual([{ e: "ended", why: "rejoin-failed" }]);
    expect(t.tokens.get("ABCD")).toBe("old-tok");
    expect(t.activeTimers()).toEqual([]);
  });

  it("a reject other than bad-token on a reconnect try → socket closed, token kept, next try", () => {
    const t = connectedLink();
    t.setClock(1000);
    t.sockets[0]!.onclose?.();
    t.fire(waitTimer(t)!);
    const s = t.sockets[1]!;
    const timer = tryTimer(t)!;
    t.open(s);
    t.receive(s, { type: "reject", r: "room-full" });
    expect(s.closed).toBe(true);
    expect(timer.cancelled).toBe(true);
    expect(t.link.status).toBe("reconnecting");
    expect(t.tokens.get("ABCD")).toBe("tok-1");
    expect(waitTimer(t)!.ms).toBe(RECONNECT_DELAYS_MS[1]);

    t.fire(waitTimer(t)!);
    t.open(t.sockets[2]!);
    expect(sentMsgs(t.sockets[2]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
  });

  it("a socket close in screen-away → reconnecting and rejoin", () => {
    const t = connectedLink();
    t.receive(t.sockets[0]!, { type: "notice", n: "screen-away" });
    t.setClock(1000);
    t.sockets[0]!.onclose?.();
    expect(t.link.status).toBe("reconnecting");
    expect(t.activeTimers().filter((x) => x.ms === GIVE_UP_MS)).toHaveLength(1);

    t.fire(waitTimer(t)!);
    t.open(t.sockets[1]!);
    expect(sentMsgs(t.sockets[1]!)).toEqual([{ type: "rejoin", room: "ABCD", tok: "tok-1" }]);
    t.receive(t.sockets[1]!, JOINED);
    expect(t.link.status).toBe("connected");
  });

  it("the 120 s give-up while a try is in flight closes that socket, ends gave-up, no later try", () => {
    const t = connectedLink();
    t.setClock(1000);
    t.sockets[0]!.onclose?.();
    t.fire(waitTimer(t)!);
    const s = t.sockets[1]!;
    t.open(s); // the try is in flight: rejoin sent, no reply yet

    t.setClock(1000 + GIVE_UP_MS);
    t.fire(t.activeTimers().find((x) => x.ms === GIVE_UP_MS)!);
    expect(s.closed).toBe(true);
    expect(t.link.status).toBe("ended");
    expect(t.events.filter((e) => e.e === "ended")).toEqual([{ e: "ended", why: "gave-up" }]);
    expect(t.tokens.get("ABCD")).toBe("tok-1");
    expect(t.activeTimers()).toEqual([]);

    t.setClock(2000 + GIVE_UP_MS);
    t.wake();
    t.advance(60_000 + GIVE_UP_MS);
    expect(t.sockets).toHaveLength(2);
  });
});
