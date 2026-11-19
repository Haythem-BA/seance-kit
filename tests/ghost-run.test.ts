
// Whole-game test for Ghost Run (ghost-run-host Requirements 3.4, 6.1, 6.2, 6.3, 7.8, 7.9).
// One human in ghost seat 0 and three Phantom seats play a full round in Node. The
// link, clock, scheduler, random source and Phantom factory are all fakes, so no
// socket or DOM is used.

import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEATS } from "../games/ghost-run/host/host-constants.ts";
import { createRoundHost } from "../games/ghost-run/host/round-host.ts";
import type { RoundResult } from "../games/ghost-run/rules/step.ts";
import type { Json } from "../kit/sync/messages.ts";
import {
  createFakeClock,
  createFakeLink,
  createFakePhantomFactory,
  createFakeScheduler,
  runRound,
  seededRandom,
} from "./helpers/ghost-run-fakes.ts";
import type { Sent } from "./helpers/ghost-run-fakes.ts";

const MAX_TICKS = 10_000;
const HUMAN_ID = 1;
const SEED = 20261204;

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
  const fake = createFakeLink("GHOST1", [{ id: HUMAN_ID, name: "Ana", slot: 1, st: "connected" }]);
  const clock = createFakeClock();
  const scheduler = createFakeScheduler();
  const host = createRoundHost({
    link: fake.link,
    now: clock.now,
    every: scheduler.every,
    random: seededRandom(SEED),
    newPhantom: createFakePhantomFactory(fake),
    phantoms: 3,
  });

  if (host.start() !== "waiting") throw new Error("Start with one human should wait for Phantoms");

  // The human's Jump_Counter rises by 1 on each Tick.
  let counter = 0;
  const run = runRound({
    host,
    fake,
    clock,
    scheduler,
    maxTicks: MAX_TICKS,
    beforeTick: (t) => {
      counter += 1;
      fake.sendInput(HUMAN_ID, [counter, 0], t);
    },
  });

  return { ticks: run.ticks, privates: run.messages.privates, broadcasts: run.messages.broadcasts, result: run.result };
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
