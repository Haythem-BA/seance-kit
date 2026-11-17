// Requirement 13.4: four test Phantoms join before Start, the Round_Host counts them as
// four humans and deals one Role each. Phantom_Bots drive the Medium and the Keeper;
// steering code drives the Guide. The Round must be Won, with the right Clue_Sets going
// to the Seer only.

import { describe, expect, it } from "vitest";
import { FIELDS } from "../games/spirit-board/rules/board.ts";
import { matchSet } from "../games/spirit-board/rules/clues.ts";
import { DRIFT_SPEED, POINTER_MAX_SPEED, TILT_DEAD_ZONE, TILT_FULL_SPEED } from "../games/spirit-board/constants.ts";
import { guideVelocity, nextLetter } from "../games/spirit-board/rules/rules.ts";
import type { RoundState } from "../games/spirit-board/rules/rules.ts";
import { parseHostMsg } from "../games/spirit-board/rules/wire.ts";
import type { HostMsg, WireClue } from "../games/spirit-board/rules/wire.ts";
import { createGameDriver, phantomOf, waitUntil } from "./helpers/spirit-board-driver.ts";

const HOST_SEED = 20261204;
const BOT_SEED = 1031;
const STEER_MS = 200; // the Guide's tilt changes at most this often, in Screen time
const GAIN = 1 / 400; // Board units per ms of speed, per unit of distance
const MAX_ROUND_MS = 170_000; // the Candle lasts 180 000 ms
const REAL_LIMIT_MS = 30_000;

/** The integer tilt whose Pointer speed is closest to `want` (units/ms). */
function tiltFor(want: { x: number; y: number }): [number, number] {
  const mag = Math.hypot(want.x, want.y);
  let best: [number, number] = [0, 0];
  const err = (t: readonly [number, number]): number => {
    const v = guideVelocity([t[0], t[1]]);
    return Math.hypot(v.x - want.x, v.y - want.y);
  };
  let bestErr = err(best);
  if (mag === 0) return best;
  const size = TILT_DEAD_ZONE + (Math.min(mag, POINTER_MAX_SPEED) / POINTER_MAX_SPEED) * (TILT_FULL_SPEED - TILT_DEAD_ZONE);
  const ix = (want.x / mag) * size;
  const iy = (want.y / mag) * size;
  for (const x of [Math.floor(ix), Math.ceil(ix)]) {
    for (const y of [Math.floor(iy), Math.ceil(iy)]) {
      const e = err([x, y]);
      if (e < bestErr) {
        bestErr = e;
        best = [x, y];
      }
    }
  }
  return best;
}

/**
 * The Guide's steering: aim the Pointer at the centre of the Next_Letter's field and
 * cancel the Drift. A dark field is approached like any other; the hold only starts
 * counting once the Medium has lit it. After a Lock of the same letter (a double
 * letter) the Pointer first leaves the field, because the Lock blocks it until then.
 */
function steer(s: RoundState): [number, number] {
  const letter = nextLetter(s);
  if (letter === null) return [0, 0];
  const field = FIELDS.find((f) => f.id === letter);
  if (field === undefined) throw new Error(`no field for ${letter}`);
  const cx = (field.rect.x0 + field.rect.x1) / 2;
  const cy = (field.rect.y0 + field.rect.y1) / 2;
  const target = s.blocked === letter ? { x: cx, y: field.row === 0 ? 20 : 300 } : { x: cx, y: cy };
  let vx = (target.x - s.pointer.x) * GAIN - DRIFT_SPEED * Math.cos(s.drift.angle);
  let vy = (target.y - s.pointer.y) * GAIN - DRIFT_SPEED * Math.sin(s.drift.angle);
  const mag = Math.hypot(vx, vy);
  if (mag > POINTER_MAX_SPEED) {
    vx = (vx / mag) * POINTER_MAX_SPEED;
    vy = (vy / mag) * POINTER_MAX_SPEED;
  }
  return tiltFor({ x: vx, y: vy });
}

