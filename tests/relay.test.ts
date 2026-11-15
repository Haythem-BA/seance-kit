// Integration tests: the message relay. Private and broadcast messages reach
// only their targets, an Echo reaches its sender and produces a Delay_Sample,
// and input and event messages arrive with the sender id set by the server.
// They run the real server with Phantoms and a fake screen (Requirements
// 16.7, 16.8).

import { describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { checkMessage } from "../kit/sync/check.ts";
import { encode } from "../kit/sync/messages.ts";
import type { Json, Msg } from "../kit/sync/messages.ts";
import type { Phantom } from "../kit/phantoms/phantom.ts";
import { connectFakeScreen } from "./helpers/fake-screen.ts";
import type { FakeScreen } from "./helpers/fake-screen.ts";
import { makePhantom, startTestServer, track } from "./helpers/test-server.ts";
import type { TestServer } from "./helpers/test-server.ts";

const TEST = { timeout: 10_000 };

/** Start a server and a screen with a created Room. */
async function openRoom(): Promise<{ server: TestServer; screen: FakeScreen; code: string }> {
  const server = await startTestServer();
  const screen = await connectFakeScreen(server.url);
  screen.create();
  await screen.waitFor((s) => s.room !== null);
  const code = screen.room?.room;
  if (code === undefined) throw new Error("no room code");
  return { server, screen, code };
}

/** Join `names.length` Phantoms and wait until the screen lists them all as connected. */
async function joinPhantoms(
  server: TestServer,
  screen: FakeScreen,
  code: string,
  names: string[],
): Promise<Phantom[]> {
  const phantoms = names.map(() => makePhantom(server));
  for (const [i, ph] of phantoms.entries()) {
    ph.join(code, names[i] ?? "?");
    await ph.waitFor((p) => p.status === "connected");
  }
  await screen.waitFor((s) => s.players?.length === names.length);
  return phantoms;
}

function idOf(ph: Phantom): number {
  if (ph.id === null) throw new Error("Phantom has no id");
  return ph.id;
}

/** A raw phone connection that can send a `from` field a Phantom never sends. */
type RawPhone = { id: number; send: (msg: Msg) => void; received: Msg[] };

async function joinRaw(server: TestServer, screen: FakeScreen, code: string, name: string): Promise<RawPhone> {
  const ws = new WebSocket(server.url);
  track({ close: () => ws.terminate() });
  const received: Msg[] = [];
  ws.on("error", () => {});
  ws.on("message", (data) => {
    const res = checkMessage(data.toString("utf8"));
    if (res.ok) received.push(res.msg);
  });
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
  ws.send(encode({ type: "join", room: code, name }));
  await screen.waitFor((s) => s.players?.some((p) => p.name === name) === true);
  const id = screen.players?.find((p) => p.name === name)?.id;
  if (id === undefined) throw new Error("no id");
  return { id, send: (msg) => ws.send(encode(msg)), received };
}

describe("private message", () => {
  it("reaches only the addressed Phantom, with the payload unchanged", TEST, async () => {
    // Feature: lobby-sync, Property 27 (example test)
    const { server, screen, code } = await openRoom();
    const [a, b, c] = await joinPhantoms(server, screen, code, ["Ann", "Bob", "Cy"]);
    if (a === undefined || b === undefined || c === undefined) throw new Error("missing Phantom");

    const clue = { clue: "initial", nested: { letters: ["G", "H"], n: 3 }, ok: true };
    screen.sendPrivate(idOf(b), clue);
    // Both messages go through one screen connection, so the server relays the
    // private message first. A wrong recipient would have it before the marker.
    screen.broadcast("marker");

    await b.waitFor((p) => p.broadcasts.length === 1);
    await a.waitFor((p) => p.broadcasts.length === 1);
    await c.waitFor((p) => p.broadcasts.length === 1);

    expect(b.privates).toEqual([clue]);
    expect(a.privates).toEqual([]);
    expect(c.privates).toEqual([]);
  });

  it('gets a "no such player" notice for an unknown id and "player away" for a dropped Phantom', TEST, async () => {
    const { server, screen, code } = await openRoom();
    const [a, b] = await joinPhantoms(server, screen, code, ["Ann", "Bob"]);
    if (a === undefined || b === undefined) throw new Error("missing Phantom");

    screen.sendPrivate(9999, "x");
    await screen.waitFor((s) => s.of("notice").some((n) => n.n === "no-such-player" && n.id === 9999));

    a.goOffline();
    await screen.waitFor((s) => s.players?.find((p) => p.id === a.id)?.st === "dropped");
    screen.sendPrivate(idOf(a), "x");
    await screen.waitFor((s) => s.of("notice").some((n) => n.n === "player-away" && n.id === a.id));

    // Nothing reached anyone, and nothing is delivered after the rejoin (9.6).
    a.goOnline();
    await a.waitFor((p) => p.status === "connected");
    screen.broadcast("marker");
    await a.waitFor((p) => p.broadcasts.length === 1);
    await b.waitFor((p) => p.broadcasts.length === 1);
    expect(a.privates).toEqual([]);
    expect(b.privates).toEqual([]);
  });
});

describe("broadcast message", () => {
  it("reaches every connected Phantom once and skips a dropped one", TEST, async () => {
    const { server, screen, code } = await openRoom();
    const [a, b, c] = await joinPhantoms(server, screen, code, ["Ann", "Bob", "Cy"]);
    if (a === undefined || b === undefined || c === undefined) throw new Error("missing Phantom");

    c.goOffline();
    await screen.waitFor((s) => s.players?.find((p) => p.id === c.id)?.st === "dropped");

    const payload = { text: "the candle burns", n: [1, 2, 3] };
    screen.broadcast(payload);
    screen.broadcast("second");
    await a.waitFor((p) => p.broadcasts.length === 2);
    await b.waitFor((p) => p.broadcasts.length === 2);

    // 9.8: order kept, 9.7: payload unchanged, 9.1: once each.
    expect(a.broadcasts).toEqual([payload, "second"]);
    expect(b.broadcasts).toEqual([payload, "second"]);
    // The screen is not a recipient of its own broadcast.
    expect(screen.of("broadcast")).toEqual([]);

    // The dropped Phantom gets nothing it missed after it comes back (9.6).
    c.goOnline();
    await c.waitFor((p) => p.status === "connected");
    screen.broadcast("after");
    await c.waitFor((p) => p.broadcasts.length === 1);
    await a.waitFor((p) => p.broadcasts.length === 3);
    expect(c.broadcasts).toEqual(["after"]);
  });

  it("does not reach a Phantom in another Room", TEST, async () => {
    const { server, screen, code } = await openRoom();
    const [a] = await joinPhantoms(server, screen, code, ["Ann"]);
    if (a === undefined) throw new Error("missing Phantom");

    const otherScreen = await connectFakeScreen(server.url);
    otherScreen.create();
    await otherScreen.waitFor((s) => s.room !== null);
    const other = makePhantom(server);
    other.join(otherScreen.room?.room ?? "", "Zed");
    await other.waitFor((p) => p.status === "connected");

    screen.broadcast("only room one");
    await a.waitFor((p) => p.broadcasts.length === 1);
    otherScreen.broadcast("only room two");
    await other.waitFor((p) => p.broadcasts.length === 1);

    expect(a.broadcasts).toEqual(["only room one"]);
    expect(other.broadcasts).toEqual(["only room two"]);
  });
});

describe("echo", () => {
  it("reaches the sender, produces a Delay_Sample, and rides on a later input", TEST, async () => {
    const { server, screen, code } = await openRoom();
    const [a, b] = await joinPhantoms(server, screen, code, ["Ann", "Bob"]);
    if (a === undefined || b === undefined) throw new Error("missing Phantom");
    const aId = idOf(a);

    a.setInput([0.5, -0.5]);
    b.setInput([1, 1]);
    await screen.waitFor((s) => s.of("input").some((m) => m.from === aId));
    const first = screen.of("input").find((m) => m.from === aId);
    if (first === undefined) throw new Error("no input from Ann");

    // 13.1: the screen echoes the seq it received.
    screen.echo(aId, first.seq);
    await a.waitFor((p) => p.samples.length === 1);
    const sample = a.samples[0];
    expect(sample).toBeDefined();
    expect(Number.isFinite(sample)).toBe(true);
    expect(sample ?? -1).toBeGreaterThanOrEqual(0);
    expect(b.samples).toEqual([]); // 13.2: only the target gets the Echo

    // 13.5: the sample is reported in a later Input_Message.
    a.setInput([0.25, 0.25]);
    await screen.waitFor((s) =>
      s.of("input").some((m) => m.from === aId && m.seq > first.seq && m.d !== undefined),
    );
    const carrier = screen.of("input").find((m) => m.from === aId && m.d !== undefined);
    expect(carrier?.d).toEqual([sample]);
  });
});

describe("input and event", () => {
  it("arrive at the screen with the sender's Player_Id as `from`", TEST, async () => {
    const { server, screen, code } = await openRoom();
    const [a, b] = await joinPhantoms(server, screen, code, ["Ann", "Bob"]);
    if (a === undefined || b === undefined) throw new Error("missing Phantom");

    a.setInput([3, 4]);
    await screen.waitFor((s) => s.of("input").some((m) => m.from === a.id));
    const input = screen.of("input").find((m) => m.from === a.id);
    expect(input?.v).toEqual([3, 4]);
    expect(input?.seq).toBe(1);

    // 8.2, 8.3, 8.5: events arrive in order, unmerged, payload unchanged.
    const payloads: Json[] = [{ tap: 1 }, { vote: "Cy" }, "plain"];
    for (const p of payloads) expect(b.sendEvent(p)).toBe("sent");
    await screen.waitFor((s) => s.of("event").filter((m) => m.from === b.id).length === 3);
    const events = screen.of("event").filter((m) => m.from === b.id);
    expect(events.map((m) => m.p)).toEqual(payloads);
    expect(events.map((m) => m.seq)).toEqual([1, 2, 3]);
  });

  it("replace any `from` the client supplies", TEST, async () => {
    // Feature: lobby-sync, Property 26 (example, end to end)
    const { server, screen, code } = await openRoom();
    const [victim] = await joinPhantoms(server, screen, code, ["Victim"]);
    if (victim === undefined) throw new Error("missing Phantom");
    const liar = await joinRaw(server, screen, code, "Liar");
    expect(liar.id).not.toBe(victim.id);

    // The liar names the victim, then a huge id, in input and event messages.
    liar.send({ type: "input", seq: 1, t: 1, v: [7], from: idOf(victim) });
    liar.send({ type: "event", seq: 1, t: 2, p: { x: 1 }, from: 2 ** 40 });
    liar.send({ type: "event", seq: 2, t: 3, p: { x: 2 }, from: idOf(victim) });
    await screen.waitFor((s) => s.of("event").length === 2);

    const inputs = screen.of("input");
    const events = screen.of("event");
    expect(inputs).toEqual([{ type: "input", seq: 1, t: 1, v: [7], from: liar.id }]);
    expect(events).toEqual([
      { type: "event", seq: 1, t: 2, p: { x: 1 }, from: liar.id },
      { type: "event", seq: 2, t: 3, p: { x: 2 }, from: liar.id },
    ]);
    // Nobody else got a copy: the liar's socket saw only its own join reply.
    expect(liar.received.map((m) => m.type)).toEqual(["joined"]);
    expect(victim.privates).toEqual([]);
    expect(victim.broadcasts).toEqual([]);
  });
});
