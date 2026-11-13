import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validMessageOfType } from "../kit/sync/test-arbitraries.ts";
import { createRelay } from "./relay.ts";
import type { Outlet, RelayDeps } from "./relay.ts";

type Fake = Outlet & {
  sent: Record<string, unknown>[];
  /** The exact texts passed to send(), in order. */
  texts: string[];
  closed: boolean;
  /** How many messages had been sent when close() was called, or null. */
  sentAtClose: number | null;
};

function fake(): Fake {
  const f: Fake = {
    sent: [],
    texts: [],
    closed: false,
    sentAtClose: null,
    send(text) {
      f.texts.push(text);
      f.sent.push(JSON.parse(text));
    },
    close() {
      f.closed = true;
      f.sentAtClose = f.sent.length;
    },
  };
  return f;
}

function setup(over: Partial<RelayDeps> = {}) {
  let t = 1000;
  let counter = 0;
  const logs: string[] = [];
  const relay = createRelay({
    now: () => t,
    random: (n) => {
      counter += 1;
      return Uint8Array.from({ length: n }, (_, i) => (i * 31 + counter * 7) % 256);
    },
    base: null,
    graceMs: 120_000,
    ping: () => {},
    terminate: () => {},
    log: (line) => logs.push(line),
    ...over,
  });
  const connect = () => {
    const out = fake();
    return { out, id: relay.open(out) };
  };
  const send = (id: number, msg: unknown) => relay.message(id, JSON.stringify(msg), false);
  return { relay, connect, send, logs, setTime: (x: number) => (t = x) };
}

describe("relay pipeline", () => {
  it("creates a room for a screen and adds base to the room message", () => {
    const { connect, send } = setup({ base: "https://x.example" });
    const s = connect();
    send(s.id, { type: "screen-create" });
    expect(s.out.sent[0]).toMatchObject({ type: "room", base: "https://x.example" });
    expect(s.out.sent[1]).toMatchObject({ type: "players", list: [] });
  });

  it("leaves base out when PUBLIC_URL is not set", () => {
    const { connect, send } = setup();
    const s = connect();
    send(s.id, { type: "screen-create" });
    expect(s.out.sent[0]).not.toHaveProperty("base");
  });

  it("lets a phone join and tells the screen, in order", () => {
    const { connect, send } = setup();
    const s = connect();
    const p = connect();
    send(s.id, { type: "screen-create" });
    const code = s.out.sent[0]!["room"] as string;
    send(p.id, { type: "join", room: code, name: "Ann" });
    expect(p.out.sent[0]).toMatchObject({ type: "joined", name: "Ann", slot: 1 });
    expect(s.out.sent.at(-1)).toMatchObject({ type: "players", list: [{ name: "Ann", st: "connected" }] });
  });

  it("applies close effects: marks closing, closes, ignores later messages", () => {
    const { connect, send } = setup();
    const s = connect();
    const p = connect();
    send(s.id, { type: "screen-create" });
    send(p.id, { type: "join", room: s.out.sent[0]!["room"], name: "Ann" });
    send(s.id, { type: "kick", id: 1 });
    expect(p.out.sent.at(-1)).toEqual({ type: "notice", n: "kicked" });
    expect(p.out.closed).toBe(true);
    const before = p.out.sent.length;
    send(p.id, { type: "ping", n: 1 });
    expect(p.out.sent.length).toBe(before);
  });

  it("answers ping with pong on the same connection only, from every kind", () => {
    const { connect, send } = setup();
    const none = connect();
    const screen = connect();
    const other = connect();
    send(screen.id, { type: "screen-create" });
    const screenCount = screen.out.sent.length;
    send(none.id, { type: "ping", n: 7 });
    send(screen.id, { type: "ping", n: 8 });
    expect(none.out.sent).toEqual([{ type: "pong", n: 7 }]);
    expect(screen.out.sent.slice(screenCount)).toEqual([{ type: "pong", n: 8 }]);
    expect(other.out.sent).toEqual([]);
  });

  it("drops binary, unparsable, oversized and unknown messages and keeps the connection", () => {
    const { connect, relay, send } = setup();
    const c = connect();
    relay.message(c.id, new Uint8Array([1, 2]), true);
    relay.message(c.id, "not json", false);
    relay.message(c.id, JSON.stringify({ type: "nope" }), false);
    relay.message(c.id, JSON.stringify({ type: "ping", n: 1, extra: 1 }), false);
    relay.message(c.id, new TextEncoder().encode("x".repeat(5000)), false);
    relay.message(c.id, "x".repeat(5000), false);
    expect(c.out.sent).toEqual([]);
    expect(c.out.closed).toBe(false);
    send(c.id, { type: "ping", n: 2 });
    expect(c.out.sent).toEqual([{ type: "pong", n: 2 }]);
  });

  it("drops server-only types and wrong-role messages without a state change", () => {
    const { connect, send } = setup();
    const s = connect();
    const p = connect();
    send(s.id, { type: "screen-create" });
    const code = s.out.sent[0]!["room"] as string;
    send(p.id, { type: "join", room: code, name: "Ann" });
    const sCount = s.out.sent.length;
    const pCount = p.out.sent.length;

    send(p.id, { type: "pong", n: 1 });
    send(p.id, { type: "lock" });
    send(p.id, { type: "kick", id: 1 });
    send(p.id, { type: "screen-create" });
    send(s.id, { type: "join", room: code, name: "Bob" });
    send(s.id, { type: "leave" });
    // lock from the phone was dropped, so a second phone can still join
    const q = connect();
    send(q.id, { type: "join", room: code, name: "Bob" });
    expect(q.out.sent[0]).toMatchObject({ type: "joined" });
    expect(p.out.sent.length).toBe(pCount);
    expect(s.out.sent.length).toBe(sCount + 1); // only the players update for Bob
  });

  it("drops screen-only messages from a connection of kind none", () => {
    const { connect, send } = setup();
    const c = connect();
    send(c.id, { type: "lock" });
    send(c.id, { type: "leave" });
    send(c.id, { type: "kick", id: 1 });
    expect(c.out.sent).toEqual([]);
  });

  it("logs only the message type when handling throws", () => {
    const { connect, send, logs } = setup({
      random: () => {
        throw new Error("secret-payload-detail");
      },
    });
    const s = connect();
    expect(() => send(s.id, { type: "screen-create" })).not.toThrow();
    expect(logs).toEqual(["relay: failed to handle message of type screen-create"]);
    send(s.id, { type: "ping", n: 3 });
    expect(s.out.sent).toEqual([{ type: "pong", n: 3 }]);
  });

  it("ignores messages for an unknown connection", () => {
    const { relay } = setup();
    expect(() => relay.message(99, JSON.stringify({ type: "ping", n: 1 }), false)).not.toThrow();
  });
});

