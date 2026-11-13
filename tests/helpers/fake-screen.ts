// Test helper: a fake screen client. It sends only screen message types
// (plus the shared `ping`), built with the kit encoder and checked with
// checkMessage, and it records everything it receives.

import { WebSocket } from "ws";
import { checkMessage } from "../../kit/sync/check.ts";
import { MESSAGES, encode } from "../../kit/sync/messages.ts";
import type { Json, Msg, MsgOf, MsgType } from "../../kit/sync/messages.ts";
import { track } from "./test-server.ts";

/** Message types a screen may send: `by` is "screen" or the shared "client". */
export type ScreenSendType = {
  [T in MsgType]: (typeof MESSAGES)[T]["by"] extends "screen" | "client" ? T : never;
}[MsgType];

const DEFAULT_WAIT_MS = 2000;
const POLL_MS = 10;

export class FakeScreen {
  readonly #ws: WebSocket;
  readonly #received: Msg[] = [];
  #closed = false;

  constructor(ws: WebSocket) {
    this.#ws = ws;
    ws.on("message", (data) => {
      const text = Array.isArray(data) ? Buffer.concat(data).toString("utf8") : data.toString("utf8");
      const res = checkMessage(text);
      if (res.ok) this.#received.push(res.msg);
    });
    ws.on("error", () => {});
    ws.on("close", () => {
      this.#closed = true;
    });
  }

  /** Send one screen message. Throws for a phone-only or server-only type. */
  send(msg: Extract<Msg, { type: ScreenSendType }>): void {
    const by = MESSAGES[msg.type].by;
    if (by !== "screen" && by !== "client") {
      throw new Error(`FakeScreen may not send "${msg.type}" (by ${by})`);
    }
    const text = encode(msg);
    const res = checkMessage(text);
    if (!res.ok) throw new Error(`FakeScreen built a bad message: ${res.reason}`);
    this.#ws.send(text);
  }

  create(): void {
    this.send({ type: "screen-create" });
  }
  rejoin(tok: string): void {
    this.send({ type: "screen-rejoin", tok });
  }
  closeRoom(tok: string): void {
    this.send({ type: "close-room", tok });
  }
  lock(): void {
    this.send({ type: "lock" });
  }
  unlock(): void {
    this.send({ type: "unlock" });
  }
  kick(id: number): void {
    this.send({ type: "kick", id });
  }
  sendPrivate(to: number, p: Json): void {
    this.send({ type: "private", to, p });
  }
  broadcast(p: Json): void {
    this.send({ type: "broadcast", p });
  }
  echo(to: number, seq: number): void {
    this.send({ type: "echo", to, seq });
  }
  ping(n: number): void {
    this.send({ type: "ping", n });
  }

  /** Everything received so far, in order. */
  get received(): readonly Msg[] {
    return this.#received;
  }

  /** Received messages of one type, in order. */
  of<T extends MsgType>(type: T): MsgOf<T>[] {
    return this.#received.filter((m): m is MsgOf<T> => m.type === type);
  }

  /** The most recent `room` reply, or null. */
  get room(): MsgOf<"room"> | null {
    return this.of("room").at(-1) ?? null;
  }

  /** The most recent `players` list, or null. */
  get players(): MsgOf<"players">["list"] | null {
    return this.of("players").at(-1)?.list ?? null;
  }

  get isClosed(): boolean {
    return this.#closed;
  }

  /** Resolve when `pred` is true for this screen; reject after `timeoutMs`. */
  waitFor(pred: (s: FakeScreen) => boolean, timeoutMs: number = DEFAULT_WAIT_MS): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const start = Date.now();
      const check = (): void => {
        let ok: boolean;
        try {
          ok = pred(this);
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        if (ok) resolve();
        else if (Date.now() - start >= timeoutMs) {
          reject(new Error(`FakeScreen.waitFor timed out after ${timeoutMs} ms`));
        } else setTimeout(check, POLL_MS);
      };
      check();
    });
  }

  /** Resolve when the connection has closed. */
  closed(timeoutMs: number = DEFAULT_WAIT_MS): Promise<void> {
    return this.waitFor((s) => s.isClosed, timeoutMs);
  }

  /** Drop the connection without a close frame, like a lost network. */
  drop(): void {
    this.#ws.terminate();
  }

  close(): void {
    this.#ws.terminate();
  }
}

/** Connect a fake screen to `url` and wait until the socket is open. Closed automatically after the test. */
export async function connectFakeScreen(url: string): Promise<FakeScreen> {
  const ws = new WebSocket(url);
  const screen = track(new FakeScreen(ws));
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
  return screen;
}
