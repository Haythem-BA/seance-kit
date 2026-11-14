// Phantom: a fake phone. A thin wrapper around phone-link.ts over Node's
// global WebSocket, so the server cannot tell it from a real phone. It sends
// no marker field (16.3, 16.4).

import { createPhoneLink } from "../kit/sync/phone-link.ts";
import type { LinkEvent, LinkStatus, PhoneLink, SocketLike, TokenStore } from "../kit/sync/phone-link.ts";
import { tiltToValue } from "../kit/inputs/tilt.ts";
import { shakeEvent, tapEvent, voteEvent } from "../kit/inputs/events.ts";
import { parseCommand } from "../kit/inputs/commands.ts";
import { NO_VOTE, nextVoteState } from "../kit/inputs/open-vote.ts";
import type { VoteState } from "../kit/inputs/open-vote.ts";
import type { Json, Ms, PlayerId } from "../kit/sync/messages.ts";

const DEFAULT_WAIT_MS = 2000;
const POLL_MS = 20;

export class Phantom {
  readonly #link: PhoneLink;
  readonly #tokens = new Map<string, string>();
  readonly #wakeListeners = new Set<() => void>();
  readonly #watchers = new Set<() => void>();
  readonly #aborts = new Set<(err: Error) => void>();
  readonly #privates: Json[] = [];
  readonly #broadcasts: Json[] = [];
  readonly #samples: number[] = [];
  #signals = 0;
  #vote: VoteState = NO_VOTE;
  #offline = false;
  #room: string | null = null;
  #socket: SocketLike | null = null;

  /** `link` replaces the real phone link; it is meant for unit tests. */
  constructor(opts: { url: string; now?: () => Ms; link?: PhoneLink }) {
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
    this.#link = opts.link ?? createPhoneLink({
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
    if (ev.e === "joined") {
      this.#room = ev.room;
      this.#vote = nextVoteState(this.#vote, { k: "joined" });
    } else if (ev.e === "private") {
      this.#privates.push(ev.p);
      const cmd = parseCommand(ev.p);
      if (cmd.ok) {
        if (cmd.value.k === "signal") this.#signals += 1;
        else this.#vote = nextVoteState(this.#vote, cmd.value);
      }
    } else if (ev.e === "broadcast") {
      this.#broadcasts.push(ev.p);
      const cmd = parseCommand(ev.p);
      if (cmd.ok && cmd.value.k !== "signal") this.#vote = nextVoteState(this.#vote, cmd.value);
    } else if (ev.e === "delay") this.#samples.push(ev.ms);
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

  tilt(x: number, y: number): void {
    this.#link.setInput(tiltToValue(x, y));
  }

  shake(): "sent" | "not sent" {
    return this.#link.sendEvent(shakeEvent());
  }

  tap(): "sent" | "not sent" {
    return this.#link.sendEvent(tapEvent());
  }

  /** Throws a RangeError for a bad id or c, before anything is sent. */
  vote(id: number, c: number): "sent" | "not sent" {
    return this.#link.sendEvent(voteEvent(id, c));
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
      let poll: ReturnType<typeof setInterval> | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (): void => {
        clearTimeout(timer);
        clearInterval(poll);
        this.#watchers.delete(check);
        this.#aborts.delete(abort);
      };
      const abort = (err: Error): void => {
        finish();
        reject(err);
      };
      // Never throws: a throwing pred rejects the promise instead of
      // escaping into the link's emit loop.
      const check = (): void => {
        let ok: boolean;
        try {
          ok = pred(this);
        } catch (err) {
          abort(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        if (!ok) return;
        finish();
        resolve();
      };
      let first: boolean;
      try {
        first = pred(this);
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (first) {
        resolve();
        return;
      }
      timer = setTimeout(() => {
        abort(new Error(`Phantom.waitFor timed out after ${timeoutMs} ms (status: ${this.status})`));
      }, timeoutMs);
      // Some changes (a repeated notice) emit no link event, so poll too.
      poll = setInterval(check, POLL_MS);
      this.#watchers.add(check);
      this.#aborts.add(abort);
    });
  }
  close(): void {
    for (const abort of [...this.#aborts]) abort(new Error("Phantom closed while waiting"));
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
  /** Private signals received. Starts at 0 and is never reset. */
  get signals(): number {
    return this.#signals;
  }
  get openVote(): { id: number; ch: readonly string[] } | null {
    const open = this.#vote.open;
    return open === null ? null : { id: open.id, ch: [...open.ch] };
  }
  get samples(): readonly number[] {
    return this.#samples;
  }
}