describe("relay connection end, heartbeat and tick", () => {
  function room() {
    const pings: number[] = [];
    const terminated: number[] = [];
    const h = setup({
      ping: (c) => pings.push(c),
      terminate: (c) => terminated.push(c),
    });
    const s = h.connect();
    const p = h.connect();
    h.send(s.id, { type: "screen-create" });
    const code = s.out.sent[0]!["room"] as string;
    h.send(p.id, { type: "join", room: code, name: "Ann" });
    return { ...h, s, p, code, pings, terminated };
  }

  it("closed() on a phone marks the Player dropped and tells the screen", () => {
    const { relay, s, p } = room();
    relay.closed(p.id);
    expect(s.out.sent.at(-1)).toMatchObject({ type: "players", list: [{ name: "Ann", st: "dropped" }] });
  });

  it("closed() on the screen sends screen-away to connected Players", () => {
    const { relay, s, p } = room();
    relay.closed(s.id);
    expect(p.out.sent.at(-1)).toEqual({ type: "notice", n: "screen-away" });
  });

  it("closed() twice or for an unknown connection does nothing", () => {
    const { relay, s, p } = room();
    relay.closed(p.id);
    const count = s.out.sent.length;
    relay.closed(p.id);
    relay.closed(999);
    expect(s.out.sent.length).toBe(count);
  });

  it("terminates a connection after 2 missed pongs and pings before that", () => {
    const { relay, s, pings, terminated } = room();
    relay.heartbeat();
    relay.heartbeat();
    expect(pings.filter((c) => c === s.id)).toHaveLength(2);
    expect(terminated).toEqual([]);
    relay.heartbeat();
    expect(terminated).toContain(s.id);
  });

  it("a pong resets the missed count", () => {
    const { relay, s, p, terminated } = room();
    for (let i = 0; i < 10; i += 1) {
      relay.heartbeat();
      relay.pong(s.id);
      relay.pong(p.id);
    }
    expect(terminated).toEqual([]);
    expect(() => relay.pong(999)).not.toThrow();
  });

  it("tick() closes a Room whose screen was away for 120 s: notice, then close", () => {
    const { relay, s, p, setTime } = room();
    relay.closed(s.id);
    setTime(1000 + 119_999);
    relay.tick();
    expect(p.out.closed).toBe(false);
    setTime(1000 + 120_000);
    relay.tick();
    expect(p.out.sent.at(-1)).toEqual({ type: "notice", n: "room-closed" });
    expect(p.out.closed).toBe(true);
  });

  it("tick() expires a dropped Player after the Grace_Period", () => {
    const { relay, s, p, setTime } = room();
    relay.closed(p.id);
    setTime(1000 + 120_000);
    relay.tick();
    expect(s.out.sent.at(-1)).toMatchObject({ type: "players", list: [] });
  });

  it("closeAll() terminates every connection and stops further sends to them", () => {
    const { relay, s, p, terminated } = room();
    const before = s.out.sent.length;
    relay.closeAll();
    expect(terminated.sort()).toEqual([s.id, p.id].sort());
    relay.message(s.id, JSON.stringify({ type: "ping", n: 1 }), false);
    expect(s.out.sent.length).toBe(before);
  });
});

