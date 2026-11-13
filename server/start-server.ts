// Wires the relay to real sockets: one node:http server, one WebSocketServer on
// /ws, a static handler (or 404), the heartbeat timer and the lobby tick timer.
// Used by main.ts (task 8.10) and by the integration tests.

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer } from "ws";
import type { RawData, WebSocket } from "ws";
import { GRACE_MS } from "../kit/lobby/lobby.ts";
import type { ConnId, Ms } from "../kit/sync/messages.ts";
import { createRelay } from "./relay.ts";
import { serveStatic } from "./static-files.ts";

export type ServerOptions = {
  port: number; // 0 = pick a free port (tests)
  publicUrl: string | null; // already checked by parsePublicUrl
  staticDir?: string | null; // "dist" in production; null in dev and tests
  now?: () => Ms; // default: performance.now
  random?: (n: number) => Uint8Array; // default: crypto.getRandomValues(new Uint8Array(n))
  graceMs?: Ms; // default: GRACE_MS (120 000)
  pingMs?: Ms; // default: 5000
  tickMs?: Ms; // default: 1000
};

export type RunningServer = {
  port: number; // the real port, also when 0 was passed
  tickNow(): void; // test hook: run lobby tick() at once
  close(): Promise<void>; // terminate sockets, clear timers, close http
};

const MAX_PAYLOAD_BYTES = 65_536;
const DEFAULT_PING_MS = 5000;
const DEFAULT_TICK_MS = 1000;

function noop(): void {}

/** Turn a ws payload into one Uint8Array (the relay decodes text itself). */
function toBytes(data: RawData): Uint8Array {
  if (Array.isArray(data)) return Buffer.concat(data);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return data;
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const now = opts.now ?? (() => performance.now());
  const random = opts.random ?? ((n: number) => crypto.getRandomValues(new Uint8Array(n)));
  const staticDir = opts.staticDir ?? null;

  const sockets = new Map<ConnId, WebSocket>();

  const relay = createRelay({
    now,
    random,
    base: opts.publicUrl,
    graceMs: opts.graceMs ?? GRACE_MS,
    ping: (conn) => {
      sockets.get(conn)?.ping(undefined, undefined, noop);
    },
    terminate: (conn) => {
      sockets.get(conn)?.terminate();
    },
  });

  const server = createServer((req, res) => {
    if (staticDir === null) {
      const body = "Not Found\n";
      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
        "X-Content-Type-Options": "nosniff",
      });
      res.end(body);
      return;
    }
    serveStatic(staticDir, req, res);
  });

  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_PAYLOAD_BYTES });

  wss.on("connection", (ws) => {
    const conn = relay.open({
      send: (text) => ws.send(text, noop),
      close: () => ws.close(),
    });
    sockets.set(conn, ws);

    ws.on("message", (data, isBinary) => relay.message(conn, toBytes(data), isBinary));
    ws.on("pong", () => relay.pong(conn));
    // An error is always followed by "close"; the listener only stops it from crashing the process.
    ws.on("error", noop);
    ws.on("close", () => {
      sockets.delete(conn);
      relay.closed(conn);
    });
  });

  // A throw inside a timer would end the process, so each round is guarded.
  const guarded = (fn: () => void) => () => {
    try {
      fn();
    } catch (err) {
      console.error("server: timer round failed", err);
    }
  };
  const pingTimer = setInterval(guarded(() => relay.heartbeat()), opts.pingMs ?? DEFAULT_PING_MS);
  const tickTimer = setInterval(guarded(() => relay.tick()), opts.tickMs ?? DEFAULT_TICK_MS);

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(opts.port, () => {
        server.off("error", reject);
        resolve();
      });
    });
  } catch (err) {
    clearInterval(pingTimer);
    clearInterval(tickTimer);
    wss.close();
    throw err;
  }

  const port = (server.address() as AddressInfo).port;
  let closing: Promise<void> | null = null;

  function close(): Promise<void> {
    if (closing !== null) return closing;
    clearInterval(pingTimer);
    clearInterval(tickTimer);
    closing = new Promise<void>((resolve) => {
      relay.closeAll();
      for (const ws of sockets.values()) ws.terminate();
      wss.close(() => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    });
    return closing;
  }

  return {
    port,
    tickNow: () => relay.tick(),
    close,
  };
}
