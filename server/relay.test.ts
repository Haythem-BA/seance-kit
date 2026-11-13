import { describe, expect, it } from "vitest";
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