describe("relay sender id", () => {
  // Feature: lobby-sync, Property 26: The sender id is always the server's
  it("sets `from` to the sender's Player_Id on every relayed input and event", () => {
    const relayed = fc.oneof(validMessageOfType("input"), validMessageOfType("event"));
    const steps = fc.array(fc.record({ who: fc.nat(), msg: relayed }), { maxLength: 20 });

    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), steps, steps, steps, (count, before, away, after) => {
        const { connect, send, relay } = setup();
        const screen = connect();
        send(screen.id, { type: "screen-create" });
        const code = screen.out.sent[0]!["room"] as string;
        const tok = screen.out.sent[0]!["tok"] as string;

        const phones = Array.from({ length: count }, (_, i) => {
          const phone = connect();
          send(phone.id, { type: "join", room: code, name: `P${i}` });
          const joined = phone.out.sent.find((m) => m["type"] === "joined");
          return { ...phone, pid: joined!["id"] as number };
        });

        // Sends each step from its phone and returns what the screen outlet received.
        const run = (outlet: Fake, list: typeof before) => {
          const start = outlet.sent.length;
          const expected: unknown[] = [];
          for (const { who, msg } of list) {
            const phone = phones[who % count]!;
            send(phone.id, msg);
            expected.push(JSON.parse(JSON.stringify({ ...msg, from: phone.pid })));
          }
          return { got: outlet.sent.slice(start), expected };
        };

        // Phase 1: the screen is linked. Any client `from` is replaced by the server's.
        const one = run(screen.out, before);
        expect(one.got).toEqual(one.expected);

        // Phase 2: the screen is away. Nothing is relayed to anyone (11.8).
        relay.closed(screen.id);
        const mark = phones.map((p) => p.out.sent.length);
        const two = run(screen.out, away);
        expect(two.got).toEqual([]);
        phones.forEach((p, i) => expect(p.out.sent.length).toBe(mark[i]));

        // Phase 3: a new screen connection rejoins. Relay resumes with the server's `from`.
        const back = connect();
        send(back.id, { type: "screen-rejoin", tok });
        const three = run(back.out, after);
        expect(three.got).toEqual(three.expected);
      }),
      { numRuns: 100 },
    );
  });
});

// --- Task 8.8: relay example tests -------------------------------------

/** A Room with one screen and one connected Player per name (joined in order, Slots 1, 2, ...). */
function lobbyOf(names: string[], over: Partial<RelayDeps> = {}) {
  const h = setup(over);
  const screen = h.connect();
  h.send(screen.id, { type: "screen-create" });
  const code = screen.out.sent[0]!["room"] as string;
  const tok = screen.out.sent[0]!["tok"] as string;
  const phones = names.map((name) => {
    const phone = h.connect();
    h.send(phone.id, { type: "join", room: code, name });
    const joined = phone.out.sent.find((m) => m["type"] === "joined");
    return { ...phone, pid: joined!["id"] as number };
  });
  return { ...h, screen, code, tok, phones };
}

function payloads(outlet: Fake, from: number): unknown[] {
  return outlet.sent.slice(from).map((m) => m["p"]);
}

