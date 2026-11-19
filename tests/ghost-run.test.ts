// Whole-game test for Ghost Run (ghost-run-host Requirements 3.4, 6.1, 6.2, 6.3, 7.8, 7.9).
// One human in ghost seat 0 and three Phantom seats play a full round in Node. The
// link, clock, scheduler, random source and Phantom factory are all fakes, so no
// socket or DOM is used.

import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRng } from "../games/ghost-run/rules/course.ts";
import { HOST_TICK_MS, SEATS } from "../games/ghost-run/host/host-constants.ts";
import { createRoundHost } from "../games/ghost-run/host/round-host.ts";
import type { HostLink, PhantomSeat } from "../games/ghost-run/host/round-host.ts";
import type { RoundResult } from "../games/ghost-run/rules/step.ts";
import type { Json, PlayerId } from "../kit/sync/messages.ts";
import type { PlayerEntry } from "../kit/sync/screen-link.ts";

const MAX_TICKS = 10_000;
const HUMAN_ID = 1;
const SEED = 20261204;

type Sent = { to: PlayerId; msg: Json };

type RoundRecord = {
  ticks: number;
  privates: Sent[];
  broadcasts: Json[];
  result: RoundResult | null;
};

function kindOf(msg: Json): Json | undefined {
  return typeof msg === "object" && msg !== null && !Array.isArray(msg) ? msg.k : undefined;
}

/** Plays one full round: one fake human in ghost seat 0 and three Phantom seats. */
function playRound(): RoundRecord {
  const players: PlayerEntry[] = [{ id: HUMAN_ID, name: "Ana", slot: 1, st: "connected" }];
  const privates: Sent[] = [];
  const broadcasts: Json[] = [];
  const inputListeners = new Set<(from: PlayerId, v: readonly number[], t: number) => void>();
  const playerListeners = new Set<(list: readonly PlayerEntry[]) => void>();

  const link: HostLink = {
    players,
    room: { code: "GHOST1", base: null, lost: false },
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
    kick() {
      return "sent";
    },
  };

  // A fake Phantom seat. join() must name the fake room, then the Phantom is connected.
  let nextPhantomId = 100;
  const newPhantom = (): PhantomSeat => {
    let id: PlayerId | null = null;
    return {
      get id() {
        return id;
      },
      join(room: string, name: string) {
        if (room !== link.room?.code) throw new Error(`Unknown room ${room}`);
        const assigned = nextPhantomId;
        nextPhantomId += 1;
        id = assigned;
        players.push({ id: assigned, name, slot: 10 + assigned - 100, st: "connected" });
      },
      close() {},
    };
  };

  const clock = { t: 0 };
  const sched: { fn: (() => void) | null } = { fn: null };
  const rng = createRng(SEED);
  const host = createRoundHost({
    link,
    now: () => clock.t,
    every: (ms, fn) => {
      if (ms !== HOST_TICK_MS) throw new Error(`Tick period must be ${HOST_TICK_MS} ms, got ${ms}`);
      sched.fn = fn;
      return () => {
        sched.fn = null;
      };
    },
    random: () => rng.next(),
    newPhantom,
  });

  const tick = (): void => {
    if (sched.fn === null) throw new Error("No Tick is scheduled");
    sched.fn();
  };

  if (host.start() !== "waiting") throw new Error("Start with one human should wait for Phantoms");

  let ticks = 0;
  let counter = 0;
  for (;;) {
    const state = host.view.state;
    if (state !== null && state.result !== null) break;
    if (ticks >= MAX_TICKS) throw new Error(`The round did not end within ${MAX_TICKS} Ticks`);
    // The human's Jump_Counter rises by 1 on each Tick.
    counter += 1;
    for (const fn of [...inputListeners]) fn(HUMAN_ID, [counter, 0], clock.t);
    clock.t += HOST_TICK_MS;
    tick();
    ticks += 1;
  }

  return { ticks, privates, broadcasts, result: host.view.state?.result ?? null };
}

describe("Ghost Run whole game with Phantoms", () => {
  it("plays a round to ESCAPED or LOST with one ghost-index, snags only to the human, and one round-end", () => {
    const round = playRound();

    expect(round.ticks).toBeLessThanOrEqual(MAX_TICKS);
    expect(round.result).not.toBeNull();
    expect(["ESCAPED", "LOST"]).toContain(round.result?.outcome);

    const ghostIndexes = round.privates.filter((p) => kindOf(p.msg) === "ghost-index");
    expect(ghostIndexes).toEqual([{ to: HUMAN_ID, msg: { k: "ghost-index", ghost: 0, seats: SEATS } }]);

    const snags = round.privates.filter((p) => kindOf(p.msg) === "snag");
    expect(snags.every((p) => p.to === HUMAN_ID)).toBe(true);

    const roundEnds = round.broadcasts.filter((m) => kindOf(m) === "round-end");
    expect(roundEnds).toHaveLength(1);
    expect(roundEnds[0]).toEqual({
      k: "round-end",
      outcome: round.result?.outcome,
      distance: round.result?.distance,
      cleanWaves: round.result?.cleanWaves,
      snags: round.result?.snags,
    });
  });
});

describe("Ghost Run host files", () => {
  // Requirement 7.9, scoped to host/ only (see the Decisions in ghost-run-host).
  // The match is whole-word and case-insensitive.
  it("no file in games/ghost-run/host/ contains the whole word document or window", () => {
    const dir = new URL("../games/ghost-run/host/", import.meta.url);
    const files = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
    expect(files.length).toBeGreaterThan(0);

    const banned = /\b(document|window)\b/i;
    const hits = files.filter((name) => banned.test(readFileSync(new URL(name, dir), "utf8")));
    expect(hits).toEqual([]);
  });
});
