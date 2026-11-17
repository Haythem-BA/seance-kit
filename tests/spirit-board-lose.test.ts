// Requirement 13.5: four test Phantoms join before Start, the Round_Host counts them as
// four humans and deals one Role each. The Keeper's Phantom sends no tap and the Guide's
// Phantom sends no tilt, so the Candle burns down. The Round must be Lost, every Phantom
// must get the lost result, and each Beat_Window that ended before the Lost must be
// counted as exactly one Missed_Beat.

import { describe, expect, it } from "vitest";
import { BEAT_INTERVAL_MS, BEAT_LATE_MS, HOST_TICK_MS } from "../games/spirit-board/constants.ts";
import { parseHostMsg } from "../games/spirit-board/rules/wire.ts";
import { createGameDriver, phantomOf, waitUntil } from "./helpers/spirit-board-driver.ts";

const HOST_SEED = 20261204;
const BOT_SEED = 1031;
const MAX_ROUND_MS = 180_000; // the Candle lasts 180 000 ms and burns at least that fast
const REAL_LIMIT_MS = 30_000;

/** How many Beat_Windows (Beat j, j >= 1) ended before `rel` ms after the Round start. */
function windowsEndedBefore(rel: number): number {
  let n = 0;
  for (let j = 1; j * BEAT_INTERVAL_MS + BEAT_LATE_MS < rel; j += 1) n += 1;
  return n;
}

describe("Spirit Board: a whole Round is Lost", () => {
  it("is Lost when nobody taps and nobody tilts, with one Missed_Beat per ended Beat_Window", { timeout: 30_000 }, async () => {
    const realStart = performance.now();
    const d = await createGameDriver({ hostSeed: HOST_SEED, botSeed: BOT_SEED });
    const phantoms = await d.joinPhantoms(4);

    // Start: "share", 4 humans, one Role each.
    expect(d.host.humans()).toHaveLength(4);
    expect(d.host.start("share")).toBe("started");
    const first = d.host.view.state;
    if (first === null) throw new Error("no Round after Start");
    const holders = [first.holders.guide, first.holders.seer, first.holders.medium, first.holders.keeper];
    expect(new Set(holders).size).toBe(4);
    for (const id of holders) expect(phantoms.some((p) => p.id === id)).toBe(true);

    // The Medium's Phantom is a bot as in the win test. The Guide's Phantom sends no tilt
    // and the Keeper's Phantom sends no tap.
    const medium = phantomOf(phantoms, first.holders.medium);
    await waitUntil(() => phantoms.every((p) => p.privates.length >= 1), "every Phantom to get its first private");
    d.addBot(medium);

    // Play with no input until the Round ends.
    const roundStart = d.clock.now();
    while (d.host.view.phase === "playing") {
      if (d.clock.now() - roundStart > MAX_ROUND_MS) throw new Error("the Round did not end in time");
      await d.advance(HOST_TICK_MS);
    }
    const lostAt = d.clock.now();

    const end = d.host.view.state;
    if (end === null) throw new Error("no Round state at the end");
    expect(d.host.view.phase).toBe("lost");

    // The fixed seeds keep the Drift from completing the name.
    expect(end.spelled).not.toBe(end.name);
    expect(end.candle).toBeLessThanOrEqual(0);

    // Every Phantom received the lost result.
    await waitUntil(
      () =>
        phantoms.every((p) =>
          p.broadcasts.some((b) => {
            const m = parseHostMsg(b);
            return m !== null && m.k === "phase" && m.ph === "lost" && m.name === end.name;
          }),
        ),
      "every Phantom to get the lost result",
    );

    // Each Beat_Window that ended before the Lost is one Missed_Beat. Nobody tapped.
    const ended = windowsEndedBefore(lostAt - end.startedAt);
    expect(ended).toBeGreaterThan(0);
    expect(end.beats.missed).toBe(ended);
    expect(end.beats.offBeat).toBe(0);
    expect(end.beats.kept).toHaveLength(0);

    expect(performance.now() - realStart).toBeLessThan(REAL_LIMIT_MS);
  });
});