describe("relay private, echo and broadcast targets", () => {
  // Feature: lobby-sync, Property 27 (example test)
  it("delivers private and echo as the exact sent text to one open connection only", () => {
    const L = lobbyOf(["Ann", "Bob", "Cy", "Eve"]);
    const [ann, bob, cy, eve] = [L.phones[0]!, L.phones[1]!, L.phones[2]!, L.phones[3]!];
    // A second Room with its own screen and Player.
    const screen2 = L.connect();
    L.send(screen2.id, { type: "screen-create" });
    const code2 = screen2.out.sent[0]!["room"] as string;
    const dan = L.connect();
    L.send(dan.id, { type: "join", room: code2, name: "Dan" });
    const danId = dan.out.sent[0]!["id"] as number;

    L.relay.closed(bob.id); // Bob is dropped
    L.send(cy.id, { type: "leave" }); // Cy is removed, the connection stays open

    const outlets = [L.screen.out, screen2.out, ann.out, bob.out, cy.out, eve.out, dan.out];
    const counts = () => outlets.map((o) => o.sent.length);
    const changed = (before: number[]) =>
      outlets.filter((o, i) => o.sent.length !== before[i]);

    // private to a connected Player: the exact text, to that connection only.
    const rawPrivate = `{"p": {"b":2,  "a":1}, "to": ${ann.pid}, "type":"private"}`;
    let before = counts();
    L.relay.message(L.screen.id, rawPrivate, false);
    expect(changed(before)).toEqual([ann.out]);
    expect(ann.out.texts.at(-1)).toBe(rawPrivate);

    // private to a dropped Player, a removed Player, a Player of another Room, an unknown id:
    // one notice to the sending screen, nothing for anyone else.
    const notices: [number, string][] = [
      [bob.pid, "player-away"],
      [cy.pid, "no-such-player"],
      [danId, "no-such-player"],
      [999, "no-such-player"],
    ];
    for (const [to, n] of notices) {
      before = counts();
      L.send(L.screen.id, { type: "private", to, p: "secret" });
      expect(changed(before)).toEqual([L.screen.out]);
      expect(L.screen.out.sent.at(-1)).toEqual({ type: "notice", n, id: to });
    }

    // echo: exact text to the connected target only; every other target gets nothing, not even a notice.
    const rawEcho = `{ "type":"echo", "seq": 5, "to": ${eve.pid} }`;
    before = counts();
    L.relay.message(L.screen.id, rawEcho, false);
    expect(changed(before)).toEqual([eve.out]);
    expect(eve.out.texts.at(-1)).toBe(rawEcho);
    for (const to of [bob.pid, cy.pid, danId, 999]) {
      before = counts();
      L.send(L.screen.id, { type: "echo", to, seq: 1 });
      expect(changed(before)).toEqual([]);
    }

    // private and echo from a phone are ignored.
    before = counts();
    L.send(ann.id, { type: "private", to: eve.pid, p: 1 });
    L.send(ann.id, { type: "echo", to: eve.pid, seq: 1 });
    expect(changed(before)).toEqual([]);
  });

  // Feature: lobby-sync, Property 27 (example test)
  it("delivers broadcast once to each connected Player of the sender's Room, in Slot order", () => {
    const L = lobbyOf(["Ann", "Bob", "Cy", "Eve"]);
    const [ann, bob, cy, eve] = [L.phones[0]!, L.phones[1]!, L.phones[2]!, L.phones[3]!];
    const screen2 = L.connect();
    L.send(screen2.id, { type: "screen-create" });
    const dan = L.connect();
    L.send(dan.id, { type: "join", room: screen2.out.sent[0]!["room"], name: "Dan" });

    L.relay.closed(bob.id); // dropped
    L.send(cy.id, { type: "leave" }); // removed, connection open

    const order: string[] = [];
    const watch = (name: string, o: Fake) => {
      const original = o.send;
      o.send = (text) => {
        order.push(name);
        original(text);
      };
    };
    watch("ann", ann.out);
    watch("eve", eve.out);

    const all = [L.screen.out, screen2.out, ann.out, bob.out, cy.out, eve.out, dan.out];
    const before = all.map((o) => o.sent.length);
    const raw = '{"p":  {"go":true},"type":"broadcast"}';
    L.relay.message(L.screen.id, raw, false);

    expect(ann.out.texts.slice(before[2]!)).toEqual([raw]);
    expect(eve.out.texts.slice(before[5]!)).toEqual([raw]);
    expect(order).toEqual(["ann", "eve"]);
    for (const i of [0, 1, 3, 4, 6]) expect(all[i]!.sent.length).toBe(before[i]);

    // The other Room's broadcast reaches only its own Player.
    const mark = all.map((o) => o.sent.length);
    L.send(screen2.id, { type: "broadcast", p: 7 });
    expect(dan.out.sent.at(-1)).toEqual({ type: "broadcast", p: 7 });
    for (const i of [0, 2, 3, 4, 5]) expect(all[i]!.sent.length).toBe(mark[i]);

    // A broadcast from a phone is ignored.
    const mark2 = all.map((o) => o.sent.length);
    L.send(ann.id, { type: "broadcast", p: 1 });
    all.forEach((o, i) => expect(o.sent.length).toBe(mark2[i]));
  });
});

