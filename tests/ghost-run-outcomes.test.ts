// Whole-round outcome tests for Ghost Run (ghost-run-launch Requirements 4.4 to 4.10).
// One silent human sits in ghost seat 0 and three Phantom seats fill the rest. The
// human sends no jump input, so its jumps come only from the phantomJumps schedule.
// The link, clock, scheduler, random source and Phantom factory are fakes; no socket,
// timer or DOM is used.

import { describe, expect, it } from "vitest";
import { SEATS } from "../games/ghost-run/host/host-constants.ts";
import type { PhantomJumps } from "../games/ghost-run/host/round-host.ts";
import { createRoundHost } from "../games/ghost-run/host/round-host.ts";
import { phantomJump } from "../games/ghost-run/rules/phantom.ts";
import type { JumpEvent } from "../games/ghost-run/rules/wave.ts";
import type { Json } from "../kit/sync/messages.ts";
import {
  createFakeClock,
  createFakeLink,
  createFakePhantomFactory,
  createFakeScheduler,
  runRound,
  seededRandom,
} from "./helpers/ghost-run-fakes.ts";
import type { FakeLink } from "./helpers/ghost-run-fakes.ts";

const MAX_TICKS = 10_000;
const HUMAN_ID = 1;
const ROOM = "OUTCOM";
const SEED = 20261204;
const ALL_GHOSTS = Array.from({ length: SEATS }, (_, k) => k);

/**
 * Every seat jumps exactly on its arrival time. The silent human is ghost 0, so the
 * schedule covers ghost 0 as well as the Phantoms.
 */
const perfectJumps: PhantomJumps = (course) => {
  const jumps: JumpEvent[] = [];
  for (const obstacle of course) {
    for (const k of ALL_GHOSTS) jumps.push(phantomJump(obstacle.t0, k, 0.5, 0));
  }
  return jumps.sort((a, b) => a.time - b.time);
};

/** No seat jumps. */
const noJumps: PhantomJumps = () => [];

type Env = {
  fake: FakeLink;
  clock: ReturnType<typeof createFakeClock>;
  scheduler: ReturnType<typeof createFakeScheduler>;
  host: ReturnType<typeof createRoundHost>;
};

/** A Round_Host with the silent human already in the room, and no round started. */
function createEnv(phantomJumps: PhantomJumps): Env {
  const fake = createFakeLink(ROOM, [{ id: HUMAN_ID, name: "Ana", slot: 1, st: "connected" }]);
  const clock = createFakeClock();
  const scheduler = createFakeScheduler();
  const host = createRoundHost({
    link: fake.link,
    now: clock.now,
    every: scheduler.every,
    random: seededRandom(SEED),
    newPhantom: createFakePhantomFactory(fake),
    phantoms: 3,
    phantomJumps,
  });
  return { fake, clock, scheduler, host };
}

function kindOf(msg: Json): Json | undefined {
  return typeof msg === "object" && msg !== null && !Array.isArray(msg) ? msg.k : undefined;
}

function roundEnds(broadcasts: readonly Json[]): Json[] {
  return broadcasts.filter((m) => kindOf(m) === "round-end");
}

describe("Ghost Run whole-round outcomes", () => {
  it("ESCAPED round: every seat jumps on time, ends within MAX_TICKS with one round-end of outcome ESCAPED", () => {
    const env = createEnv(perfectJumps);
    expect(env.host.start()).toBe("waiting");

    const run = runRound({ host: env.host, fake: env.fake, clock: env.clock, scheduler: env.scheduler, maxTicks: MAX_TICKS });

    expect(run.result).not.toBeNull();
    expect(run.ticks).toBeLessThanOrEqual(MAX_TICKS);
    expect(roundEnds(env.fake.broadcasts)).toHaveLength(1);
    expect(roundEnds(env.fake.broadcasts)[0]).toMatchObject({ k: "round-end", outcome: "ESCAPED" });
    expect(run.result?.outcome).toBe("ESCAPED");
  });

  it("LOST round: no seat jumps, ends within MAX_TICKS with one round-end of outcome LOST", () => {
    const env = createEnv(noJumps);
    expect(env.host.start()).toBe("waiting");

    const run = runRound({ host: env.host, fake: env.fake, clock: env.clock, scheduler: env.scheduler, maxTicks: MAX_TICKS });

    expect(run.result).not.toBeNull();
    expect(run.ticks).toBeLessThanOrEqual(MAX_TICKS);
    expect(roundEnds(env.fake.broadcasts)).toHaveLength(1);
    expect(roundEnds(env.fake.broadcasts)[0]).toMatchObject({ k: "round-end", outcome: "LOST" });
    expect(run.result?.outcome).toBe("LOST");
  });

  it("LOST round then Play again: a lobby phase broadcast, a second start, a new ghost-index, and two round-ends in total", () => {
    const env = createEnv(noJumps);
    expect(env.host.start()).toBe("waiting");
    runRound({ host: env.host, fake: env.fake, clock: env.clock, scheduler: env.scheduler, maxTicks: MAX_TICKS });
    expect(roundEnds(env.fake.broadcasts)).toHaveLength(1);

    env.host.playAgain();
    expect(env.fake.broadcasts).toContainEqual({ k: "phase", ph: "lobby" });

    const privatesBeforeSecond = env.fake.privates.length;
    // The spec says "started". start() returns "waiting" here because three Phantoms must
    // join first, the same as for the first round. See the report.
    expect(env.host.start()).toBe("waiting");

    const second = runRound({ host: env.host, fake: env.fake, clock: env.clock, scheduler: env.scheduler, maxTicks: MAX_TICKS });
    expect(second.result).not.toBeNull();
    expect(env.fake.privates.slice(privatesBeforeSecond)).toContainEqual({
      to: HUMAN_ID,
      msg: { k: "ghost-index", ghost: 0, seats: SEATS },
    });
    expect(roundEnds(env.fake.broadcasts)).toHaveLength(2);
  });

  it("the same seed gives the same outcome and tick count on every run, for an ESCAPED and a LOST round", () => {
    const runOnce = (phantomJumps: PhantomJumps) => {
      const env = createEnv(phantomJumps);
      env.host.start();
      const run = runRound({ host: env.host, fake: env.fake, clock: env.clock, scheduler: env.scheduler, maxTicks: MAX_TICKS });
      return { outcome: run.result?.outcome, ticks: run.ticks };
    };

    const escapedFirst = runOnce(perfectJumps);
    expect(runOnce(perfectJumps)).toEqual(escapedFirst);
    expect(escapedFirst.outcome).toBe("ESCAPED");

    const lostFirst = runOnce(noJumps);
    expect(runOnce(noJumps)).toEqual(lostFirst);
    expect(lostFirst.outcome).toBe("LOST");
  });
});
