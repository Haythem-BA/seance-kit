// The Round_Host (screen side) for Ghost Run. It owns the lobby, the Start flow,
// the round loop, the Phantom seats and the messages. The link, clock, scheduler,
// random source and Phantom factory come in through deps, so a test can run a
// whole round in Node. It holds no socket, timer or page code.

import type { Phantom } from "../../../kit/phantoms/phantom.ts";
import type { Cancel, Ms, PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenLink } from "../../../kit/sync/screen-link.ts";
import type { Course } from "../rules/course.ts";
import { newRound, step } from "../rules/step.ts";
import type { RoundResult, RoundState } from "../rules/step.ts";
import type { JumpEvent } from "../rules/wave.ts";
import { DT_S, HOST_TICK_MS, PHANTOM_JOIN_LIMIT_MS, SEATS } from "./host-constants.ts";
import { countJumps, startCounters, storeBaseline, validCounter } from "./jump-input.ts";
import type { Counters } from "./jump-input.ts";
import { schedulePhantomJumps, takeDue } from "./phantom-jumps.ts";

const PHANTOM_NAMES: readonly string[] = ["Beatrice", "Cornelius", "Dorothea", "Ezra"];

/** The name of the Phantom for ghost index k (Requirement 2.5). */
export function phantomName(k: number): string {
  const name = PHANTOM_NAMES[k];
  if (name === undefined) throw new RangeError(`No Phantom name for ghost index ${String(k)}`);
  return name;
}

export type HostLink = Pick<
  ScreenLink,
  | "onInput"
  | "onPlayers"
  | "onStatus"
  | "players"
  | "room"
  | "status"
  | "sendPrivate"
  | "broadcast"
  | "lock"
  | "unlock"
  | "kick"
>;

export type PhantomSeat = Pick<Phantom, "join" | "close" | "id">;

/** Builds the Phantom jump schedule of a round. The default is schedulePhantomJumps. */
export type PhantomJumps = (
  course: Course,
  phantomGhosts: readonly number[],
  random: () => number,
) => JumpEvent[];

export type RoundHostDeps = {
  link: HostLink;
  now: () => Ms; // used only for the Phantom join limit
  every: (ms: Ms, fn: () => void) => Cancel; // the kit Scheduler shape, called with HOST_TICK_MS
  random: () => number; // [0, 1)
  newPhantom: () => PhantomSeat; // one fresh Phantom per call
  phantomJumps?: PhantomJumps; // optional; defaults to schedulePhantomJumps
  phantoms?: number | undefined; // the Phantoms_Option; only an integer 1 to 3 is used
};

export type HostPhase = "lobby" | "playing" | "ended";

export type HostView = {
  phase: HostPhase;
  waiting: boolean; // Phantoms of a Start press are joining
  joinFailed: boolean; // the Phantoms failed to join, until the next Start press
  humans: number; // connected human Phones
  phantoms: number; // the Phantoms_Option value; 0 when absent
  names: readonly string[]; // lobby: human names in slot order. Round: one per ghost, "Phantom" for Phantom seats
  state: RoundState | null;
  /** One entry per seat: the round time of the last counted human Jump of that ghost, or null. */
  lastJump: readonly (number | null)[];
};

export type RoundHost = {
  start(): "started" | "waiting" | "ignored";
  playAgain(): void; // the Another run button, Ended only
  readonly view: HostView;
  onChange(fn: () => void): Cancel;
  dispose(): void;
};

type Seat = { id: PlayerId; slot: number; name: string };

type Waiting = { pressedAt: Ms; snapshot: Seat[]; seats: PhantomSeat[] };

