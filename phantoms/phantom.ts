// Phantom: a fake phone. A thin wrapper around phone-link.ts over Node's
// global WebSocket, so the server cannot tell it from a real phone. It sends
// no marker field (16.3, 16.4).

import { createPhoneLink } from "../kit/sync/phone-link.ts";
import type { LinkEvent, LinkStatus, PhoneLink, SocketLike, TokenStore } from "../kit/sync/phone-link.ts";
import type { Json, Ms, PlayerId } from "../kit/sync/messages.ts";

const DEFAULT_WAIT_MS = 2000;

export class Phantom {
  readonly #link: PhoneLink;
  readonly #tokens = new Map<string, string>();
  readonly #wakeListeners = new Set<() => void>();
  readonly #watchers = new Set<() => void>();
  readonly #privates: Json[] = [];
  readonly #broadcasts: Json[] = [];
  readonly #samples: number[] = [];
  #offline = false;
  #room: string | null = null;
  #socket: SocketLike | null = null;

  constructor(opts: { url: string; now?: () => Ms }) {
    const now = opts.now ?? (() => performance.now());
    const tokens: TokenStore = {
      get: (room) => this.#tokens.get(room) ?? null,
      set: (room, tok) => {
        this.#tokens.set(room, tok);
      },
      delete: (room) => {
        this.#tokens.delete(room);
      },
    };
    this.#link = createPhoneLink({
      url: opts.url,
      openSocket: (u) => this.#open(u),
      now,
      setTimer: (ms, fn) => {
        const h = setTimeout(fn, ms);
        return () => clearTimeout(h);
      },
      scheduler: {
        every: (ms, fn) => {
          const h = setInterval(fn, ms);
          return () => clearInterval(h);
        },
      },
      onWake: (fn) => {
        this.#wakeListeners.add(fn);
        return () => {
          this.#wakeListeners.delete(fn);
        };
      },
      tokens,
    });
    this.#link.on((ev) => this.#onEvent(ev));
  }

  #open(url: string): SocketLike {
    if (this.#offline) {
      // A socket that closes at once, so every try fails while offline.
      const dead: SocketLike = {
        send: () => {},
        close: () => {},
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
      };
      setTimeout(() => dead.onclose?.(), 0);
      this.#socket = dead;
      return dead;
    }
    const sock = new WebSocket(url) as unknown as SocketLike;
    this.#socket = sock;
    return sock;
  }

  #onEvent(ev: LinkEvent): void {
    if (ev.e === "joined") this.#room = ev.room;
    else if (ev.e === "private") this.#privates.push(ev.p);
    else if (ev.e === "broadcast") this.#broadcasts.push(ev.p);
    else if (ev.e === "delay") this.#samples.push(ev.ms);
    for (const w of [...this.#watchers]) w();
  }

  join(room: string, name: string): void {
    this.#link.join(room, name);
  }

  rejoin(): boolean {
    if (this.#room === null) return false;
    return this.#link.rejoin(this.#room);
  }

  leave(): void {
    this.#link.leave();
  }

  setInput(v: readonly number[]): void {
    this.#link.setInput(v);
  }

  sendEvent(p: Json): "sent" | "not sent" {
    return this.#link.sendEvent(p);
  }

  goOffline(): void {
    this.#offline = true;
    this.#socket?.close();
  }

  goOnline(): void {
    this.#offline = false;
    for (const fn of [...this.#wakeListeners]) fn();
  }

  waitFor(pred: (ph: Phantom) => boolean, timeoutMs: number = DEFAULT_WAIT_MS): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (pred(this)) {
        resolve();
        return;
      }
      const finish = (): void => {
        clearTimeout(timer);
        this.#watchers.delete(check);
      };
      const check = (): void => {
        if (!pred(this)) return;
        finish();
        resolve();
      };
      const timer = setTimeout(() => {
        finish();
        reject(new Error(`Phantom.waitFor timed out after ${timeoutMs} ms (status: ${this.status})`));
      }, timeoutMs);
      this.#watchers.add(check);
    });
  }

  close(): void {
    this.#link.dispose();
    this.#socket = null;
  }

  get status(): LinkStatus {
    return this.#link.status;
  }
  get id(): PlayerId | null {
    return this.#link.player?.id ?? null;
  }
  get name(): string | null {
    return this.#link.player?.name ?? null;
  }
  get slot(): number | null {
    return this.#link.player?.slot ?? null;
  }
  get token(): string | null {
    const room = this.#link.player?.room ?? this.#room;
    return room === null ? null : (this.#tokens.get(room) ?? null);
  }
  get rejects(): readonly string[] {
    return this.#link.rejects;
  }
  get notices(): readonly string[] {
    return this.#link.notices;
  }
  get privates(): readonly Json[] {
    return this.#privates;
  }
  get broadcasts(): readonly Json[] {
    return this.#broadcasts;
  }
  get samples(): readonly number[] {
    return this.#samples;
  }
}