describe("relay ignored messages", () => {
  // Feature: lobby-sync, Property 28 (example test)
  it("sends nothing, closes nothing and changes nothing for bad and wrong-role messages", () => {
    const L = lobbyOf(["Ann"]);
    const ann = L.phones[0]!;
    const unlinked = L.connect(); // kind none
    const rejected = L.connect(); // phone kind, no Player
    L.send(rejected.id, { type: "join", room: L.code, name: "" });
    expect(rejected.out.sent).toEqual([{ type: "reject", r: "bad-name" }]);

    const outlets = [L.screen.out, ann.out, unlinked.out, rejected.out];
    const snapshot = () => outlets.map((o) => ({ n: o.sent.length, closed: o.closed }));
    const before = snapshot();

    const badTexts = [
      "",
      "{",
      "[]",
      "null",
      "42",
      '"input"',
      '{"type":"nope"}',
      '{"type":"ping"}',
      '{"type":"ping","n":"1"}',
      '{"type":"ping","n":1,"extra":1}',
      '{"type":"input","seq":"x","t":1,"v":[1]}',
      '{"type":"input","seq":1,"t":1}',
      '{"type":"broadcast"}',
      "x".repeat(5000),
      JSON.stringify({ type: "event", seq: 1, t: 1, p: "y".repeat(5000) }),
    ];
    const serverTypes = [
      { type: "pong", n: 1 },
      { type: "room", room: "ABCD", tok: "t" },
      { type: "players", list: [] },
      { type: "joined", room: L.code, id: 1, name: "Ann", slot: 1, tok: "t" },
      { type: "reject", r: "room-locked" },
      { type: "notice", n: "kicked" },
    ];
    const screenTypes = [
      { type: "screen-create" },
      { type: "screen-rejoin", tok: L.tok },
      { type: "close-room", tok: L.tok },
      { type: "lock" },
      { type: "unlock" },
      { type: "kick", id: ann.pid },
      { type: "private", to: ann.pid, p: 1 },
      { type: "broadcast", p: 1 },
      { type: "echo", to: ann.pid, seq: 1 },
    ];
    const phoneTypes = [
      { type: "join", room: L.code, name: "Bob" },
      { type: "rejoin", room: L.code, tok: "nope" },
      { type: "leave" },
      { type: "input", seq: 1, t: 1, v: [1] },
      { type: "event", seq: 1, t: 1, p: 1 },
    ];
    const unlinkedOnly = [
      { type: "input", seq: 1, t: 1, v: [1] },
      { type: "event", seq: 1, t: 1, p: 1 },
      { type: "leave" },
    ];
    // Screen-only types a connection of kind none may not send (the first-message types are allowed).
    const noneScreenTypes = screenTypes.filter(
      (m) => !["screen-create", "screen-rejoin", "close-room"].includes(m.type),
    );

    const sendBad = (id: number) => {
      for (const text of badTexts) L.relay.message(id, text, false);
      L.relay.message(id, new Uint8Array([123, 125]), true);
      L.relay.message(id, new TextEncoder().encode("x".repeat(5000)), false);
    };
    const sendAll = (id: number, list: unknown[]) => list.forEach((m) => L.send(id, m));

    for (const id of [L.screen.id, ann.id, unlinked.id, rejected.id]) sendBad(id);
    sendAll(L.screen.id, [...serverTypes, ...phoneTypes]);
    sendAll(ann.id, [...serverTypes, ...screenTypes]);
    sendAll(unlinked.id, [...serverTypes, ...noneScreenTypes, ...unlinkedOnly]);
    sendAll(rejected.id, [...serverTypes, ...screenTypes, ...unlinkedOnly]);

    expect(snapshot()).toEqual(before);
    expect(L.logs).toEqual([]);

    // The lobby state is unchanged: Ann is still the only Player, the Room is open, relaying still works.
    const bob = L.connect();
    L.send(bob.id, { type: "join", room: L.code, name: "Bob" });
    expect(bob.out.sent[0]).toMatchObject({ type: "joined", slot: 2 });
    expect(L.screen.out.sent.at(-1)).toMatchObject({
      type: "players",
      list: [
        { id: ann.pid, name: "Ann", slot: 1, st: "connected" },
        { name: "Bob", slot: 2, st: "connected" },
      ],
    });
    L.send(ann.id, { type: "input", seq: 9, t: 1, v: [1] });
    expect(L.screen.out.sent.at(-1)).toEqual({ type: "input", seq: 9, t: 1, v: [1], from: ann.pid });
  });
});

