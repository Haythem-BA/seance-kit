// Whole-round count tests for Ghost Run (ghost-run-players Requirements 2.1 to 2.6).
// One test each for 1, 2, 3 and 4 humans, with no Phantoms option. Each human sends a jump
// at the arrival time of its own ghost for each obstacle. The link, clock, scheduler and
// random source are fakes, so no socket, timer or DOM is used.

import { describe, expect, it } from "vitest";
import { DT_S } from "../games/ghost-run/host/host-constants.ts";
import { createRoundHost } from "../games/ghost-run/host/round-host.ts";
import { arrivalTime } from "../games/ghost-run/rules/wave.ts";
import type { Json, PlayerId } from "../kit/sync/messages.ts";
import type { PlayerEntry } from "../kit/sync/screen-link.ts";
import {
  createFakeClock,
  createFakeLink,
  createFakePhantomFactory,
  createFakeScheduler,
  runRound,
  seededRandom,
} from "./helpers/ghost-run-fakes.ts";

const MAX_TICKS = 10_000;
const ROOM = "COUNTS";
const SEED = 20261204;

/** The ghost index in a ghost-index message, or null for any other message. */
function ghostIndexOf(msg: Json): number | null {
  if (typeof msg !== "object" || msg === null || Array.isArray(msg)) return null;
  return msg.k === "ghost-index" && typeof msg.ghost === "number" ? msg.ghost : null;
}

function kindOf(msg: Json): Json | undefined {
  return typeof msg === "object" && msg !== null && !Array.isArray(msg) ? msg.k : undefined;
}

/**
 * Plays one whole round with `humanCount` humans and no Phantoms option. Each human sends
 * one jump per obstacle at the arrival time of its own ghost, with a Jump_Counter that
 * rises by 1 per jump.
 */
function playCountRound(humanCount: number) {
  const humans: PlayerEntry[] = Array.from({ length: humanCount }, (_, i) => ({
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
    random: seededRandom(SEED),
    newPhantom: createFakePhantomFactory(fake),
  });

  expect(host.start()).toBe("started");

  const state = host.view.state;
  if (state === null) throw new Error("The round did not start");

  // Each human's ghost index comes from the ghost-index message it was sent at the deal.
  const jobs = humans.map((human) => {
    const ghost = fake.privates
      .filter((p) => p.to === human.id)
      .map((p) => ghostIndexOf(p.msg))
      .find((g): g is number => g !== null);
    if (ghost === undefined) throw new Error(`Human ${String(human.id)} got no ghost-index`);
    return {
      id: human.id,
      times: state.course.map((obstacle) => arrivalTime(obstacle.t0, ghost)),
      next: 0,
      counter: 0,
    };
  });

  const run = runRound({
    host,
    fake,
    clock,
    scheduler,
    maxTicks: MAX_TICKS,
    beforeTick: (t) => {
      // host.view.state.time is the round time the Round_Host will record an input at.
      const now = host.view.state?.time ?? 0;
      for (const job of jobs) {
        // Send at the Tick nearest the arrival time, so the jump falls inside its window.
        while (job.next < job.times.length && now >= (job.times[job.next] ?? Infinity) - DT_S / 2) {
          job.counter += 1;
          job.next += 1;
          fake.sendInput(job.id, [job.counter, 0], t);
        }
      }
    },
  });

  return { run, fake, jobs };
}

function roundEnds(broadcasts: readonly Json[]): Json[] {
  return broadcasts.filter((m) => kindOf(m) === "round-end");
}

describe("Ghost Run whole-round counts, no Phantoms", () => {
  it("1 human: every jump is sent, the round ends within MAX_TICKS with one round-end of outcome ESCAPED", () => {
    const { run, jobs } = playCountRound(1);

    expect(jobs.every((j) => j.next === j.times.length)).toBe(true);
    expect(run.result).not.toBeNull();
    expect(run.ticks).toBeLessThan(MAX_TICKS);
    expect(roundEnds(run.messages.broadcasts)).toHaveLength(1);
    expect(roundEnds(run.messages.broadcasts)[0]).toMatchObject({ k: "round-end", outcome: "ESCAPED" });
  });

  it("2 humans: every jump is sent, the round ends within MAX_TICKS with one round-end of outcome ESCAPED", () => {
    const { run, jobs } = playCountRound(2);

    expect(jobs.every((j) => j.next === j.times.length)).toBe(true);
    expect(run.result).not.toBeNull();
    expect(run.ticks).toBeLessThan(MAX_TICKS);
    expect(roundEnds(run.messages.broadcasts)).toHaveLength(1);
    expect(roundEnds(run.messages.broadcasts)[0]).toMatchObject({ k: "round-end", outcome: "ESCAPED" });
  });

  it("3 humans: every jump is sent, the round ends within MAX_TICKS with one round-end of outcome ESCAPED", () => {
    const { run, jobs } = playCountRound(3);

    expect(jobs.every((j) => j.next === j.times.length)).toBe(true);
    expect(run.result).not.toBeNull();
    expect(run.ticks).toBeLessThan(MAX_TICKS);
    expect(roundEnds(run.messages.broadcasts)).toHaveLength(1);
    expect(roundEnds(run.messages.broadcasts)[0]).toMatchObject({ k: "round-end", outcome: "ESCAPED" });
  });

  it("4 humans: every jump is sent, the round ends within MAX_TICKS with one round-end of outcome ESCAPED", () => {
    const { run, jobs } = playCountRound(4);

    expect(jobs.every((j) => j.next === j.times.length)).toBe(true);
    expect(run.result).not.toBeNull();
    expect(run.ticks).toBeLessThan(MAX_TICKS);
    expect(roundEnds(run.messages.broadcasts)).toHaveLength(1);
    expect(roundEnds(run.messages.broadcasts)[0]).toMatchObject({ k: "round-end", outcome: "ESCAPED" });
  });
});
