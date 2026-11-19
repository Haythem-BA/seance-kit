// The Simulation child. It runs `rounds` Ghost Run Rounds through createRoundHost with
// the fakes from tests/helpers/ghost-run-fakes.ts, and prints one JSON line with the
// SimResult fields on stdout. The argument is the SimParams JSON. Node runs this file
// with the override hook loaded (see simulate.ts), so constants.ts picks up overrides.
// This file never calls process.exit, so the stdout write is not cut off on a pipe.

import { createRng } from "../../games/ghost-run/rules/course.ts";
import { createRoundHost } from "../../games/ghost-run/host/round-host.ts";
import { DT_S } from "../../games/ghost-run/host/host-constants.ts";
import type { Json } from "../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";
import {
  createFakeClock,
  createFakeLink,
  createFakePhantomFactory,
  createFakeScheduler,
  runRound,
} from "../../tests/helpers/ghost-run-fakes.ts";
import type { FakeLink } from "../../tests/helpers/ghost-run-fakes.ts";
import { planJumps } from "./jump-plan.ts";
import type { Skill } from "./jump-plan.ts";
import { WORKER_MAX_TICKS } from "./limits.ts";
import type { SimParams, SimResult } from "./simulate.ts";

const ROOM = "SIM";

type RoundOutcome = {
  escaped: boolean;
  gap: number;
  snags: number;
  endedAt: number | null;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseParams(text: string | undefined): SimParams {
  if (text === undefined) throw new Error("Missing the SimParams argument");
  const value: unknown = JSON.parse(text);
  if (!isObject(value)) throw new Error("SimParams must be a JSON object");
  const { ghosts, rounds, seed, skill } = value;
  if (typeof ghosts !== "number" || !Number.isInteger(ghosts)) throw new Error("ghosts must be an integer");
  if (typeof rounds !== "number" || !Number.isInteger(rounds)) throw new Error("rounds must be an integer");
  if (typeof seed !== "number" || !Number.isInteger(seed)) throw new Error("seed must be an integer");
  if (!isObject(skill) || typeof skill.missRate !== "number" || typeof skill.timingErrorMs !== "number") {
    throw new Error("skill must have missRate and timingErrorMs numbers");
  }
  const parsed: Skill = { missRate: skill.missRate, timingErrorMs: skill.timingErrorMs };
  return { ghosts, rounds, seed, skill: parsed };
}

/** The ghost index the screen sent to a human at the deal. */
function ghostIndexOf(fake: FakeLink, id: number): number {
  for (const p of fake.privates) {
    const msg: Json = p.msg;
    if (p.to === id && isObject(msg) && msg.k === "ghost-index" && typeof msg.ghost === "number") {
      return msg.ghost;
    }
  }
  throw new Error(`Human ${String(id)} got no ghost-index`);
}

function playRound(params: SimParams, r: number): RoundOutcome {
  const rng = createRng(params.seed + r);
  const random = (): number => rng.next();
  const humans: PlayerEntry[] = Array.from({ length: params.ghosts }, (_, i) => ({
    id: i + 1,
    name: `Player ${String(i + 1)}`,
    slot: i + 1,
    st: "connected",
  }));
  const fake = createFakeLink(ROOM, humans);
  const clock = createFakeClock();
  const scheduler = createFakeScheduler();
  const host = createRoundHost({
    link: fake.link,
    now: clock.now,
    every: scheduler.every,
    random,
    newPhantom: createFakePhantomFactory(fake),
  });

  try {
    // The first draw from rng is the course seed, taken inside start().
    if (host.start() !== "started") throw new Error(`Round ${String(r)} did not start`);
    const state = host.view.state;
    if (state === null) throw new Error(`Round ${String(r)} has no state after start`);

    const plan = planJumps(params.ghosts, state.course, params.skill, random);
    const jobs = humans.map((human) => ({
      id: human.id,
      times: plan[ghostIndexOf(fake, human.id)] ?? [],
      next: 0,
      counter: 0,
    }));

    const run = runRound({
      host,
      fake,
      clock,
      scheduler,
      maxTicks: WORKER_MAX_TICKS,
      beforeTick: (t) => {
        // Send each jump on the Tick that is within half a step of its planned time.
        const now = host.view.state?.time ?? 0;
        for (const job of jobs) {
          while (job.next < job.times.length && now >= (job.times[job.next] ?? Infinity) - DT_S / 2) {
            job.counter += 1;
            job.next += 1;
            fake.sendInput(job.id, [job.counter, 0], t);
          }
        }
      },
    });

    const final = host.view.state;
    if (run.result === null || final === null || final.result === null) {
      throw new Error(`Round ${String(r)} did not end within ${String(WORKER_MAX_TICKS)} Ticks`);
    }
    return {
      escaped: final.result.outcome === "ESCAPED",
      gap: final.gap,
      snags: final.result.snags,
      endedAt: final.endedAt,
    };
  } finally {
    host.dispose();
  }
}

function simulate(params: SimParams): SimResult {
  let escaped = 0;
  let gapSum = 0;
  let snagSum = 0;
  let caughtSum = 0;
  let caught = 0;
  for (let r = 0; r < params.rounds; r += 1) {
    const outcome = playRound(params, r);
    if (outcome.escaped) escaped += 1;
    gapSum += outcome.gap;
    snagSum += outcome.snags;
    if (!outcome.escaped) {
      if (outcome.endedAt === null) throw new Error(`LOST Round ${String(r)} has no end time`);
      caughtSum += outcome.endedAt;
      caught += 1;
    }
  }
  return {
    escapeRate: escaped / params.rounds,
    avgEndGapM: gapSum / params.rounds,
    avgSnags: snagSum / params.rounds,
    avgTimeCaughtS: caught === 0 ? null : caughtSum / caught,
  };
}

function fail(message: string): void {
  process.stdout.write(`${JSON.stringify({ error: message })}\n`);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

function main(args: readonly string[]): void {
  try {
    const params = parseParams(args[2]);
    const result = simulate(params);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
}

main(process.argv);