describe("relay message order", () => {
  // Feature: lobby-sync, Property 29 (example test)
  it("delivers input and event to the screen in the order received, in the same call", () => {
    const L = lobbyOf(["Ann", "Bob"]);
    const [ann, bob] = [L.phones[0]!, L.phones[1]!];
    const start = L.screen.out.sent.length;
    const expected: unknown[] = [];
    for (let i = 0; i < 8; i += 1) {
      const who = i % 3 === 0 ? bob : ann;
      const msg =
        i % 2 === 0
          ? { type: "input", seq: i, t: i, v: [i] }
          : { type: "event", seq: i, t: i, p: { k: i } };
      L.send(who.id, msg);
      expected.push({ ...msg, from: who.pid });
      // No await in the relay path: the message is at the screen when the call returns.
      expect(L.screen.out.sent.length).toBe(start + i + 1);
    }
    expect(L.screen.out.sent.slice(start)).toEqual(expected);
  });

  // Feature: lobby-sync, Property 29 (example test)
  it("delivers private and broadcast to each recipient once and in the order sent", () => {
    const L = lobbyOf(["Ann", "Bob"]);
    const [ann, bob] = [L.phones[0]!, L.phones[1]!];
    const a0 = ann.out.sent.length;
    const b0 = bob.out.sent.length;
    L.send(L.screen.id, { type: "private", to: ann.pid, p: 1 });
    L.send(L.screen.id, { type: "broadcast", p: 2 });
    L.send(L.screen.id, { type: "private", to: bob.pid, p: 3 });
    L.send(L.screen.id, { type: "private", to: ann.pid, p: 4 });
    L.send(L.screen.id, { type: "broadcast", p: 5 });
    expect(payloads(ann.out, a0)).toEqual([1, 2, 4, 5]);
    expect(payloads(bob.out, b0)).toEqual([2, 3, 5]);
  });
});

describe("relay ping", () => {
  // Feature: lobby-sync, Property 28 (example test)
  it("answers a ping from none, phone and screen connections with the same n and nothing else", () => {
    const L = lobbyOf(["Ann"]);
    const ann = L.phones[0]!;
    const none = L.connect();
    const outlets = [L.screen.out, ann.out, none.out];
    const before = outlets.map((o) => o.sent.length);

    L.send(none.id, { type: "ping", n: 0 });
    L.send(ann.id, { type: "ping", n: 41 });
    L.send(L.screen.id, { type: "ping", n: 4096 });

    expect(none.out.sent.slice(before[2]!)).toEqual([{ type: "pong", n: 0 }]);
    expect(ann.out.sent.slice(before[1]!)).toEqual([{ type: "pong", n: 41 }]);
    expect(L.screen.out.sent.slice(before[0]!)).toEqual([{ type: "pong", n: 4096 }]);
    expect(outlets.every((o) => !o.closed)).toBe(true);

    // State is unchanged: the Player is still connected and relaying works.
    L.send(ann.id, { type: "input", seq: 1, t: 1, v: [1] });
    expect(L.screen.out.sent.at(-1)).toMatchObject({ type: "input", from: ann.pid });
  });

  // Feature: lobby-sync, Property 28 (example test)
  it("adds no join-limit entry for a ping, from a none or a phone connection", () => {
    const L = lobbyOf([]);
    const badJoin = (id: number) => L.send(id, { type: "join", room: L.code, name: "" });
    const lastReject = (o: Fake) => o.sent.at(-1)!["r"];

    // A none connection: 100 pings, then exactly 10 joins are allowed, the 11th is not.
    const none = L.connect();
    for (let i = 0; i < 100; i += 1) L.send(none.id, { type: "ping", n: i });
    for (let i = 0; i < 10; i += 1) {
      badJoin(none.id);
      expect(lastReject(none.out)).toBe("bad-name");
    }
    badJoin(none.id);
    expect(lastReject(none.out)).toBe("too-many-tries");

    // A phone connection with one earlier try: pings add nothing, so 9 more joins are allowed.
    const phone = L.connect();
    badJoin(phone.id);
    for (let i = 0; i < 100; i += 1) L.send(phone.id, { type: "ping", n: i });
    for (let i = 0; i < 9; i += 1) {
      badJoin(phone.id);
      expect(lastReject(phone.out)).toBe("bad-name");
    }
    badJoin(phone.id);
    expect(lastReject(phone.out)).toBe("too-many-tries");
  });
});

