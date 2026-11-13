// Integration tests: joining, the player list, name and room rejections, lock,
// rejoin while locked, and kick. They run the real server on a free port with
// Phantoms and a fake screen (Requirements 16.7, 16.8).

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

/** Start a server and a screen with a created Room; return the Room_Code. */
async function openRoom(): Promise<{ server: TestServer; screen: FakeScreen; code: string }> {
  const server = await startTestServer();
  const screen = await connectFakeScreen(server.url);
  screen.create();
  await screen.waitFor((s) => s.room !== null);
  const code = screen.room?.room;
  if (code === undefined) throw new Error("no room code");
  return { server, screen, code };
}

describe("join", () => {
  it("adds a Player to the Room and shows it in the player list", TEST, async () => {
    const { server, screen, code } = await openRoom();
    expect(screen.players).toEqual([]); // 4.7: empty list on creation

    const a = makePhantom(server);
    a.join(code, "  Ann  ");
    await a.waitFor((p) => p.status === "connected");
    expect(a.name).toBe("Ann"); // 3.5: trimmed
    expect(a.slot).toBe(1);
    expect(a.id).not.toBeNull();
    expect(a.token).not.toBeNull();

    const b = makePhantom(server);
    b.join(code.toLowerCase(), "Bob"); // 3.2: case-insensitive code
    await b.waitFor((p) => p.status === "connected");
    expect(b.slot).toBe(2);

    await screen.waitFor((s) => s.players?.length === 2);
    expect(screen.players).toEqual([
      { id: a.id, name: "Ann", slot: 1, st: "connected" },
      { id: b.id, name: "Bob", slot: 2, st: "connected" },
    ]);
    // 4.2: no token in the list
    expect(JSON.stringify(screen.players)).not.toContain(a.token ?? "?");
  });

  it('rejects an empty name with "bad name" and lets the same Phantom try again', TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "   ");
    await a.waitFor((p) => p.rejects.length === 1);
    expect(a.rejects).toEqual(["bad-name"]);
    expect(a.token).toBeNull();
    expect(screen.players).toEqual([]); // 3.20: no state change

    a.join(code, "Ann"); // the connection stayed open
    await a.waitFor((p) => p.status === "connected");
    await screen.waitFor((s) => s.players?.length === 1);
  });

  it('rejects a name over 16 characters with "bad name"', TEST, async () => {
    const { server, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "A".repeat(17));
    await a.waitFor((p) => p.rejects.length === 1);
    expect(a.rejects).toEqual(["bad-name"]);
  });

  it('rejects a name used by another Player, ignoring case, with "name taken"', TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");

    const b = makePhantom(server);
    b.join(code, "aNN");
    await b.waitFor((p) => p.rejects.length === 1);
    expect(b.rejects).toEqual(["name-taken"]);
    expect(b.id).toBeNull();
    expect(b.token).toBeNull();
    expect(screen.players?.length).toBe(1);
  });

  it('rejects an unknown Room_Code with "no such room"', TEST, async () => {
    const { server } = await openRoom();
    const a = makePhantom(server);
    a.join("ZZZZ", "Ann");
    await a.waitFor((p) => p.rejects.length === 1);
    expect(a.rejects).toEqual(["no-such-room"]);
  });
});

describe("lock", () => {
  it('rejects a join with "room locked" while a rejoin still works', TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");
    const id = a.id;
    const slot = a.slot;
    const tok = a.token;

    screen.lock();
    // A join sent after the lock request is handled in order, so it sees the lock.
    const late = makePhantom(server);
    late.join(code, "Late");
    await late.waitFor((p) => p.rejects.length === 1);
    expect(late.rejects).toEqual(["room-locked"]);
    expect(screen.players?.length).toBe(1);

    // Lose the connection of Ann, wait until the screen sees her as dropped,
    // then come back while the Room is still locked (10.3).
    a.goOffline();
    await screen.waitFor((s) => s.players?.[0]?.st === "dropped");
    a.goOnline();
    await a.waitFor((p) => p.status === "connected");
    expect(a.id).toBe(id);
    expect(a.slot).toBe(slot);
    expect(a.name).toBe("Ann");
    expect(a.token).toBe(tok);
    await screen.waitFor((s) => s.players?.[0]?.st === "connected");

    // After unlock a new Player can join again.
    screen.unlock();
    const b = makePhantom(server);
    b.join(code, "Bob");
    await b.waitFor((p) => p.status === "connected");
    expect(b.slot).toBe(2);
  });
});

describe("kick", () => {
  it('sends "kicked" to the Phantom, removes it from the list and frees the name', TEST, async () => {
    const { server, screen, code } = await openRoom();
    const a = makePhantom(server);
    a.join(code, "Ann");
    await a.waitFor((p) => p.status === "connected");
    const id = a.id;
    if (id === null) throw new Error("no id");
    await screen.waitFor((s) => s.players?.length === 1);

    screen.kick(id);
    await a.waitFor((p) => p.status === "ended");
    expect(a.notices).toContain("kicked");
    expect(a.token).toBeNull(); // 5.5: the stored token is deleted
    await screen.waitFor((s) => s.players?.length === 0);

    // The name and Slot are free again.
    const b = makePhantom(server);
    b.join(code, "Ann");
    await b.waitFor((p) => p.status === "connected");
    expect(b.slot).toBe(1);
  });

  it("closes the connection of the kicked Player after the notice", TEST, async () => {
    const { server, screen, code } = await openRoom();

    // A raw socket sees the order of events: notice first, then close.
    const ws = new WebSocket(server.url);
    track({ close: () => ws.terminate() });
    const received: Msg[] = [];
    let closed = false;
    ws.on("error", () => {});
    ws.on("close", () => {
      closed = true;
    });
    ws.on("message", (data) => {
      const res = checkMessage(data.toString("utf8"));
      if (res.ok) received.push(res.msg);
    });
    await new Promise<void>((resolve, reject) => {
      ws.once("open", () => resolve());
      ws.once("error", reject);
    });
    ws.send(encode({ type: "join", room: code, name: "Ann" }));
    await screen.waitFor((s) => s.players?.length === 1);
    const id = screen.players?.[0]?.id;
    if (id === undefined) throw new Error("no id");

    screen.kick(id);
    await screen.waitFor((s) => s.players?.length === 0);
    await new Promise<void>((resolve, reject) => {
      const start = Date.now();
      const poll = setInterval(() => {
        if (closed) {
          clearInterval(poll);
          resolve();
        } else if (Date.now() - start > 2000) {
          clearInterval(poll);
          reject(new Error("connection was not closed after kick"));
        }
      }, 10);
    });
    const types = received.map((m) => (m.type === "notice" ? `notice:${m.n}` : m.type));
    expect(types).toEqual(["joined", "notice:kicked"]);
  });
});
