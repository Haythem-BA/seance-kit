// Test helper: fakes for a whole Ghost Run round in Node. The link, clock, scheduler,
// random source and Phantom factory are all fakes, so no socket, timer or DOM is used.
// runRound drives the Round_Host Tick by hand until the round has a result.

import { createRng } from "../../games/ghost-run/rules/course.ts";
import { HOST_TICK_MS } from "../../games/ghost-run/host/host-constants.ts";
import type { HostLink, PhantomSeat, RoundHost } from "../../games/ghost-run/host/round-host.ts";
import type { RoundResult } from "../../games/ghost-run/rules/step.ts";
import type { Cancel, Json, Ms, PlayerId } from "../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";

export type Sent = { to: PlayerId; msg: Json };

export type Messages = { privates: Sent[]; broadcasts: Json[] };

export type FakeLink = {
  link: HostLink;
  players: PlayerEntry[];
  privates: Sent[];
  broadcasts: Json[];
  /** Calls every onInput listener, as the link does when a Phone sends a message. */
  sendInput(from: PlayerId, v: readonly number[], t: Ms): void;
};

/** A link for one room. `humans` are the Players already in the room. */
export function createFakeLink(roomCode: string, humans: readonly PlayerEntry[]): FakeLink {
  const players: PlayerEntry[] = [...humans];
  const privates: Sent[] = [];
  const broadcasts: Json[] = [];
  const inputListeners = new Set<(from: PlayerId, v: readonly number[], t: Ms) => void>();
  const playerListeners = new Set<(list: readonly PlayerEntry[]) => void>();

  const link: HostLink = {
    players,
    room: { code: roomCode, base: null, lost: false },
    status: "ready",
    onInput(fn) {
      inputListeners.add(fn);
      return () => {
        inputListeners.delete(fn);
      };
    },
    onPlayers(fn) {
      playerListeners.add(fn);
      return () => {
        playerListeners.delete(fn);
      };
    },
    onStatus() {
      return () => {};
    },
    sendPrivate(to, msg) {
      privates.push({ to, msg });
      return "sent";
    },
    broadcast(msg) {
      broadcasts.push(msg);
      return "sent";
    },
    lock() {
      return "sent";
    },
    unlock() {
      return "sent";
    },
    kick(id) {
      // A kicked Player leaves the room, as on the server.
      const at = players.findIndex((p) => p.id === id);
      if (at >= 0) players.splice(at, 1);
      return "sent";
    },
  };

  return {
    link,
    players,
    privates,
    broadcasts,
    sendInput(from, v, t) {
      for (const fn of [...inputListeners]) fn(from, v, t);
    },
  };
}

export type FakeClock = { now: () => Ms; advance: (ms: Ms) => void };

/** A clock that only moves when the test moves it. */
export function createFakeClock(start: Ms = 0): FakeClock {
  let t = start;
  return {
    now: () => t,
    advance: (ms) => {
      t += ms;
    },
  };
}

export type FakeScheduler = {
  every: (ms: Ms, fn: () => void) => Cancel;
  /** Runs the scheduled Tick once. Throws when none is scheduled. */
  fire: () => void;
};

/** A scheduler that holds one Tick and runs it when the test calls fire(). */
export function createFakeScheduler(): FakeScheduler {
  let tick: (() => void) | null = null;
  return {
    every(ms, fn) {
      if (ms !== HOST_TICK_MS) throw new Error(`Tick period must be ${HOST_TICK_MS} ms, got ${ms}`);
      tick = fn;
      return () => {
        tick = null;
      };
    },
    fire() {
      if (tick === null) throw new Error("No Tick is scheduled");
      tick();
    },
  };
}

/** A seeded random source in [0, 1), the same generator the Ghost Run rules use. */
export function seededRandom(seed: number): () => number {
  const rng = createRng(seed);
  return () => rng.next();
}

/** A factory of fake Phantom seats. Each seat joins the link's room as a new connected Player. */
export function createFakePhantomFactory(fake: FakeLink): () => PhantomSeat {
  let nextId = 100;
  return () => {
    let id: PlayerId | null = null;
    return {
      get id() {
        return id;
      },
      join(room: string, name: string) {
        if (room !== fake.link.room?.code) throw new Error(`Unknown room ${room}`);
        const assigned = nextId;
        nextId += 1;
        id = assigned;
        fake.players.push({ id: assigned, name, slot: 10 + assigned - 100, st: "connected" });
      },
      close() {},
    };
  };
}

export type RunRoundOptions = {
  host: RoundHost;
  fake: FakeLink;
  clock: FakeClock;
  scheduler: FakeScheduler;
  maxTicks: number;
  /** Runs before each Tick with the current time, for example to send a Phone's input. */
  beforeTick?: (t: Ms) => void;
};

export type RoundRun = {
  ticks: number;
  messages: Messages; // the messages sent during this run only
  result: RoundResult | null; // null when maxTicks ran out first
};

/**
 * Runs Ticks until the round has a result or maxTicks Ticks have run. Start the round
 * with host.start() first. Each Tick advances the clock by HOST_TICK_MS, then fires.
 */
export function runRound(options: RunRoundOptions): RoundRun {
  const { host, fake, clock, scheduler, maxTicks, beforeTick } = options;
  const privateStart = fake.privates.length;
  const broadcastStart = fake.broadcasts.length;

  let ticks = 0;
  for (;;) {
    if (host.view.state?.result != null) break;
    if (ticks >= maxTicks) break;
    beforeTick?.(clock.now());
    clock.advance(HOST_TICK_MS);
    scheduler.fire();
    ticks += 1;
  }

  return {
    ticks,
    messages: {
      privates: fake.privates.slice(privateStart),
      broadcasts: fake.broadcasts.slice(broadcastStart),
    },
    result: host.view.state?.result ?? null,
  };
}