function hasClue(m: HostMsg): boolean {
  return m.k === "clues" || (m.k === "roles" && m.c !== undefined);
}

describe("Spirit Board: a whole Round is Won", () => {
  it("is Won with four test Phantoms, bots for the Medium and Keeper, and a steered Guide", { timeout: 30_000 }, async () => {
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

    const guide = phantomOf(phantoms, first.holders.guide);
    const seer = phantomOf(phantoms, first.holders.seer);
    const medium = phantomOf(phantoms, first.holders.medium);
    const keeper = phantomOf(phantoms, first.holders.keeper);
    await waitUntil(() => phantoms.every((p) => p.privates.length >= 1), "every Phantom to get its first private");
    d.addBot(medium);
    d.addBot(keeper);

    // Play: steer every 200 ms of Screen time until the Round ends.
    const roundStart = d.clock.now();
    while (d.host.view.phase === "playing") {
      if (d.clock.now() - roundStart > MAX_ROUND_MS) throw new Error("the Round did not end in time");
      const s = d.host.view.state;
      if (s === null) throw new Error("no Round state");
      const [x, y] = steer(s);
      await d.tilt(guide, x, y);
      await d.advance(STEER_MS);
    }

    const end = d.host.view.state;
    if (end === null) throw new Error("no Round state at the end");
    expect(d.host.view.phase).toBe("won");
    expect(end.spelled).toBe(end.name);

    // Every Phantom received the won result.
    await waitUntil(
      () =>
        phantoms.every((p) =>
          p.broadcasts.some((b) => {
            const m = parseHostMsg(b);
            return m !== null && m.k === "phase" && m.ph === "won" && m.name === end.name;
          }),
        ),
      "every Phantom to get the won result",
    );

    // The Seer's Clue_Sets: one for each Next_Letter, each with exactly one Real_Clue.
    const seerMsgs = seer.privates.map((p) => parseHostMsg(p)).filter((m): m is HostMsg => m !== null && hasClue(m));
    const sets: { n: number; m: number; c: WireClue[] }[] = [];
    for (const m of seerMsgs) {
      if (m.k === "roles" && m.c !== undefined && m.n !== undefined && m.m !== undefined) {
        sets.push({ n: m.n, m: m.m, c: m.c });
      } else if (m.k === "clues") sets.push({ n: m.n, m: m.m, c: m.c });
    }
    const letters = end.name.split("");
    for (let i = 0; i < letters.length; i += 1) {
      const letter = letters[i] as string;
      const forLetter = sets.filter((x) => x.n === i + 1);
      expect(forLetter.length, `Clue_Sets for letter ${i + 1}`).toBeGreaterThanOrEqual(1);
      for (const set of forLetter) {
        expect(set.m).toBe(letters.length);
        const real = set.c.filter((c) => c.f !== 1);
        expect(real, `Real_Clues for letter ${i + 1}`).toHaveLength(1);
        expect(matchSet((real[0] as WireClue).t)).toContain(letter);
        for (const fake of set.c.filter((c) => c.f === 1)) expect(matchSet(fake.t)).not.toContain(letter);
      }
      // The first Clue_Set of each Next_Letter is the one made with it: the Real_Clue alone.
      expect((forLetter[0] as { c: WireClue[] }).c).toHaveLength(1);
    }
    expect(sets.every((x) => x.n >= 1 && x.n <= letters.length)).toBe(true);
    expect(sets.map((x) => x.n)).toEqual([...sets.map((x) => x.n)].sort((a, b) => a - b));

    // No other Phantom received a Clue.
    for (const ph of [guide, medium, keeper]) {
      const all = [...ph.privates, ...ph.broadcasts].map((p) => parseHostMsg(p));
      expect(all.filter((m) => m !== null && hasClue(m))).toHaveLength(0);
    }
    for (const b of seer.broadcasts) {
      const m = parseHostMsg(b);
      expect(m === null || !hasClue(m)).toBe(true);
    }

    expect(performance.now() - realStart).toBeLessThan(REAL_LIMIT_MS);
  });
});