describe("relay heartbeat and notice order", () => {
  function counted() {
    const pings: number[] = [];
    const terminated: number[] = [];
    const L = lobbyOf(["Ann"], {
      ping: (c) => pings.push(c),
      terminate: (c) => terminated.push(c),
    });
    return { ...L, pings, terminated };
  }

  // Feature: lobby-sync, Property 28 (example test)
  it("terminates a connection on the third round after 2 missed pongs", () => {
    const { relay, screen, phones, pings, terminated } = counted();
    const ann = phones[0]!;
    relay.heartbeat();
    relay.heartbeat();
    expect(pings.filter((c) => c === ann.id)).toHaveLength(2);
    expect(terminated).toEqual([]);
    relay.heartbeat();
    expect(terminated.sort()).toEqual([screen.id, ann.id].sort());
    expect(pings.filter((c) => c === ann.id)).toHaveLength(2);
  });

  // Feature: lobby-sync, Property 28 (example test)
  it("counts only consecutive missed pongs: a pong in between restarts the count", () => {
    const { relay, screen, phones, terminated } = counted();
    const ann = phones[0]!;
    relay.heartbeat();
    relay.heartbeat();
    relay.pong(ann.id); // Ann answers, the screen does not
    relay.heartbeat();
    relay.heartbeat();
    // The fake terminate does not end the connection, so the screen is listed again on round 4.
    expect([...new Set(terminated)]).toEqual([screen.id]);
    relay.pong(ann.id);
    relay.heartbeat();
    relay.heartbeat();
    expect(terminated).not.toContain(ann.id);
  });

  // Feature: lobby-sync, Property 28 (example test)
  it("ignores messages from a terminated connection and drops its Player on the close event", () => {
    const { relay, screen, phones, terminated } = counted();
    const ann = phones[0]!;
    relay.heartbeat();
    relay.heartbeat();
    relay.pong(screen.id);
    relay.heartbeat();
    expect(terminated).toEqual([ann.id]);

    const before = screen.out.sent.length;
    const annBefore = ann.out.sent.length;
    relay.message(ann.id, JSON.stringify({ type: "input", seq: 1, t: 1, v: [1] }), false);
    relay.message(ann.id, JSON.stringify({ type: "ping", n: 1 }), false);
    expect(screen.out.sent.length).toBe(before);
    expect(ann.out.sent.length).toBe(annBefore);

    relay.closed(ann.id);
    expect(screen.out.sent.at(-1)).toMatchObject({ type: "players", list: [{ name: "Ann", st: "dropped" }] });
  });

  // Feature: lobby-sync, Property 28 (example test)
  it("sends the notice before the close for kick, room-closed and replaced", () => {
    // kick
    const k = lobbyOf(["Ann"]);
    const ann = k.phones[0]!;
    const sentBeforeKick = ann.out.sent.length;
    k.send(k.screen.id, { type: "kick", id: ann.pid });
    expect(ann.out.sent.slice(sentBeforeKick)).toEqual([{ type: "notice", n: "kicked" }]);
    expect(ann.out.sentAtClose).toBe(sentBeforeKick + 1);

    // room-closed from a tick after the screen was away for the Grace_Period
    const t = lobbyOf(["Ann"]);
    const bob = t.phones[0]!;
    t.relay.closed(t.screen.id);
    const sentBeforeTick = bob.out.sent.length;
    t.setTime(1000 + 120_000);
    t.relay.tick();
    expect(bob.out.sent.slice(sentBeforeTick)).toEqual([{ type: "notice", n: "room-closed" }]);
    expect(bob.out.sentAtClose).toBe(sentBeforeTick + 1);

    // replaced for a screen taken over by another connection
    const r = lobbyOf([]);
    const second = r.connect();
    const sentBeforeReplace = r.screen.out.sent.length;
    r.send(second.id, { type: "screen-rejoin", tok: r.tok });
    expect(r.screen.out.sent.slice(sentBeforeReplace)).toEqual([{ type: "notice", n: "replaced" }]);
    expect(r.screen.out.sentAtClose).toBe(sentBeforeReplace + 1);
  });
});

