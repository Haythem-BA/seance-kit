import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { startServer } from "./start-server.ts";
import type { RunningServer } from "./start-server.ts";

let server: RunningServer | null = null;
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await server?.close();
  server = null;
});

function connect(port: number, path = "/ws"): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    sockets.push(ws);
    ws.once("open", () => resolve(ws));
    ws.once("error", reject);
  });
}

function nextMessage(ws: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    ws.once("message", (data) => resolve(JSON.parse(String(data))));
  });
}

describe("startServer", () => {
  it("listens on a free port and answers 404 when staticDir is null", async () => {
    server = await startServer({ port: 0, publicUrl: null });
    expect(server.port).toBeGreaterThan(0);
    const res = await fetch(`http://127.0.0.1:${server.port}/`);
    expect(res.status).toBe(404);
  });

  it("relays a ping to a pong on /ws and creates a room", async () => {
    server = await startServer({ port: 0, publicUrl: "https://example.test" });
    const ws = await connect(server.port);
    const pong = nextMessage(ws);
    ws.send(JSON.stringify({ type: "ping", n: 7 }));
    expect(await pong).toEqual({ type: "pong", n: 7 });

    const room = nextMessage(ws);
    ws.send(JSON.stringify({ type: "screen-create" }));
    const msg = await room;
    expect(msg.type).toBe("room");
    expect(msg.base).toBe("https://example.test");
  });

  it("refuses upgrades on other paths", async () => {
    server = await startServer({ port: 0, publicUrl: null });
    await expect(connect(server.port, "/other")).rejects.toThrow();
  });

  it("tickNow expires a dropped screen's room with a manual clock", async () => {
    let t = 0;
    server = await startServer({ port: 0, publicUrl: null, now: () => t });
    const screen = await connect(server.port);
    const created = nextMessage(screen);
    screen.send(JSON.stringify({ type: "screen-create" }));
    const room = await created;

    const phone = await connect(server.port);
    const joined = nextMessage(phone);
    phone.send(JSON.stringify({ type: "join", room: room.room, name: "Ann" }));
    expect((await joined).type).toBe("joined");

    const notices: unknown[] = [];
    phone.on("message", (data) => notices.push(JSON.parse(String(data)).n));
    const phoneClosed = new Promise<void>((resolve) => phone.once("close", () => resolve()));
    screen.terminate();
    await new Promise((r) => setTimeout(r, 100)); // let the server see the screen's close
    t = 120_000;
    server.tickNow();
    await phoneClosed;
    expect(notices).toEqual(["screen-away", "room-closed"]);
  });

  it("close() resolves with sockets open and is repeatable", async () => {
    server = await startServer({ port: 0, publicUrl: null });
    await connect(server.port);
    await server.close();
    await server.close();
  });
});