export function createRoundHost(deps: RoundHostDeps): RoundHost {
  const { link } = deps;
  const scheduleJumps = deps.phantomJumps ?? schedulePhantomJumps;
  // Checked once here. Any value other than an integer 1 to 3 counts as 0.
  const rawPhantoms = deps.phantoms;
  const phantoms = rawPhantoms !== undefined && Number.isInteger(rawPhantoms) && rawPhantoms >= 1 && rawPhantoms <= 3 ? rawPhantoms : 0;
  const changeListeners = new Set<() => void>();
  let state: RoundState | null = null; // null in the Lobby
  let disposed = false;
  let joinFailed = false;
  let waiting: Waiting | null = null;
  let roundSeats: PhantomSeat[] = [];
  let ghostIds: PlayerId[] = []; // ghostIds[k] is the Human_Ghost at index k
  let roundNames: readonly string[] = []; // roundNames[k] names ghost k for the current round
  let counters: Counters = new Map();
  let pendingJumps: JumpEvent[] = [];
  let phantomJumps: JumpEvent[] = [];
  let cursor = 0;
  // lastJump[k] is the round time of the last counted human Jump of ghost k. It only drives the
  // Screen hop. The rules and scoring never read it.
  let lastJump: (number | null)[] = noJumps();

  function noJumps(): (number | null)[] {
    return Array.from({ length: SEATS }, () => null);
  }

  function phaseOf(): HostPhase {
    if (state === null) return "lobby";
    return state.result === null ? "playing" : "ended";
  }

  function notify(): void {
    for (const fn of [...changeListeners]) fn();
  }

  function isOwnPhantom(id: PlayerId): boolean {
    return [...(waiting?.seats ?? []), ...roundSeats].some((seat) => seat.id === id);
  }

  /** Names of the human Players in slot order. Own Phantoms are left out. */
  function lobbyNames(): string[] {
    return humans()
      .sort((a, b) => a.slot - b.slot)
      .map((p) => p.name);
  }

  /** Connected Players that are not own Phantoms. */
  function humans(): PlayerEntry[] {
    return link.players.filter((p) => p.st === "connected" && !isOwnPhantom(p.id));
  }

  function connectedSeat(seat: PhantomSeat): boolean {
    const id = seat.id;
    return id !== null && link.players.some((p) => p.id === id && p.st === "connected");
  }

  /** Kick every seat that has an id, then close every seat. */
  function releaseSeats(seats: readonly PhantomSeat[]): void {
    for (const seat of seats) {
      if (seat.id !== null) link.kick(seat.id);
    }
    for (const seat of seats) seat.close();
  }

  function deal(snapshot: readonly Seat[], seats: readonly PhantomSeat[]): void {
    const h = Math.min(snapshot.length, SEATS);
    const ghostCount = h + seats.length; // 1 to 4
    const seed = Math.floor(deps.random() * 2 ** 32); // the first random draw of the round
    state = newRound(ghostCount, seed);
    link.lock();
    ghostIds = snapshot.slice(0, h).map((s) => s.id);
    roundNames = [...snapshot.slice(0, h).map((s) => s.name), ...seats.map(() => "Phantom")];
    counters = startCounters(counters, new Set(ghostIds));
    roundSeats = [...seats];
    const phantomGhosts = seats.map((_, i) => h + i);
    phantomJumps = scheduleJumps(state.course, phantomGhosts, deps.random);
    cursor = 0;
    pendingJumps = [];
    lastJump = noJumps();

    ghostIds.forEach((id, k) => {
      link.sendPrivate(id, { k: "ghost-index", ghost: k, seats: ghostCount });
    });
    if (humans().length > SEATS) {
      for (const p of humans()) {
        if (!ghostIds.includes(p.id)) link.sendPrivate(p.id, { k: "watch" });
      }
    }
  }

  function failJoin(w: Waiting): void {
    waiting = null;
    releaseSeats(w.seats);
    joinFailed = true;
    notify();
  }

  function tick(): void {
    if (disposed) return;

    if (waiting !== null) {
      const w = waiting;
      if (w.seats.every(connectedSeat)) {
        waiting = null;
        deal(w.snapshot, w.seats);
      } else if (deps.now() - w.pressedAt >= PHANTOM_JOIN_LIMIT_MS) {
        failJoin(w);
        return;
      } else {
        return;
      }
      notify();
      return;
    }

    if (state === null || state.result !== null) return;

    const end = state.time + DT_S;
    const due = takeDue(phantomJumps, cursor, end);
    cursor = due.cursor;
    const jumps = [...pendingJumps, ...due.due];
    pendingJumps = [];

    const prev = state;
    const prevResolved = prev.resolved;
    const next = step(prev, DT_S, jumps);
    state = next;

    for (let i = prevResolved; i < next.resolved; i += 1) {
      for (let k = 0; k < ghostIds.length; k += 1) {
        if (next.credits[i]?.[k] !== true) {
          link.sendPrivate(ghostIds[k], { k: "snag" });
        } else {
          link.sendPrivate(ghostIds[k], { k: "clean" });
        }
      }
    }

    if (next.result !== null) {
      const r: RoundResult = next.result;
      link.broadcast({
        k: "round-end",
        outcome: r.outcome,
        distance: r.distance,
        cleanWaves: r.cleanWaves,
        snags: r.snags,
      });
    }
    notify();
  }

  // Unlock the room while in the lobby (Requirements 5.1, 5.2). deal() locks it again.
  function unlockInLobby(): void {
    if (!disposed && state === null && link.status === "ready") link.unlock();
  }

  // The lobby phase is broadcast once, at the first ready link (Requirement 3.1). Later ready
  // reports do not send it again.
  let lobbyBroadcast = false;
  function broadcastLobbyOnce(): void {
    if (disposed || lobbyBroadcast) return;
    lobbyBroadcast = true;
    link.broadcast({ k: "phase", ph: "lobby" });
  }

  const cancelTick = deps.every(HOST_TICK_MS, tick);
  const cancels: Cancel[] = [
    link.onInput((from, v) => onInput(from, v)),
    link.onPlayers(() => notify()),
    link.onStatus((s) => {
      if (s === "ready") {
        unlockInLobby();
        broadcastLobbyOnce();
      }
    }),
  ];
  unlockInLobby();
  if (link.status === "ready") broadcastLobbyOnce();

  function onInput(from: PlayerId, v: readonly number[]): void {
    if (disposed) return;
    const n = validCounter(v);
    if (n === null) return;
    if (isOwnPhantom(from)) return;

    if (state === null || state.result !== null) {
      counters = storeBaseline(counters, from, n);
      return;
    }
    const k = ghostIds.indexOf(from);
    if (k < 0) return; // a Watcher: no event, no change
    const r = countJumps(counters, from, n, k, state.time);
    counters = r.counters;
    pendingJumps.push(...r.events);
    if (r.events.length > 0) {
      const at = state.time;
      lastJump = lastJump.map((t, i) => (i === k ? at : t));
    }
  }

  return {
    start() {
      if (disposed || state !== null || waiting !== null) return "ignored";
      const room = link.room;
      if (link.status !== "ready" || room === null) return "ignored";
      const snapshot: Seat[] = humans()
        .map((p) => ({ id: p.id, slot: p.slot, name: p.name }))
        .sort((a, b) => a.slot - b.slot);
      const h = Math.min(snapshot.length, SEATS);
      if (h === 0 && phantoms === 0) return "ignored";

      joinFailed = false;
      const count = Math.min(phantoms, SEATS - h); // 0 when the option is absent
      if (count === 0) {
        deal(snapshot, []);
        notify();
        return "started";
      }

      const seats: PhantomSeat[] = [];
      for (let k = h; k < h + count; k += 1) {
        const seat = deps.newPhantom();
        seats.push(seat);
        try {
          seat.join(room.code, phantomName(k));
        } catch {
          // A join that throws counts as not joined. The wait still runs the full limit.
        }
      }
      waiting = { pressedAt: deps.now(), snapshot, seats };
      notify();
      return "waiting";
    },

    playAgain() {
      if (disposed || state === null || state.result === null) return;
      releaseSeats(roundSeats);
      roundSeats = [];
      state = null;
      ghostIds = [];
      pendingJumps = [];
      phantomJumps = [];
      cursor = 0;
      link.unlock();
      link.broadcast({ k: "phase", ph: "lobby" });
      notify();
    },

    get view(): HostView {
      return {
        phase: phaseOf(),
        waiting: waiting !== null,
        joinFailed,
        humans: humans().length,
        phantoms,
        names: state === null ? lobbyNames() : roundNames,
        state,
        lastJump,
      };
    },

    onChange(fn) {
      changeListeners.add(fn);
      return () => {
        changeListeners.delete(fn);
      };
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      cancelTick();
      for (const cancel of cancels) cancel();
      for (const seat of [...(waiting?.seats ?? []), ...roundSeats]) seat.close();
      waiting = null;
      roundSeats = [];
      changeListeners.clear();
    },
  };
}