describe("relay screen replace and list order", () => {
  // Feature: lobby-sync, Property 44 (example test)
  it("gives the screen `players` before the next input after any change to the Player list", () => {
    type Lobby = ReturnType<typeof lobbyOf> & { mark: number };
    const cases: [string, (L: Lobby) => void][] = [
      [
        "join",
        (L) => {
          const cy = L.connect();
          L.send(cy.id, { type: "join", room: L.code, name: "Cy" });
        },
      ],
      ["leave", (L) => L.send(L.phones[0]!.id, { type: "leave" })],
      ["kick", (L) => L.send(L.screen.id, { type: "kick", id: L.phones[0]!.pid })],
      ["drop", (L) => L.relay.closed(L.phones[0]!.id)],
      [
        "expiry",
        (L) => {
          // The drop sends its own list first; the test only looks at what follows the expiry.
          L.relay.closed(L.phones[0]!.id);
          L.mark = L.screen.out.sent.length;
          L.setTime(1000 + 120_000);
          L.relay.tick();
        },
      ],
    ];
    for (const [label, change] of cases) {
      const L = Object.assign(lobbyOf(["Ann", "Bob"]), { mark: -1 });
      const bob = L.phones[1]!;
      const start = L.screen.out.sent.length;
      change(L);
      L.send(bob.id, { type: "input", seq: 1, t: 1, v: [1] });
      const got = L.screen.out.sent.slice(L.mark >= 0 ? L.mark : start).map((m) => m["type"]);
      expect(got, label).toEqual(["players", "input"]);
    }
  });

  // Feature: lobby-sync, Property 44 (example test)
  it("replaces an open screen with room + players, replaced + close, and no away or back notice", () => {
    const L = lobbyOf(["Ann", "Bob"]);
    const [ann, bob] = [L.phones[0]!, L.phones[1]!];
    const oldCount = L.screen.out.sent.length;
    const phoneCounts = [ann.out.sent.length, bob.out.sent.length];

    const next = L.connect();
    L.send(next.id, { type: "screen-rejoin", tok: L.tok });

    expect(next.out.sent).toHaveLength(2);
    expect(next.out.sent[0]).toMatchObject({ type: "room", room: L.code, tok: L.tok });
    expect(next.out.sent[1]).toMatchObject({
      type: "players",
      list: [
        { name: "Ann", st: "connected" },
        { name: "Bob", st: "connected" },
      ],
    });
    expect(L.screen.out.sent.slice(oldCount)).toEqual([{ type: "notice", n: "replaced" }]);
    expect(L.screen.out.closed).toBe(true);
    expect(ann.out.sent).toHaveLength(phoneCounts[0]!);
    expect(bob.out.sent).toHaveLength(phoneCounts[1]!);

    // The old socket's close event, then a tick long after the Grace_Period: still no notice,
    // and the Room is not closed.
    L.relay.closed(L.screen.id);
    L.setTime(1000 + 10 * 120_000);
    L.relay.tick();
    expect(ann.out.sent).toHaveLength(phoneCounts[0]!);
    expect(bob.out.sent).toHaveLength(phoneCounts[1]!);
    expect(ann.out.closed).toBe(false);
    expect(L.screen.out.sent.slice(oldCount)).toEqual([{ type: "notice", n: "replaced" }]);

    // Input now reaches the new screen only.
    L.send(ann.id, { type: "input", seq: 1, t: 1, v: [1] });
    expect(next.out.sent.at(-1)).toEqual({ type: "input", seq: 1, t: 1, v: [1], from: ann.pid });
    expect(L.screen.out.sent).toHaveLength(oldCount + 1);
  });
});
