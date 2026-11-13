import { describe, expect, it } from "vitest";
import { encode } from "./messages.ts";
import type { Msg } from "./messages.ts";
import { createPhoneLink } from "./phone-link.ts";
import type { LinkEvent, SocketLike } from "./phone-link.ts";

type FakeSocket = SocketLike & { sent: string[]; closed: boolean };

function setup() {
  const sockets: FakeSocket[] = [];
  const tokens = new Map<string, string>();
  const loopFns: (() => void)[] = [];
  let clock = 0;
  const link = createPhoneLink({
    url: "ws://test/ws",
    openSocket: () => {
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
    setTimer: () => () => {},
    scheduler: {
      every(_ms, fn) {
        loopFns.push(fn);
        return () => {};
      },
    },
    onWake: () => () => {},
    tokens: {
      get: (room) => tokens.get(room) ?? null,
      set: (room, tok) => void tokens.set(room, tok),
      delete: (room) => void tokens.delete(room),
    },
  });
  const events: LinkEvent[] = [];
  link.on((ev) => events.push(ev));
  return {
    link,
    sockets,
    tokens,
    events,
    setClock: (t: number) => void (clock = t),
    tick: () => loopFns.forEach((fn) => fn()),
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
