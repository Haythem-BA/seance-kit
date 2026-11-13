import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validMessageOfType } from "../kit/sync/test-arbitraries.ts";
import { createRelay } from "./relay.ts";
import type { Outlet, RelayDeps } from "./relay.ts";

type Fake = Outlet & { sent: Record<string, unknown>[]; closed: boolean };

function fake(): Fake {
  const f: Fake = {
    sent: [],
    closed: false,
    send(text) {
      f.sent.push(JSON.parse(text));
    },
    close() {
      f.closed = true;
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
