// Integration tests: a Phantom that loses its connection and rejoins, the
// Grace_Period running out, a screen that reconnects, and a screen that stays
// away too long. They run the real server on a free port with a manual clock
// (Requirements 16.7, 16.8).

import { describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { checkMessage } from "../kit/sync/check.ts";
import { encode } from "../kit/sync/messages.ts";
import type { Msg } from "../kit/sync/messages.ts";
import { connectFakeScreen } from "./helpers/fake-screen.ts";
import type { FakeScreen } from "./helpers/fake-screen.ts";
import { makePhantom, startTestServer, track } from "./helpers/test-server.ts";
import type { TestServer } from "./helpers/test-server.ts";

const TEST = { timeout: 10_000 };
const GRACE_MS = 120_000;

/** Start a server and a screen with a created Room; return the Room_Code and the screen token. */
async function openRoom(): Promise<{ server: TestServer; screen: FakeScreen; code: string; tok: string }> {
  const server = await startTestServer();
  const screen = await connectFakeScreen(server.url);
  screen.create();
  await screen.waitFor((s) => s.room !== null);
  const room = screen.room;
  if (room === null) throw new Error("no room reply");
  return { server, screen, code: room.room, tok: room.tok };
}

/** Send one message on a raw socket and resolve with the first `reject` or `joined` reply. */
async function rawRejoin(server: TestServer, room: string, tok: string): Promise<Msg> {
  const ws = new WebSocket(server.url);
  track({ close: () => ws.terminate() });
  ws.on("error", () => {});
  const reply = new Promise<Msg>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("no reply to rejoin")), 2000);
    ws.on("message", (data) => {
      const res = checkMessage(data.toString("utf8"));
      if (res.ok && (res.msg.type === "reject" || res.msg.type === "joined")) {
        clearTimeout(timer);
        resolve(res.msg);
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
  ws.send(encode({ type: "rejoin", room, tok }));
  return reply;
}

describe("phone rejoin", () => {
  it("restores the same id, name and Slot after a drop", TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");
    const b = makePhantom(server);
    b.join(code, "Bob");
    await b.waitFor((p) => p.status === "connected");
    const id = a.id;
    const slot = a.slot;
    const tok = a.token;
    expect(slot).toBe(1);

    a.goOffline();
    await screen.waitFor((s) => s.players?.find((p) => p.name === "Ann")?.st === "dropped");
    expect(screen.players?.find((p) => p.name === "Bob")?.st).toBe("connected");

    a.goOnline();
    await a.waitFor((p) => p.status === "connected");
    expect(a.id).toBe(id);
    expect(a.name).toBe("Ann");
    expect(a.slot).toBe(slot);
    expect(a.token).toBe(tok);
    await screen.waitFor((s) => s.players?.find((p) => p.name === "Ann")?.st === "connected");
    expect(screen.players).toEqual([
      { id, name: "Ann", slot: 1, st: "connected" },
      { id: b.id, name: "Bob", slot: 2, st: "connected" },
    ]);
  });

  it('answers "bad token" once the Grace_Period of 120 s has passed', TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");
    const tok = a.token;
    if (tok === null) throw new Error("no token");

    a.goOffline();
    await screen.waitFor((s) => s.players?.[0]?.st === "dropped");

    server.clock.advance(GRACE_MS);
    server.tickNow();
    await screen.waitFor((s) => s.players?.length === 0); // 12.1: the Player is gone

    const reply = await rawRejoin(server, code, tok);
    expect(reply).toEqual({ type: "reject", r: "bad-token" });

    // The Phantom itself gets the same answer and ends with its token deleted.
    a.goOnline();
    await a.waitFor((p) => p.status === "ended");
    expect(a.token).toBeNull();
  });

  it("still accepts a rejoin just before the Grace_Period ends", TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");
    const id = a.id;

    a.goOffline();
    await screen.waitFor((s) => s.players?.[0]?.st === "dropped");

    server.clock.advance(GRACE_MS - 1);
    server.tickNow();
    expect(screen.players?.length).toBe(1);

    a.goOnline();
    await a.waitFor((p) => p.status === "connected");
    expect(a.id).toBe(id);
  });
});

describe("screen rejoin", () => {
  it('keeps the same Room and tells phones "screen-away" then "screen-back"', TEST, async () => {
    const { server, screen, code, tok } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");
    const id = a.id;

    screen.drop();
    await a.waitFor((p) => p.status === "screen-away");
    expect(a.notices).toEqual(["screen-away"]);

    const back = await connectFakeScreen(server.url);
    back.rejoin(tok);
    await back.waitFor((s) => s.room !== null);
    expect(back.room?.room).toBe(code); // 11.3: same Room
    expect(back.room?.tok).toBe(tok);
    await back.waitFor((s) => s.players?.length === 1);
    expect(back.players).toEqual([{ id, name: "Ann", slot: 1, st: "connected" }]);

    await a.waitFor((p) => p.status === "connected");
    expect(a.notices).toEqual(["screen-away", "screen-back"]); // 11.5
    expect(a.id).toBe(id);
  });

  it('closes the Room with "room-closed" when the screen stays away for 120 s', TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");

    screen.drop();
    await a.waitFor((p) => p.status === "screen-away");

    server.clock.advance(GRACE_MS);
    server.tickNow();
    await a.waitFor((p) => p.status === "ended");
    expect(a.notices).toEqual(["screen-away", "room-closed"]); // 12.3
    expect(a.token).toBeNull();

    // The Room_Code is free: nobody can join it any more.
    const late = makePhantom(server);
    late.join(code, "Late");
    await late.waitFor((p) => p.rejects.length === 1);
    expect(late.rejects).toEqual(["no-such-room"]);
  });
});
