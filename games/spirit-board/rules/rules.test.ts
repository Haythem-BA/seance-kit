import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { allClues, makeFakeClue, makeRealClue, matchSet } from "./clues.ts";
import { CLUE_MAX_LENGTH, CLUE_MAX_MATCHES } from "../constants.ts";
import { FIELDS, POINTER_RANGE, POINTER_START } from "./board.ts";
import type { Clue } from "./clues.ts";
import {
  BEAT_EARLY_MS,
  BEAT_LATE_MS,
  BURN_RATE,
  CANDLE_START_MS,
  DRIFT_CHANGE_MS,
  DRIFT_SPEED,
  LIGHT_TIME_MS,
  LOCK_HOLD_MS,
  MISS_COST_MS,
  OFF_BEAT_COST_MS,
  OFF_FLASH_COST_MS,
  POINTER_MAX_SPEED,
  SHAKE_WINDOW_MS,
  SIGNAL_GAP_MS,
  WRONG_LOCK_COST_MS,
} from "../constants.ts";
import { NAME_LIST } from "./names.ts";
import { seedRng } from "./random.ts";
import {
  ROLES,
  applyEvent,
  applyTilt,
  clueSet,
  dealRoles,
  guideVelocity,
  jointTilt,
  letterNumber,
  linkDown,
  nextLetter,
  phantomsNeeded,
  playersChanged,
  rolesOf,
  startRound,
  step,
} from "./rules.ts";
import type { Report, Role, RoundState, Seat, SeatMode } from "./rules.ts";
import type { PlayerId } from "../../../kit/sync/messages.ts";
import type { CandleCall } from "../test-arbitraries.ts";
import {
  beatScenarioArb,
  candleScenarioArb,
  letterArb,
  lockScenarioArb,
  nonClueTextArb,
  phantomIdsArb,
  roundStateArb,
  seatModeArb,
  seatsArb,
  seedArb,
  spelledArb,
  stepLengthArb,
  tiltValueArb,
} from "../test-arbitraries.ts";

const PHANTOM_IDS = [101, 102];

function seats(n: number): Seat[] {
  return Array.from({ length: n }, (_, i) => ({ id: i + 1, slot: i + 1 }));
}

function deal(humans: number, mode: SeatMode, seed = 7) {
  const phantoms = PHANTOM_IDS.slice(0, phantomsNeeded(humans, mode));
  const r = dealRoles(seats(humans), phantoms, mode, seedRng(seed));
  if (r === null) throw new Error("no deal");
  return r.holders;
}

function start(humans: number, mode: SeatMode, seed = 7, now = 5000) {
  const phantoms = PHANTOM_IDS.slice(0, phantomsNeeded(humans, mode));
  const r = startRound({ humans: seats(humans), phantoms, mode, seed, now });
  if (!r.ok) throw new Error(r.why);
  return r.state;
}

describe("Requirements 3.2-3.6, 3.11, 3.13: dealing examples", () => {
  it("3.11: 0 humans gives no-players", () => {
    expect(startRound({ humans: [], phantoms: [], mode: "share", seed: 1, now: 0 })).toEqual({
      ok: false,
      why: "no-players",
    });
    expect(dealRoles([], [], "fill", seedRng(1))).toBeNull();
  });

  it("3.1: a wrong Phantom count gives phantom-count", () => {
    const base = { mode: "fill" as const, seed: 1, now: 0 };
    expect(startRound({ ...base, humans: seats(1), phantoms: [101] })).toEqual({ ok: false, why: "phantom-count" });
    expect(startRound({ ...base, humans: seats(2), phantoms: [] })).toEqual({ ok: false, why: "phantom-count" });
    expect(startRound({ ...base, humans: seats(4), phantoms: [101] })).toEqual({ ok: false, why: "phantom-count" });
    expect(startRound({ ...base, humans: seats(2), phantoms: [101, 102, 103] })).toEqual({
      ok: false,
      why: "phantom-count",
    });
  });

  it("3.2: with 5 to 8 humans the 4 lowest Slots hold one Role each", () => {
    const humans: Seat[] = [
      { id: 10, slot: 6 },
      { id: 11, slot: 2 },
      { id: 12, slot: 8 },
      { id: 13, slot: 1 },
      { id: 14, slot: 5 },
      { id: 15, slot: 3 },
    ];
    const r = dealRoles(humans, [], "share", seedRng(3));
    const held = ROLES.map((role) => r?.holders[role]);
    expect(new Set(held)).toEqual(new Set([13, 11, 15, 14]));
    expect(held).toHaveLength(4);
  });

  it("3.3: with 4 humans each holds one Role and no Phantom is needed", () => {
    for (const mode of ["share", "fill"] as const) {
      expect(phantomsNeeded(4, mode)).toBe(0);
      const h = deal(4, mode);
      expect(new Set(ROLES.map((r) => h[r])).size).toBe(4);
    }
  });

  it("3.4: share with 2 humans gives Guide + Seer to one and Medium + Keeper to the other", () => {
    expect(phantomsNeeded(2, "share")).toBe(0);
    const guideHolders = new Set<PlayerId | null>();
    for (let seed = 0; seed < 40; seed += 1) {
      const h = deal(2, "share", seed);
      expect(h.guide).toBe(h.seer);
      expect(h.medium).toBe(h.keeper);
      expect(h.guide).not.toBe(h.medium);
      expect([1, 2]).toContain(h.guide);
      expect([1, 2]).toContain(h.medium);
      guideHolders.add(h.guide);
    }
    // The shuffle puts either human on Guide + Seer.
    expect(guideHolders.size).toBe(2);
  });

  it("3.4: share with 3 humans gives Medium + Keeper to one and Guide and Seer to the other two", () => {
    expect(phantomsNeeded(3, "share")).toBe(0);
    const pairHolders = new Set<PlayerId | null>();
    for (let seed = 0; seed < 40; seed += 1) {
      const h = deal(3, "share", seed);
      expect(h.medium).toBe(h.keeper);
      expect(h.guide).not.toBe(h.seer);
      expect(new Set(ROLES.map((r) => h[r])).size).toBe(3);
      expect(ROLES.every((r) => h[r] === 1 || h[r] === 2 || h[r] === 3)).toBe(true);
      pairHolders.add(h.medium);
    }
    // The shuffle puts every human on Medium + Keeper for some seed.
    expect(pairHolders).toEqual(new Set([1, 2, 3]));
  });

  it("3.5: 1 human gets Guide and Seer, Phantoms get Medium and Keeper", () => {
    for (const mode of ["share", "fill"] as const) {
      const h = deal(1, mode);
      expect(h).toEqual({ guide: 1, seer: 1, medium: 101, keeper: 102 });
    }
  });

  it("3.5: fill with 2 humans gives Guide and Seer to the humans, Medium and Keeper to Phantoms", () => {
    const h = deal(2, "fill");
    expect([1, 2]).toContain(h.guide);
    expect([1, 2]).toContain(h.seer);
    expect(h.guide).not.toBe(h.seer);
    expect(h.medium).toBe(101);
    expect(h.keeper).toBe(102);
  });

  it("3.5: fill with 3 humans gives the third human Medium or Keeper and the one Phantom the other", () => {
    const seen = new Set<Role>();
    for (let seed = 0; seed < 40; seed += 1) {
      const h = deal(3, "fill", seed);
      expect(new Set([h.guide, h.seer]).size).toBe(2);
      const humanRole: Role = h.medium === 101 ? "keeper" : "medium";
      const phantomRole: Role = humanRole === "keeper" ? "medium" : "keeper";
      expect(h[phantomRole]).toBe(101);
      expect([1, 2, 3]).toContain(h[humanRole]);
      expect(new Set([h.guide, h.seer, h[humanRole]]).size).toBe(3);
      seen.add(humanRole);
    }
    expect(seen.size).toBe(2);
  });

  it("3.13: Guide and Seer differ except with 1 human, or 2 humans in share", () => {
    for (let humans = 1; humans <= 8; humans += 1) {
      for (const mode of ["share", "fill"] as const) {
        for (let seed = 0; seed < 10; seed += 1) {
          const h = deal(humans, mode, seed);
          if (humans === 1 || (humans === 2 && mode === "share")) expect(h.guide).toBe(h.seer);
          else expect(h.guide).not.toBe(h.seer);
        }
      }
    }
  });

  it("3.6: no Phantom gets Guide or Seer", () => {
    for (let humans = 1; humans <= 8; humans += 1) {
      for (const mode of ["share", "fill"] as const) {
        for (let seed = 0; seed < 10; seed += 1) {
          const h = deal(humans, mode, seed);
          expect(PHANTOM_IDS).not.toContain(h.guide);
          expect(PHANTOM_IDS).not.toContain(h.seer);
        }
      }
    }
  });

  it("3.1: the same arguments give the same deal", () => {
    expect(deal(3, "share", 99)).toEqual(deal(3, "share", 99));
  });
});

describe("Requirement 3.9: dealing follows the seat table", () => {
  it("3.9: for any Seat list, Seat_Mode, Phantom ids and seed the deal follows criteria 3.1-3.6 and 3.13", () => {
    // Feature: spirit-board, Property 1: Dealing follows the seat table
    fc.assert(
      fc.property(seatsArb, seatModeArb, phantomIdsArb, seedArb, (humans, mode, phantomPool, seed) => {
        const phantoms = phantomPool.slice(0, phantomsNeeded(humans.length, mode));
        const result = dealRoles(humans, phantoms, mode, seedRng(seed));
        expect(result).not.toBeNull();
        const h = (result as NonNullable<typeof result>).holders;

        // The same arguments give a deep-equal result (3.1).
        expect(dealRoles(humans, phantoms, mode, seedRng(seed))).toEqual(result);

        // Every Role has exactly one holder, a human or a Phantom of this deal (3.1).
        const humanIds = humans.map((s) => s.id);
        const known = new Set<PlayerId>([...humanIds, ...phantoms]);
        for (const role of ROLES) expect(known.has(h[role] as PlayerId)).toBe(true);

        // No Phantom holds Guide or Seer (3.6).
        expect(phantoms).not.toContain(h.guide);
        expect(phantoms).not.toContain(h.seer);

        // Guide and Seer share a holder only with 1 human, or 2 humans in "share" (3.13).
        if (humans.length === 1 || (humans.length === 2 && mode === "share")) expect(h.guide).toBe(h.seer);
        else expect(h.guide).not.toBe(h.seer);

        const holderSet = new Set(ROLES.map((r) => h[r]));
        const n = humans.length;

        if (n >= 5) {
          // The 4 lowest Slots hold one Role each (3.2).
          const lowest = humans
            .slice()
            .sort((a, b) => a.slot - b.slot)
            .slice(0, 4)
            .map((s) => s.id);
          expect(holderSet.size).toBe(4);
          expect(holderSet).toEqual(new Set(lowest));
        } else if (n === 4) {
          // Each human holds one Role, no Phantom (3.3).
          expect(phantoms).toHaveLength(0);
          expect(holderSet.size).toBe(4);
          expect(holderSet).toEqual(new Set(humanIds));
        } else if (n === 1) {
          // The human is Guide and Seer, Phantoms hold Medium and Keeper (3.5).
          expect(h).toEqual({ guide: humanIds[0], seer: humanIds[0], medium: phantoms[0], keeper: phantoms[1] });
        } else if (mode === "share") {
          // All Roles go to humans along the Role_Pairs (3.4).
          expect(phantoms).toHaveLength(0);
          expect(holderSet).toEqual(new Set(humanIds));
          expect(h.medium).toBe(h.keeper);
          if (n === 2) {
            expect(h.guide).toBe(h.seer);
            expect(h.guide).not.toBe(h.medium);
          } else {
            expect(h.guide).not.toBe(h.seer);
            expect(holderSet.size).toBe(3);
          }
        } else if (n === 2) {
          // fill: the humans are Guide and Seer, Phantoms hold Medium and Keeper (3.5).
          expect(new Set([h.guide, h.seer])).toEqual(new Set(humanIds));
          expect(h.medium).toBe(phantoms[0]);
          expect(h.keeper).toBe(phantoms[1]);
        } else {
          // fill with 3: Guide, Seer and one of Medium or Keeper go to the 3 humans, the Phantom holds the other (3.5).
          const phantomRole: Role = h.medium === phantoms[0] ? "medium" : "keeper";
          const humanRole: Role = phantomRole === "medium" ? "keeper" : "medium";
          expect(h[phantomRole]).toBe(phantoms[0]);
          expect(new Set([h.guide, h.seer, h[humanRole]])).toEqual(new Set(humanIds));
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe("rolesOf, clueSet, nextLetter", () => {
  it("rolesOf returns a holder's Roles in ROLES order and none for a Watcher", () => {
    const s = start(1, "fill");
    expect(rolesOf(s, 1)).toEqual(["guide", "seer"]);
    expect(rolesOf(s, 101)).toEqual(["medium"]);
    expect(rolesOf(s, 102)).toEqual(["keeper"]);
    expect(rolesOf(s, 555)).toEqual([]);
    const t = start(2, "share");
    for (const id of [1, 2]) {
      const roles = rolesOf(t, id);
      expect(roles).toEqual(ROLES.filter((r) => roles.includes(r)));
    }
  });

  it("clueSet gives the Real_Clue alone until a Fake_Clue is shown, then orders it", () => {
    const s = start(1, "fill");
    expect(clueSet(s)).toEqual([{ text: s.clues.real.text, letters: s.clues.real.letters, fake: false }]);
    const fake = { text: "top row, far left", letters: ["A", "B", "C"] };
    const first = { ...s, clues: { ...s.clues, fake, fakeShown: true, fakeFirst: true } };
    const last = { ...s, clues: { ...s.clues, fake, fakeShown: true, fakeFirst: false } };
    expect(clueSet(first).map((c) => c.fake)).toEqual([true, false]);
    expect(clueSet(last).map((c) => c.fake)).toEqual([false, true]);
  });

  it("nextLetter is the letter after the Spelled_Letters, null when complete", () => {
    const s = start(1, "fill");
    expect(nextLetter(s)).toBe(s.name.charAt(0));
    expect(nextLetter({ ...s, spelled: s.name.slice(0, 2) })).toBe(s.name.charAt(2));
    expect(nextLetter({ ...s, spelled: s.name })).toBeNull();
  });
});

describe("Requirements 4.8, 5.9, 6.1, 7.9, 8.1: a Round starts in the defined state", () => {
  it("starts with the defined values", () => {
    const now = 12_345;
    const s = start(1, "fill", 42, now);
    expect(s.phase).toBe("playing");
    expect(s.startedAt).toBe(now);
    expect(NAME_LIST).toContain(s.name);
    expect(s.spelled).toBe("");
    expect(s.candle).toBe(180_000);
    expect(s.candle).toBe(CANDLE_START_MS);
    expect(s.pointer).toEqual(POINTER_START);
    expect(s.pointer).toEqual({ x: 500, y: 300 });
    expect(s.tilt).toEqual([0, 0]);
    expect(s.shake.open).toBeNull();
    expect(s.litUntil).toBeLessThanOrEqual(now);
    expect(s.hold).toEqual({ letter: null, ms: 0 });
    expect(s.blocked).toBeNull();
    expect(s.drift.nextAt).toBeGreaterThan(now);
    expect(s.shake.nextAt).toBeGreaterThanOrEqual(now + 6000);
    expect(s.shake.nextAt).toBeLessThan(now + 12_000);
  });

  it("5.9: draws 6 distinct sorted Dark_Letters with at least one letter of the name", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const s = start(1, "fill", seed);
      expect(s.dark).toHaveLength(6);
      expect(new Set(s.dark).size).toBe(6);
      expect(s.dark).toEqual([...s.dark].sort());
      expect(s.dark.every((l) => /^[A-Z]$/.test(l))).toBe(true);
      expect(s.dark.some((l) => s.name.includes(l))).toBe(true);
    }
  });

  it("6.1: the first Clue_Set holds a Real_Clue with the first letter and a pending Fake_Clue only if drawn", () => {
    const withFake = new Set<boolean>();
    for (let seed = 0; seed < 60; seed += 1) {
      const s = start(1, "fill", seed, 1000);
      expect(s.clues.real.letters).toContain(s.name.charAt(0));
      expect(s.clues.fakeShown).toBe(false);
      expect(s.clues.madeAt).toBe(1000);
      expect(clueSet(s)).toHaveLength(1);
      if (s.clues.fake !== null) {
        expect(s.clues.fake.letters).not.toContain(s.name.charAt(0));
        expect(s.clues.fakeAt).toBeGreaterThanOrEqual(1000 + 5000);
        expect(s.clues.fakeAt).toBeLessThan(1000 + 15_000);
      } else {
        expect(s.clues.fakeAt).toBeNull();
      }
      withFake.add(s.clues.fake !== null);
    }
    expect(withFake.size).toBe(2);
  });

  it("the same arguments give a deep-equal state", () => {
    expect(start(3, "share", 5, 100)).toEqual(start(3, "share", 5, 100));
  });
});

describe("Requirement 6.6: every Clue is well formed", () => {
  it("6.6: Real_Clues and Fake_Clues have a listed text of 1-40 characters and 1-3 distinct letters, with the Next_Letter only in the Real_Clue", () => {
    // Feature: spirit-board, Property 8: Every Clue is well formed
    const listedTexts = new Set(allClues().map((c) => c.text));
    fc.assert(
      fc.property(spelledArb, seedArb, ({ name, spelled }, seed) => {
        const next = name.charAt(spelled.length);
        const real = makeRealClue(next, seedRng(seed));
        const fake = makeFakeClue(next, real.clue, real.rng);

        for (const clue of [real.clue, fake.clue]) {
          expect(listedTexts.has(clue.text)).toBe(true);
          expect(clue.text.length).toBeGreaterThanOrEqual(1);
          expect(clue.text.length).toBeLessThanOrEqual(CLUE_MAX_LENGTH);
          expect(clue.letters.length).toBeGreaterThanOrEqual(1);
          expect(clue.letters.length).toBeLessThanOrEqual(CLUE_MAX_MATCHES);
          expect(new Set(clue.letters).size).toBe(clue.letters.length);
          for (const l of clue.letters) expect(l).toMatch(/^[A-Z]$/);
        }
        expect(real.clue.letters).toContain(next);
        expect(fake.clue.letters).not.toContain(next);
      }),
      { numRuns: 200 },
    );
  });
});

describe("Requirement 6.7: a Clue's text alone gives its Match_Set", () => {
  it("6.7: matchSet(text) equals the letters of every Clue the makers and allClues return", () => {
    // Feature: spirit-board, Property 9: A Clue's text alone gives its Match_Set
    fc.assert(
      fc.property(letterArb, seedArb, (letter, seed) => {
        const real = makeRealClue(letter, seedRng(seed));
        const fake = makeFakeClue(letter, real.clue, real.rng);
        for (const clue of [real.clue, fake.clue, ...allClues()]) {
          expect(matchSet(clue.text)).toEqual(clue.letters);
        }
      }),
      { numRuns: 100 },
    );
  });

  it("6.7: matchSet returns null for any string that is not a text of allClues", () => {
    // Feature: spirit-board, Property 9: A Clue's text alone gives its Match_Set
    const texts = allClues().map((c) => c.text);
    fc.assert(
      fc.property(nonClueTextArb(texts), (text) => {
        expect(matchSet(text)).toBeNull();
      }),
      { numRuns: 300 },
    );
  });
});

const EMPTY_REPORT = {
  wrongLock: null,
  offBeat: 0,
  missed: 0,
  offFlash: 0,
  beat: null,
  signal: false,
  cluesChanged: false,
  ended: null,
};

/** The same Round with every Beat already cued and judged, so that Beats do not touch the Candle or the reports. */
function noBeats(s: RoundState): RoundState {
  return { ...s, beats: { ...s.beats, cued: 1_000_000, judged: 1_000_000 } };
}

/** A Round with the Drift fixed (no change for a long time) at `angle`, and no Beats to judge. */
function steady(angle = 0, now = 5000): RoundState {
  const s = start(1, "fill", 42, now);
  return noBeats({ ...s, drift: { angle, nextAt: now + 10_000_000 } });
}

describe("Requirement 4.2: Guide velocity", () => {
  it("4.2: the move goes right for x > 0, left for x < 0, down for y > 0, up for y < 0", () => {
    expect(guideVelocity([10, 0]).x).toBeGreaterThan(0);
    expect(guideVelocity([-10, 0]).x).toBeLessThan(0);
    expect(guideVelocity([0, 10]).y).toBeGreaterThan(0);
    expect(guideVelocity([0, -10]).y).toBeLessThan(0);
    expect(guideVelocity([10, 0]).y).toBe(0);
    expect(guideVelocity([0, -10]).x).toBe(0);
    expect(guideVelocity([-10, 0]).y).toBe(0);
  });

  it("4.2: the speed is 0 at 4 degrees, half the maximum at 17, and the maximum at 30", () => {
    expect(guideVelocity([4, 0])).toEqual({ x: 0, y: 0 });
    expect(guideVelocity([0, -4])).toEqual({ x: 0, y: 0 });
    expect(guideVelocity([2, 3])).toEqual({ x: 0, y: 0 });
    expect(guideVelocity([17, 0]).x).toBeCloseTo(POINTER_MAX_SPEED / 2, 12);
    expect(guideVelocity([0, 17]).y).toBeCloseTo(POINTER_MAX_SPEED / 2, 12);
    expect(guideVelocity([30, 0]).x).toBeCloseTo(POINTER_MAX_SPEED, 12);
    expect(guideVelocity([0, -30]).y).toBeCloseTo(-POINTER_MAX_SPEED, 12);
  });

  it("4.2: the speed rises between 4 and 30 degrees and stays at the maximum above 30", () => {
    const speed = (t: [number, number]) => Math.hypot(guideVelocity(t).x, guideVelocity(t).y);
    expect(speed([5, 0])).toBeGreaterThan(0);
    expect(speed([10, 0])).toBeGreaterThan(speed([5, 0]));
    expect(speed([29, 0])).toBeGreaterThan(speed([10, 0]));
    expect(speed([29, 0])).toBeLessThan(POINTER_MAX_SPEED);
    expect(speed([60, 0])).toBeCloseTo(POINTER_MAX_SPEED, 12);
    expect(speed([90, 90])).toBeCloseTo(POINTER_MAX_SPEED, 12);
    // the size is the length of (x, y): a diagonal tilt of 3,4 is size 5
    expect(speed([3, 4])).toBeCloseTo(speed([5, 0]), 12);
  });
});

describe("Requirements 4.2, 4.3, 4.7: moving the Pointer", () => {
  it("4.2: a held tilt moves the Pointer by speed x step length, the same at any frame rate", () => {
    const s0 = applyTilt(steady(0), 1, [17, 0]);
    const once = step(s0, 6000, 100).state;
    expect(once.pointer.x).toBeCloseTo(500 + (POINTER_MAX_SPEED / 2 + DRIFT_SPEED) * 100, 9);
    expect(once.pointer.y).toBeCloseTo(300, 9);
    let split = s0;
    for (let i = 1; i <= 5; i += 1) split = step(split, 5000 + i * 20, 20).state;
    expect(split.pointer.x).toBeCloseTo(once.pointer.x, 9);
    expect(split.pointer.y).toBeCloseTo(once.pointer.y, 9);
  });

  it("4.3: with no tilt a Drift step is at most 0.5 x POINTER_MAX_SPEED x dt", () => {
    expect(DRIFT_SPEED).toBeLessThanOrEqual(0.5 * POINTER_MAX_SPEED);
    for (const angle of [0, 1, Math.PI / 2, 3, Math.PI, 5, 6.2]) {
      for (const dt of [1, 20, 250]) {
        const s = steady(angle);
        const p = step(s, 6000, dt).state.pointer;
        expect(Math.hypot(p.x - 500, p.y - 300)).toBeLessThanOrEqual(0.5 * POINTER_MAX_SPEED * dt + 1e-9);
        expect(Math.hypot(p.x - 500, p.y - 300)).toBeGreaterThan(0);
      }
    }
  });

  it("4.3: the Drift keeps its direction until drift.nextAt, then draws a new one", () => {
    const s = start(1, "fill", 42, 5000);
    const before = step(s, 5000 + DRIFT_CHANGE_MS - 1, 20).state;
    expect(before.drift).toEqual(s.drift);
    expect(before.rng).toBe(s.rng);
    const at = step(s, 5000 + DRIFT_CHANGE_MS, 20).state;
    expect(at.drift.nextAt).toBe(5000 + 2 * DRIFT_CHANGE_MS);
    expect(at.drift.angle).not.toBe(s.drift.angle);
    expect(at.drift.angle).toBeGreaterThanOrEqual(0);
    expect(at.drift.angle).toBeLessThan(2 * Math.PI);
    expect(at.rng).not.toBe(s.rng);
  });

  it("4.4: the Pointer stops at the Pointer_Range edges, edges included (spirit-board-look 9.10)", () => {
    const right = step(applyTilt(steady(0), 1, [90, 0]), 6000, 100_000).state;
    expect(right.pointer.x).toBe(POINTER_RANGE.x1);
    const left = step(applyTilt(steady(Math.PI), 1, [-90, 0]), 6000, 100_000).state;
    expect(left.pointer.x).toBe(POINTER_RANGE.x0);
    const down = step(applyTilt(steady(0), 1, [0, 90]), 6000, 100_000).state;
    expect(down.pointer.y).toBe(POINTER_RANGE.y1);
    const up = step(applyTilt(steady(0), 1, [0, -90]), 6000, 100_000).state;
    expect(up.pointer.y).toBe(POINTER_RANGE.y0);
  });
});

describe("Requirements 4.4, 4.7: the Pointer never leaves the Pointer_Range (spirit-board-look 9.10)", () => {
  it("4.4, 4.7: for any Round_State, tilt, Drift and step length the Pointer stays in the Pointer_Range [40, 960] x [70, 560], and a step counting as 0 leaves it unchanged", () => {
    // Feature: spirit-board, Property 4: The Pointer never leaves the Board
    fc.assert(
      fc.property(roundStateArb, tiltValueArb, stepLengthArb, ({ state, now }, tilt, stepMs) => {
        const tilted = applyTilt(state, state.holders.guide as number, tilt);
        expect(tilted.tilt).toEqual(tilt);
        const { pointer } = step(tilted, now, stepMs).state;
        expect(Number.isNaN(pointer.x) || Number.isNaN(pointer.y)).toBe(false);
        expect(pointer.x).toBeGreaterThanOrEqual(POINTER_RANGE.x0);
        expect(pointer.x).toBeLessThanOrEqual(POINTER_RANGE.x1);
        expect(pointer.y).toBeGreaterThanOrEqual(POINTER_RANGE.y0);
        expect(pointer.y).toBeLessThanOrEqual(POINTER_RANGE.y1);
        if (!(Number.isFinite(stepMs) && stepMs > 0)) {
          // A generated Pointer outside the Pointer_Range (the arbitrary draws over the whole Board)
          // moves to its nearest edge; one inside it stays where it is.
          const { x, y } = tilted.pointer;
          expect(pointer).toEqual({
            x: Math.min(Math.max(x, POINTER_RANGE.x0), POINTER_RANGE.x1),
            y: Math.min(Math.max(y, POINTER_RANGE.y0), POINTER_RANGE.y1),
          });
        }
      }),
      { numRuns: 500 },
    );
  });
});

describe("Requirements 4.1, 4.5, 4.9: applyTilt", () => {
  it("4.1: a valid Tilt_Value from the Guide becomes the current tilt", () => {
    const s = steady();
    expect(applyTilt(s, 1, [12, -7]).tilt).toEqual([12, -7]);
    expect(applyTilt(s, 1, [90, -90]).tilt).toEqual([90, -90]);
    expect(applyTilt(s, 1, [0, 0]).tilt).toEqual([0, 0]);
    expect(s.tilt).toEqual([0, 0]);
  });

  it("4.5: a tilt from a Player who is not the Guide changes nothing", () => {
    const s = steady();
    expect(applyTilt(s, 101, [30, 30])).toBe(s);
    expect(applyTilt(s, 102, [30, 30])).toBe(s);
    expect(applyTilt(s, 999, [30, 30])).toBe(s);
    const t = start(4, "share", 3);
    const notGuide = ROLES.map((r) => t.holders[r] as number).filter((id) => id !== t.holders.guide);
    for (const id of notGuide) expect(applyTilt(t, id, [20, 20])).toBe(t);
  });

  it("4.9: a payload that is not two whole numbers from -90 to 90 changes nothing", () => {
    const s = steady();
    const broken: unknown[] = [
      null,
      undefined,
      "12,3",
      12,
      {},
      { 0: 1, 1: 2, length: 2 },
      [],
      [1],
      [1, 2, 3],
      [1.5, 2],
      [1, 0.1],
      [Number.NaN, 0],
      [0, Number.POSITIVE_INFINITY],
      [Number.NEGATIVE_INFINITY, 0],
      [91, 0],
      [0, -91],
      ["1", 2],
      [1, null],
      [[1], 2],
    ];
    for (const v of broken) expect(applyTilt(s, 1, v)).toBe(s);
  });

  it("4.9: a broken payload keeps the earlier tilt", () => {
    const s = applyTilt(steady(), 1, [10, 10]);
    expect(applyTilt(s, 1, [Number.NaN, 0])).toBe(s);
    expect(s.tilt).toEqual([10, 10]);
  });
});

describe("Requirement 4.7: the step length", () => {
  it("4.7: negative, NaN and Infinity step lengths count as 0 ms", () => {
    const s = applyTilt(steady(), 1, [30, 30]);
    for (const len of [-5, -1e9, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const r = step(s, 6000, len);
      expect(r.state).toBe(s);
      expect(r.report).toEqual(EMPTY_REPORT);
    }
    const zero = step(s, 6000, 0);
    expect(zero.state.pointer).toEqual({ x: 500, y: 300 });
    expect(zero.state.candle).toBe(CANDLE_START_MS);
  });

  it("4.7: a step of 0 ms still changes the Drift when its time has come", () => {
    const s = noBeats(start(1, "fill", 42, 5000));
    const r = step(s, s.drift.nextAt, Number.NaN);
    expect(r.state.pointer).toEqual(s.pointer);
    expect(r.state.candle).toBe(s.candle);
    expect(r.state.drift.nextAt).toBe(s.drift.nextAt + DRIFT_CHANGE_MS);
  });
});

describe("Requirements 8.2, 9.2: burn and the Lost check", () => {
  it("8.2: the Candle burns by the step length", () => {
    const s = steady();
    expect(step(s, 5020, 20).state.candle).toBe(CANDLE_START_MS - 20);
    expect(step(s, 5020, 20).report).toEqual(EMPTY_REPORT);
  });

  it("8.2, 9.2: the Candle reaches 0 at start + 180000 ms and the Phase becomes Lost in that call", () => {
    const startAt = 5000;
    let s = steady(0, startAt);
    let now = startAt;
    let ended: unknown = null;
    for (let i = 0; i < 9000; i += 1) {
      now += 20;
      const r = step(s, now, 20);
      s = r.state;
      if (r.report.ended !== null) {
        ended = { at: now, report: r.report.ended };
        expect(s.candle).toBe(0);
        expect(s.phase).toBe("lost");
      } else {
        expect(s.phase).toBe("playing");
        expect(s.candle).toBeGreaterThan(0);
      }
    }
    expect(ended).toEqual({ at: startAt + 180_000, report: "lost" });
  });

  it("9.2: a step that takes the Candle below 0 gives Lost with ended: lost", () => {
    const r = step(steady(), 400_000, 400_000);
    expect(r.state.phase).toBe("lost");
    expect(r.report.ended).toBe("lost");
    expect(r.state.candle).toBeLessThan(0);
  });

  it("9.3: a call with the whole name spelled and the Candle at 0 gives Won, not Lost", () => {
    const s0 = steady();
    const s = { ...s0, spelled: s0.name, candle: 10 };
    const r = step(s, 6000, 20);
    expect(r.state.phase).toBe("won");
    expect(r.report.ended).toBe("won");
  });

  it("9.8: step and applyTilt return the same state in Won and Lost", () => {
    for (const phase of ["won", "lost"] as const) {
      const s = { ...steady(), phase };
      const r = step(s, 9999, 20);
      expect(r.state).toBe(s);
      expect(r.report).toEqual(EMPTY_REPORT);
      expect(applyTilt(s, 1, [20, 20])).toBe(s);
    }
  });
});

// ---- Holding, Locks, Won and the Clue_Set changes (task 7.8) ----

const REAL_CLUE: Clue = { text: "top row, far left", letters: ["A", "B", "C"] };
const FAKE_CLUE: Clue = { text: "bottom row, far left", letters: ["N", "O", "P"] };
const CENTRE = { x: 500, y: 300 };

/** A Round for Lock tests: the Drift points down, no Dark_Letters, a known Clue_Set without a Fake_Clue. */
function lockBase(name: string, spelled: string, over: Partial<RoundState> = {}): RoundState {
  return {
    ...steady(Math.PI / 2, 5000),
    name,
    spelled,
    dark: [],
    litUntil: 0,
    clues: { real: REAL_CLUE, fake: null, fakeAt: null, fakeFirst: false, fakeShown: false, madeAt: 5000 },
    ...over,
  };
}

/** Put the Pointer near the top of a field, so that 2000 ms of Drift (60 units down) keeps it inside. */
function placeOn(s: RoundState, id: string): RoundState {
  const field = FIELDS.find((f) => f.id === id);
  if (field === undefined) throw new Error(id);
  return { ...s, pointer: { x: (field.rect.x0 + field.rect.x1) / 2, y: field.rect.y0 + 5 } };
}

function away(s: RoundState): RoundState {
  return { ...s, pointer: { ...CENTRE } };
}

describe("Requirements 5.1-5.6, 5.12: holding and Locking", () => {
  it("5.1: a letter is Locked in the step that brings the hold to exactly 2000 ms, not before", () => {
    const s = placeOn(lockBase("AGNES", ""), "A");
    const a = step(s, 6000, LOCK_HOLD_MS - 1);
    expect(a.state.spelled).toBe("");
    expect(a.state.hold).toEqual({ letter: "A", ms: LOCK_HOLD_MS - 1 });
    const b = step(a.state, 6001, 1);
    expect(b.state.spelled).toBe("A");
    expect(b.state.hold).toEqual({ letter: null, ms: 0 });
    expect(step(s, 7000, LOCK_HOLD_MS).state.spelled).toBe("A");
  });

  it("5.1: the hold adds up over many small steps", () => {
    let s = placeOn(lockBase("AGNES", ""), "A");
    for (let i = 1; i < 100; i += 1) s = step(s, 5000 + i * 20, 20).state;
    expect(s.spelled).toBe("");
    expect(s.hold.ms).toBe(1980);
    s = step(s, 7000, 20).state;
    expect(s.spelled).toBe("A");
  });

  it("5.2: a correct Lock appends the letter and costs nothing", () => {
    const s = placeOn(lockBase("AGNES", "AG"), "N");
    const r = step(s, 7000, LOCK_HOLD_MS);
    expect(r.state.spelled).toBe("AGN");
    expect(r.state.candle).toBe(s.candle - LOCK_HOLD_MS);
    expect(r.report.wrongLock).toBeNull();
  });

  it("5.3: a wrong Lock costs 10000 ms once and leaves spelled alone", () => {
    const s = placeOn(lockBase("AGNES", "AG"), "Z");
    const r = step(s, 7000, LOCK_HOLD_MS);
    expect(r.state.spelled).toBe("AG");
    expect(r.state.candle).toBe(s.candle - WRONG_LOCK_COST_MS - LOCK_HOLD_MS);
    // Staying on the letter costs no second time (5.4 blocks it).
    let t = r.state;
    for (let i = 1; i <= 10; i += 1) t = step(t, 7000 + i * 20, 20).state;
    expect(t.candle).toBe(r.state.candle - 200);
    expect(t.spelled).toBe("AG");
  });

  it("5.12: wrongLock is reported only in the call of the wrong Lock", () => {
    const s = placeOn(lockBase("AGNES", "AG"), "Z");
    const before = step(s, 6000, LOCK_HOLD_MS - 1);
    expect(before.report.wrongLock).toBeNull();
    const at = step(before.state, 6001, 1);
    expect(at.report.wrongLock).toBe("Z");
    const after = step(at.state, 6021, 20);
    expect(after.report.wrongLock).toBeNull();
    expect(after.report).toEqual(EMPTY_REPORT);
  });

  it("5.4: OTTO's double T needs the Pointer to leave the field and come back", () => {
    const s0 = placeOn(lockBase("OTTO", "O"), "T");
    const first = step(s0, 7000, LOCK_HOLD_MS);
    expect(first.state.spelled).toBe("OT");
    // Stay on T for 2000 ms in small steps: nothing counts and nothing is Locked.
    let s = placeOn(first.state, "T");
    for (let i = 1; i <= 100; i += 1) {
      const r = step(s, 7000 + i * 20, 20);
      s = r.state;
      expect(s.hold).toEqual({ letter: null, ms: 0 });
      expect(r.report.wrongLock).toBeNull();
    }
    expect(s.spelled).toBe("OT");
    // Leave, come back, hold from 0.
    s = step(away(s), 9100, 20).state;
    expect(s.blocked).toBeNull();
    s = placeOn(s, "T");
    const back = step(s, 9200, LOCK_HOLD_MS - 1);
    expect(back.state.spelled).toBe("OT");
    expect(back.state.hold).toEqual({ letter: "T", ms: LOCK_HOLD_MS - 1 });
    expect(step(back.state, 9201, 1).state.spelled).toBe("OTT");
  });

  it("5.5: leaving the field resets the hold", () => {
    const s = placeOn(lockBase("AGNES", ""), "A");
    const held = step(s, 5500, 500).state;
    expect(held.hold).toEqual({ letter: "A", ms: 500 });
    const left = step(away(held), 5520, 20).state;
    expect(left.hold).toEqual({ letter: null, ms: 0 });
    const back = step(placeOn(left, "A"), 5540, LOCK_HOLD_MS - 500).state;
    expect(back.spelled).toBe("");
    expect(back.hold.ms).toBe(LOCK_HOLD_MS - 500);
  });

  it("5.5: the Screen time reaching litUntil on a Dark_Letter resets the hold", () => {
    const s = placeOn(lockBase("OTTO", "O", { dark: ["T"], litUntil: 6000 }), "T");
    const lit = step(s, 5500, 500).state;
    expect(lit.hold).toEqual({ letter: "T", ms: 500 });
    const dark = step(placeOn(lit, "T"), 6000, 500).state;
    expect(dark.hold).toEqual({ letter: null, ms: 0 });
    const still = step(placeOn(dark, "T"), 6500, 2000).state;
    expect(still.spelled).toBe("O");
    expect(still.hold).toEqual({ letter: null, ms: 0 });
    // Lit again: the hold counts from 0.
    const relit = step(placeOn({ ...still, litUntil: 99_999 }, "T"), 7000, 1500).state;
    expect(relit.hold).toEqual({ letter: "T", ms: 1500 });
  });

  it("5.5: a Dark_Letter that is lit can be Locked while now < litUntil", () => {
    const s = placeOn(lockBase("OTTO", "O", { dark: ["T"], litUntil: 9000 }), "T");
    expect(step(s, 7000, LOCK_HOLD_MS).state.spelled).toBe("OT");
  });

  it("5.6: YES, NO and empty space count no hold and Lock nothing", () => {
    for (const id of ["YES", "NO", null] as const) {
      let s = lockBase("AGNES", "");
      for (let i = 0; i < 3; i += 1) {
        s = id === null ? away(s) : placeOn(s, id);
        const r = step(s, 6000 + i * 2400, 2400);
        s = r.state;
        expect(s.hold).toEqual({ letter: null, ms: 0 });
        expect(s.spelled).toBe("");
        expect(r.report.wrongLock).toBeNull();
        expect(s.candle).toBe(CANDLE_START_MS - 2400 * (i + 1));
      }
    }
  });
});

describe("Requirement 6.12: letterNumber", () => {
  it("6.12: for a 5-letter name it is { n: 1, m: 5 } at the start, { n: 2, m: 5 } after the first correct Lock and { n: 5, m: 5 } after the fourth", () => {
    let s = lockBase("AGNES", "");
    expect(letterNumber(s)).toEqual({ n: 1, m: 5 });
    const seen: number[] = [];
    for (const [i, letter] of ["A", "G", "N", "E"].entries()) {
      s = step(placeOn(s, letter), 7000 + i * LOCK_HOLD_MS, LOCK_HOLD_MS).state;
      expect(s.spelled).toBe("AGNES".slice(0, i + 1));
      seen.push(letterNumber(s).n);
      expect(letterNumber(s).m).toBe(5);
    }
    expect(seen).toEqual([2, 3, 4, 5]);
    expect(letterNumber(s)).toEqual({ n: 5, m: 5 });
  });

  it("6.12: n stays the same after a wrong Lock", () => {
    const s = placeOn(lockBase("AGNES", "AG"), "Z");
    const before = letterNumber(s);
    const r = step(s, 7000, LOCK_HOLD_MS);
    expect(r.report.wrongLock).toBe("Z");
    expect(letterNumber(r.state)).toEqual(before);
    expect(before).toEqual({ n: 3, m: 5 });
  });

  it("6.12: m equals the name length and 4 <= m <= 6 for every name in NAME_LIST", () => {
    expect(NAME_LIST.length).toBeGreaterThan(0);
    for (const name of NAME_LIST) {
      const { m } = letterNumber(lockBase(name, ""));
      expect(m).toBe(name.length);
      expect(m).toBeGreaterThanOrEqual(4);
      expect(m).toBeLessThanOrEqual(6);
    }
  });
});

describe("Requirements 9.1-9.3: Won and Lost with Locks", () => {
  it("9.1: the last letter sets Won in that call and makes no new Clue_Set", () => {
    const s = placeOn(lockBase("AGNES", "AGNE"), "S");
    const r = step(s, 7000, LOCK_HOLD_MS);
    expect(r.state.spelled).toBe("AGNES");
    expect(r.state.phase).toBe("won");
    expect(r.report.ended).toBe("won");
    expect(r.report.cluesChanged).toBe(false);
    expect(r.state.clues).toBe(s.clues);
  });

  it("9.2: the Candle reaching 0 sets Lost in that call", () => {
    const s = lockBase("AGNES", "", { candle: 20 });
    const r = step(s, 5020, 20);
    expect(r.state.candle).toBe(0);
    expect(r.state.phase).toBe("lost");
    expect(r.report.ended).toBe("lost");
  });

  it("9.2: a wrong Lock that takes the Candle to 0 or less sets Lost in that call", () => {
    const s = placeOn(lockBase("AGNES", "", { candle: 5000 }), "Z");
    const r = step(s, 7000, 100);
    expect(r.state.spelled).toBe("");
    expect(r.state.phase).toBe("playing");
    const t = step(s, 7000, LOCK_HOLD_MS);
    expect(t.state.phase).toBe("lost");
    expect(t.report.ended).toBe("lost");
    expect(t.report.wrongLock).toBe("Z");
  });

  it("9.3: the last letter and the Candle reaching 0 in one call give Won", () => {
    const s = placeOn(lockBase("AGNES", "AGNE", { candle: 1500 }), "S");
    const r = step(s, 7000, LOCK_HOLD_MS);
    expect(r.state.candle).toBeLessThanOrEqual(0);
    expect(r.state.phase).toBe("won");
    expect(r.report.ended).toBe("won");
  });
});

describe("Requirements 6.2, 6.8, 6.9, 6.11: the Clue_Set changes", () => {
  const shownFake = { real: REAL_CLUE, fake: FAKE_CLUE, fakeAt: 5500, fakeFirst: true, fakeShown: true, madeAt: 5000 };

  it("6.8: a correct Lock replaces the whole Clue_Set with a new Real_Clue for the new Next_Letter", () => {
    const s = placeOn(lockBase("AGNES", "", { clues: shownFake }), "A");
    const r = step(s, 7000, LOCK_HOLD_MS);
    expect(r.state.spelled).toBe("A");
    expect(r.report.cluesChanged).toBe(true);
    expect(r.state.clues).not.toBe(s.clues);
    expect(r.state.clues.madeAt).toBe(7000);
    expect(r.state.clues.real.letters).toContain("G");
    expect(r.state.clues.fakeShown).toBe(false);
    expect(clueSet(r.state)).toHaveLength(1);
    expect(clueSet(r.state)[0]?.fake).toBe(false);
    expect(r.state.rng).not.toBe(s.rng);
  });

  it("6.9: a wrong Lock keeps the Clue_Set", () => {
    const s = placeOn(lockBase("AGNES", "", { clues: shownFake }), "Z");
    const r = step(s, 7000, LOCK_HOLD_MS);
    expect(r.report.wrongLock).toBe("Z");
    expect(r.report.cluesChanged).toBe(false);
    expect(r.state.clues).toBe(s.clues);
    expect(clueSet(r.state)).toEqual(clueSet(s));
  });

  it("6.2, 6.11: the Fake_Clue shows at fakeAt, before or after the Real_Clue, and stays", () => {
    for (const fakeFirst of [true, false]) {
      const clues = { real: REAL_CLUE, fake: FAKE_CLUE, fakeAt: 8000, fakeFirst, fakeShown: false, madeAt: 5000 };
      let s = lockBase("AGNES", "", { clues });
      const early = step(s, 7999, 20);
      expect(early.report.cluesChanged).toBe(false);
      expect(clueSet(early.state).map((c) => c.fake)).toEqual([false]);
      const at = step(early.state, 8000, 20);
      expect(at.report.cluesChanged).toBe(true);
      expect(clueSet(at.state).map((c) => c.fake)).toEqual(fakeFirst ? [true, false] : [false, true]);
      s = at.state;
      for (let now = 8020; now < 20_000; now += 1000) {
        const r = step(s, now, 20);
        expect(r.report.cluesChanged).toBe(false);
        s = r.state;
      }
      expect(clueSet(s)).toEqual(clueSet(at.state));
    }
  });
});

// ---- Beats, Missed_Beats and Keeper taps (task 7.11) ----

const BEAT_START = 5000;
const KEEPER = 102;

/** A Round with real Beats (none cued or judged), the Drift fixed and nothing else due. */
function beatRound(over: Partial<RoundState> = {}): RoundState {
  const s = start(1, "fill", 42, BEAT_START);
  return {
    ...s,
    drift: { angle: Math.PI / 2, nextAt: BEAT_START + 10_000_000 },
    shake: { open: null, nextAt: BEAT_START + 10_000_000, offFlash: 0 },
    clues: { ...s.clues, fake: null, fakeAt: null },
    candle: 100_000,
    ...over,
  };
}

/** The Screen time of Round time `rel`. */
const at = (rel: number) => BEAT_START + rel;
const TAP = { k: "tap" } as const;

describe("Requirements 8.3-8.6, 8.9, 8.14, 8.16: Beats, Missed_Beats and Keeper taps", () => {
  it("8.3: the Keeper is the holder of the Keeper Role in this Round", () => {
    expect(beatRound().holders.keeper).toBe(KEEPER);
  });

  it("8.3: taps are judged by the Screen time they are received at, in the order received", () => {
    let s = beatRound();
    // Received at Beat 1 (rel 1000): On_Beat_Tap, no cost.
    const first = applyEvent(s, KEEPER, TAP, at(1000));
    expect(first.state.beats.kept).toEqual([1]);
    expect(first.state.candle).toBe(s.candle);
    s = first.state;
    // Received next at rel 1100: still Beat 1's window, so an Extra_Tap.
    const second = applyEvent(s, KEEPER, TAP, at(1100));
    expect(second.state).toBe(s);
    // Received next at rel 1500 (outside every window): an Off_Beat_Tap.
    const third = applyEvent(s, KEEPER, TAP, at(1500));
    expect(third.state.candle).toBe(s.candle - OFF_BEAT_COST_MS);
    expect(third.state.beats.kept).toEqual([1]);
    // The same tap received at rel 2000 is On_Beat for Beat 2: only the received time decides.
    const fourth = applyEvent(third.state, KEEPER, TAP, at(2000));
    expect(fourth.state.beats.kept).toEqual([1, 2]);
    expect(fourth.state.candle).toBe(third.state.candle);
  });

  it("8.4: taps at exactly Beat - 150 and Beat + 350 are On_Beat_Taps", () => {
    for (const beat of [1, 2, 7]) {
      for (const rel of [beat * 1000 - BEAT_EARLY_MS, beat * 1000 + BEAT_LATE_MS]) {
        const s = beatRound();
        const r = applyEvent(s, KEEPER, TAP, at(rel));
        expect(r.state.beats.kept).toEqual([beat]);
        expect(r.state.candle).toBe(s.candle);
        expect(r.report).toEqual(EMPTY_REPORT);
      }
    }
  });

  it("8.5: a tap at Round start + 849 ms costs 1000 ms and keeps no Beat", () => {
    const s = beatRound();
    const r = applyEvent(s, KEEPER, TAP, at(849));
    expect(r.state.candle).toBe(s.candle - OFF_BEAT_COST_MS);
    expect(r.state.beats.kept).toEqual([]);
    expect(r.state.beats.offBeat).toBe(1);
    expect(r.report.offBeat).toBe(1);
    expect(applyEvent(s, KEEPER, TAP, at(850)).state.beats.kept).toEqual([1]);
  });

  it("8.5: a tap outside every window costs 1000 ms once, before or between Beat_Windows", () => {
    for (const rel of [0, 500, 1351, 1849, 2600, 3849]) {
      const s = beatRound();
      const r = applyEvent(s, KEEPER, TAP, at(rel));
      expect(r.state.candle).toBe(s.candle - OFF_BEAT_COST_MS);
      expect(r.state.beats.kept).toEqual([]);
      expect(r.report.offBeat).toBe(1);
    }
    // Before the Round started: also outside every window.
    expect(applyEvent(beatRound(), KEEPER, TAP, at(-2000)).report.offBeat).toBe(1);
  });

  it("8.5: a tap in the window of a Beat that is already judged is an Off_Beat_Tap", () => {
    const judged = step(beatRound(), at(1400), 0).state;
    expect(judged.beats.judged).toBe(1);
    const r = applyEvent(judged, KEEPER, TAP, at(1400));
    expect(r.report.offBeat).toBe(1);
    expect(r.state.candle).toBe(judged.candle - OFF_BEAT_COST_MS);
  });

  it("8.16: a second tap in a kept Beat_Window returns the state unchanged, costs nothing and reports offBeat 0", () => {
    const kept = applyEvent(beatRound(), KEEPER, TAP, at(900)).state;
    for (const rel of [850, 1000, 1349, 1350]) {
      const r = applyEvent(kept, KEEPER, TAP, at(rel));
      expect(r.state).toBe(kept);
      expect(r.state.candle).toBe(kept.candle);
      expect(r.report).toEqual(EMPTY_REPORT);
      expect(r.report.offBeat).toBe(0);
    }
  });

  it("8.6: a Missed_Beat costs 1000 ms on the first step after Beat + 350, not at Beat + 350", () => {
    const s = beatRound();
    const atEdge = step(s, at(1000 + BEAT_LATE_MS), 0);
    expect(atEdge.report.missed).toBe(0);
    expect(atEdge.state.candle).toBe(s.candle);
    const after = step(atEdge.state, at(1000 + BEAT_LATE_MS + 1), 1);
    expect(after.report.missed).toBe(1);
    expect(after.state.candle).toBe(s.candle - 1 - MISS_COST_MS);
    expect(after.state.beats.judged).toBe(1);
    expect(after.state.beats.missed).toBe(1);
    // Judged once: the next step costs only the burn.
    const next = step(after.state, at(1400), 19);
    expect(next.report.missed).toBe(0);
    expect(next.state.candle).toBe(after.state.candle - 19);
  });

  it("8.6: a kept Beat is not a Missed_Beat, and its kept mark is removed once judged", () => {
    const s = applyEvent(beatRound(), KEEPER, TAP, at(1000)).state;
    const r = step(s, at(1400), 0);
    expect(r.report.missed).toBe(0);
    expect(r.state.candle).toBe(s.candle);
    expect(r.state.beats.kept).toEqual([]);
    expect(r.state.beats.judged).toBe(1);
  });

  it("8.6, 8.9: one step passing 3 windows counts 3 misses and reports one cue for the latest Beat", () => {
    const s = beatRound();
    const r = step(s, at(3400), 0);
    expect(r.report.missed).toBe(3);
    expect(r.report.beat).toBe(3);
    expect(r.state.candle).toBe(s.candle - 3 * MISS_COST_MS);
    expect(r.state.beats).toEqual({ cued: 3, judged: 3, kept: [], missed: 3, offBeat: 0 });
    // Beat 2 kept: only Beats 1 and 3 are missed.
    const some = step(applyEvent(s, KEEPER, TAP, at(2000)).state, at(3400), 0);
    expect(some.report.missed).toBe(2);
    expect(some.report.beat).toBe(3);
  });

  it("8.9: a Beat is cued once, at the first step that reaches it", () => {
    const s = beatRound();
    expect(step(s, at(999), 0).report.beat).toBeNull();
    const cue = step(s, at(1000), 0);
    expect(cue.report.beat).toBe(1);
    expect(cue.state.beats.cued).toBe(1);
    expect(step(cue.state, at(1019), 19).report.beat).toBeNull();
    expect(step(cue.state, at(2000), 0).report.beat).toBe(2);
  });

  it("8.7: a tap from a Player who does not hold the Keeper Role changes nothing", () => {
    const s = beatRound();
    for (const from of [1, 101, 999]) {
      for (const rel of [0, 1000, 1500]) {
        const r = applyEvent(s, from, TAP, at(rel));
        expect(r.state).toBe(s);
        expect(r.report).toEqual(EMPTY_REPORT);
      }
    }
    // A vote or a shake from the Keeper changes nothing either.
    expect(applyEvent(s, KEEPER, { k: "vote", id: 1, c: 0 }, at(1000)).state).toBe(s);
    expect(applyEvent(s, KEEPER, { k: "shake" }, at(1000)).state).toBe(s);
  });

  it("8.7: nobody's tap counts for an unheld Keeper Role", () => {
    const s = beatRound({ holders: { ...beatRound().holders, keeper: null } });
    expect(applyEvent(s, KEEPER, TAP, at(1000)).state).toBe(s);
  });

  it("8.14: each report's offBeat and missed equal the costs subtracted in that call", () => {
    let s = beatRound();
    let now = at(0);
    const taps = new Set([900, 1100, 1700, 2000, 2900, 4300, 4310]);
    for (let rel = 20; rel <= 6000; rel += 10) {
      now = at(rel);
      const before = s.candle;
      const stepped = step(s, now, 10);
      expect(before - stepped.state.candle).toBe(10 + MISS_COST_MS * stepped.report.missed);
      s = stepped.state;
      if (taps.has(rel)) {
        const tapped = applyEvent(s, KEEPER, TAP, now);
        expect(s.candle - tapped.state.candle).toBe(OFF_BEAT_COST_MS * tapped.report.offBeat);
        expect(tapped.report.missed).toBe(0);
        s = tapped.state;
      }
    }
    // Beats 1-4 are kept (taps at 900, 2000, 2900, 4300), Beat 5 is missed, 1700 is the one Off_Beat_Tap.
    expect(s.beats).toEqual({ cued: 6, judged: 5, kept: [], missed: 1, offBeat: 1 });
  });

  it("8.14, 9.2: an Off_Beat_Tap or a Missed_Beat that takes the Candle to 0 sets Lost in that call", () => {
    const tap = applyEvent(beatRound({ candle: OFF_BEAT_COST_MS }), KEEPER, TAP, at(0));
    expect(tap.state.phase).toBe("lost");
    expect(tap.report.ended).toBe("lost");
    const miss = step(beatRound({ candle: MISS_COST_MS }), at(1351), 0);
    expect(miss.state.phase).toBe("lost");
    expect(miss.report.ended).toBe("lost");
    expect(miss.report.missed).toBe(1);
  });

  it("9.8: taps change nothing in Won and Lost", () => {
    for (const phase of ["won", "lost"] as const) {
      const s = { ...beatRound(), phase };
      const r = applyEvent(s, KEEPER, TAP, at(0));
      expect(r.state).toBe(s);
      expect(r.report).toEqual(EMPTY_REPORT);
    }
  });
});

// Feature: spirit-board, Property 12: Beat accounting is exact
// A reference model of the Beat_Windows, written from the requirements and not from rules.ts: it keeps no
// state between calls and works out every number again from the list of calls made so far. Beat j (j >= 1)
// is due `1000 * j` ms after the Round start and its window is `[1000 * j - 150, 1000 * j + 350]`.
type RefCall = { kind: "step" | "tap"; rel: number };
function refWindowOf(rel: number): number | null {
  for (let j = 1; j <= 70; j += 1) {
    if (rel >= 1000 * j - 150 && rel <= 1000 * j + 350) return j;
  }
  return null;
}
function refAccount(calls: readonly RefCall[]) {
  const stepTimes = calls.filter((c) => c.kind === "step").map((c) => c.rel);
  const lastStep = stepTimes.length === 0 ? null : Math.max(...stepTimes);
  const tapWindows = calls.filter((c) => c.kind === "tap").map((c) => refWindowOf(c.rel));
  const keptBeats = new Set(tapWindows.filter((w): w is number => w !== null));
  const offBeat = tapWindows.filter((w) => w === null).length;
  // A window is over for the Rules once a step is later than its end.
  const over = (j: number) => lastStep !== null && 1000 * j + 350 < lastStep;
  let missed = 0;
  for (let j = 1; j <= 70; j += 1) if (over(j) && !keptBeats.has(j)) missed += 1;
  const stillKept = [...keptBeats].filter((j) => !over(j)).sort((a, b) => a - b);
  const elapsed = lastStep ?? 0;
  return { candle: CANDLE_START_MS - elapsed - 1000 * missed - 1000 * offBeat, missed, offBeat, stillKept };
}
describe("Requirements 8.2, 8.3, 8.4, 8.5, 8.6, 8.10, 8.16: Beat accounting is exact", () => {
  it("8.10: the Candle drops by exactly elapsed + 1000 * missed + 1000 * offBeat, against a reference Beat_Window model", () => {
    fc.assert(
      fc.property(beatScenarioArb, ({ state, ops }) => {
        const keeper = state.holders.keeper as PlayerId;
        let s = state;
        let lastStepRel = 0;
        const done: RefCall[] = [];
        for (const op of ops) {
          const now = state.startedAt + op.rel;
          const before = refAccount(done);
          const window = refWindowOf(op.rel);
          const earlierTapInWindow =
            window !== null && done.some((c) => c.kind === "tap" && refWindowOf(c.rel) === window);
          done.push(op);
          const after = refAccount(done);
          if (op.kind === "step") {
            const r = step(s, now, op.rel - lastStepRel);
            lastStepRel = op.rel;
            expect(r.report.missed).toBe(after.missed - before.missed);
            expect(r.report.offBeat).toBe(0);
            s = r.state;
          } else {
            const r = applyEvent(s, keeper, { k: "tap" }, now);
            if (window === null) {
              expect(r.report.offBeat).toBe(1); // 8.5: outside every window, including before 850 ms
              expect(s.candle - r.state.candle).toBe(1000);
            } else if (earlierTapInWindow) {
              expect(r.state).toBe(s); // 8.16: an Extra_Tap changes nothing and is not counted
              expect(r.report.offBeat).toBe(0);
            } else {
              expect(r.state.candle).toBe(s.candle); // 8.4: on the beat, costs nothing
              expect(r.report.offBeat).toBe(0);
            }
            expect(r.report.missed).toBe(0);
            s = r.state;
          }
          expect(s.phase).toBe("playing");
          expect(s.candle).toBe(after.candle);
          expect(s.beats.missed).toBe(after.missed);
          expect(s.beats.offBeat).toBe(after.offBeat);
          expect([...s.beats.kept].sort((a, b) => a - b)).toEqual(after.stillKept);
          expect(new Set(s.beats.kept).size).toBe(s.beats.kept.length); // each Beat is kept at most once
        }
      }),
      { numRuns: 300 },
    );
  });
});

// ---- Medium_Signals, Shake_Windows and Medium shakes (task 7.14) ----

const MEDIUM = 101;
const SHAKE = { k: "shake" } as const;

/** A Round at `BEAT_START` with no Beats due and a step length of 0 in use, so only the Shake_Window moves. */
function signalRound(over: Partial<RoundState> = {}): RoundState {
  return noBeats(beatRound(over));
}

/** `signalRound` with a Shake_Window open from `startAt`. */
function openRound(startAt = at(1000), over: Partial<RoundState> = {}): RoundState {
  return signalRound({
    shake: { open: { start: startAt, end: startAt + SHAKE_WINDOW_MS }, nextAt: startAt, offFlash: 0 },
    ...over,
  });
}

describe("Requirements 7.1-7.5, 7.7, 7.10: Medium_Signals, Shake_Windows and Medium shakes", () => {
  it("7.3: the Medium is the holder of the Medium Role in this Round", () => {
    expect(signalRound().holders.medium).toBe(MEDIUM);
  });

  it("7.1: the first signal comes one gap after the start and not before", () => {
    const s = noBeats({ ...start(1, "fill", 42, BEAT_START), drift: { angle: 0, nextAt: BEAT_START + 10_000_000 } });
    const gap = s.shake.nextAt - BEAT_START;
    expect(gap).toBeGreaterThanOrEqual(SIGNAL_GAP_MS.min);
    expect(gap).toBeLessThan(SIGNAL_GAP_MS.max);
    const before = step(s, s.shake.nextAt - 1, 0);
    expect(before.report.signal).toBe(false);
    expect(before.state.shake.open).toBeNull();
    const due = step(s, s.shake.nextAt, 0);
    expect(due.report.signal).toBe(true);
    expect(due.state.shake.open).toEqual({ start: s.shake.nextAt, end: s.shake.nextAt + SHAKE_WINDOW_MS });
  });

  it("7.1: a later signal comes one gap after the window closed", () => {
    const s = openRound(at(1000));
    const end = at(1000) + SHAKE_WINDOW_MS;
    const closed = step(s, end + 1, 0);
    expect(closed.state.shake.open).toBeNull();
    expect(closed.report.signal).toBe(false);
    const gap = closed.state.shake.nextAt - end;
    expect(gap).toBeGreaterThanOrEqual(SIGNAL_GAP_MS.min);
    expect(gap).toBeLessThan(SIGNAL_GAP_MS.max);
    const early = step(closed.state, closed.state.shake.nextAt - 1, 0);
    expect(early.report.signal).toBe(false);
    const due = step(closed.state, closed.state.shake.nextAt, 0);
    expect(due.report.signal).toBe(true);
    expect(due.state.shake.open?.start).toBe(closed.state.shake.nextAt);
  });

  it("7.2: no signal goes out while a window is open, even when the next time has passed", () => {
    const s = openRound(at(1000)); // nextAt = the window start: long past
    for (const now of [at(1000), at(2000), at(1000) + SHAKE_WINDOW_MS]) {
      const r = step(s, now, 0);
      expect(r.report.signal).toBe(false);
      expect(r.state.shake.open).toEqual(s.shake.open);
    }
  });

  it("7.2: the window opens at the Screen time of the signal, even when the step is late", () => {
    const s = signalRound({ shake: { open: null, nextAt: at(2000), offFlash: 0 } });
    const r = step(s, at(2400), 0);
    expect(r.report.signal).toBe(true);
    expect(r.state.shake.open).toEqual({ start: at(2400), end: at(2400) + SHAKE_WINDOW_MS });
  });

  it("7.3: a shake inside the window lights the Dark_Letters for 5000 ms and closes the window", () => {
    const s = openRound(at(1000));
    const now = at(2000);
    const r = applyEvent(s, MEDIUM, SHAKE, now);
    expect(r.state.litUntil).toBe(now + LIGHT_TIME_MS);
    expect(r.state.shake.open).toBeNull();
    const gap = r.state.shake.nextAt - now;
    expect(gap).toBeGreaterThanOrEqual(SIGNAL_GAP_MS.min);
    expect(gap).toBeLessThan(SIGNAL_GAP_MS.max);
    expect(r.state.candle).toBe(s.candle);
    expect(r.report).toEqual(EMPTY_REPORT);
    // Lockable while now < litUntil: 4999 ms later yes, 5000 ms later no.
    expect(now + 4999 < r.state.litUntil).toBe(true);
    expect(now + 5000 < r.state.litUntil).toBe(false);
  });

  it("7.3: a shake exactly at the end of the window still counts", () => {
    const s = openRound(at(1000));
    const end = at(1000) + SHAKE_WINDOW_MS;
    const r = applyEvent(s, MEDIUM, SHAKE, end);
    expect(r.state.litUntil).toBe(end + LIGHT_TIME_MS);
    expect(r.state.shake.open).toBeNull();
    expect(r.state.candle).toBe(s.candle);
    expect(r.report.offFlash).toBe(0);
  });

  it("7.3: a second shake right after the counted one changes nothing while the Dark_Letters are lit", () => {
    const s = openRound(at(1000));
    const first = applyEvent(s, MEDIUM, SHAKE, at(2000));
    const second = applyEvent(first.state, MEDIUM, SHAKE, at(2100));
    expect(second.state).toBe(first.state);
  });

  it("7.4: a window that passes with no shake closes and changes neither Lit_Until nor the Candle", () => {
    const s = openRound(at(1000));
    const end = at(1000) + SHAKE_WINDOW_MS;
    const atEnd = step(s, end, 0);
    expect(atEnd.state.shake.open).toEqual(s.shake.open); // the end still belongs to the window
    const r = step(s, end + 1, 0);
    expect(r.state.shake.open).toBeNull();
    expect(r.state.litUntil).toBe(s.litUntil);
    expect(r.state.candle).toBe(s.candle);
    expect(r.state.shake.offFlash).toBe(0);
    expect(r.report.signal).toBe(false);
    expect(r.report.offFlash).toBe(0);
    expect(r.report.ended).toBeNull();
  });

  it("7.5: a shake with no window costs 1000 ms once and leaves Lit_Until alone", () => {
    const s = signalRound();
    const r = applyEvent(s, MEDIUM, SHAKE, at(2000));
    expect(r.state.candle).toBe(s.candle - OFF_FLASH_COST_MS);
    expect(r.state.litUntil).toBe(s.litUntil);
    expect(r.state.shake.open).toBeNull();
    expect(r.state.shake.nextAt).toBe(s.shake.nextAt);
    expect(r.state.shake.offFlash).toBe(1);
    expect(r.report.offFlash).toBe(1);
    expect(r.report.ended).toBeNull();
  });

  it("7.5: a shake after the end of the window but before the next step is an Off_Flash_Shake", () => {
    const s = openRound(at(1000));
    const r = applyEvent(s, MEDIUM, SHAKE, at(1000) + SHAKE_WINDOW_MS + 1);
    expect(r.report.offFlash).toBe(1);
    expect(r.state.candle).toBe(s.candle - OFF_FLASH_COST_MS);
    expect(r.state.litUntil).toBe(s.litUntil);
  });

  it("7.5: an Off_Flash_Shake that takes the Candle to 0 ends the Round as Lost", () => {
    const s = signalRound({ candle: OFF_FLASH_COST_MS });
    const r = applyEvent(s, MEDIUM, SHAKE, at(2000));
    expect(r.state.candle).toBe(0);
    expect(r.state.phase).toBe("lost");
    expect(r.report.ended).toBe("lost");
  });

  it("7.7: a shake from a player who does not hold the Medium Role changes nothing", () => {
    for (const s of [signalRound(), openRound(at(1000))]) {
      for (const from of [1, KEEPER, 999]) {
        const r = applyEvent(s, from, SHAKE, at(2000));
        expect(r.state).toBe(s);
        expect(r.report).toEqual(EMPTY_REPORT);
      }
    }
  });

  it("7.10: a shake while the Dark_Letters are lit and no window is open changes nothing", () => {
    const s = signalRound({ litUntil: at(2000) + 1 });
    const r = applyEvent(s, MEDIUM, SHAKE, at(2000));
    expect(r.state).toBe(s);
    expect(r.report).toEqual(EMPTY_REPORT);
    // At Lit_Until itself the lit time is over: an Off_Flash_Shake.
    const over = applyEvent(signalRound({ litUntil: at(2000) }), MEDIUM, SHAKE, at(2000));
    expect(over.report.offFlash).toBe(1);
  });

  it("7.3: a shake does nothing once the Round is over", () => {
    const s = openRound(at(1000), { phase: "won" });
    const r = applyEvent(s, MEDIUM, SHAKE, at(2000));
    expect(r.state).toBe(s);
  });
});

// ---- The Candle never rises, and every drop is reported (task 7.16) ----

/** Make one call of a Candle scenario at the Screen time `now`; a tilt or a Player list change reports nothing (it never costs). */
function playCandleCall(s: RoundState, call: CandleCall, now: number): { state: RoundState; report: Report | null } {
  switch (call.kind) {
    case "step":
      return step(s, now, call.stepMs);
    case "tilt":
      return { state: applyTilt(s, call.from, call.value), report: null };
    case "tap":
      return applyEvent(s, call.from, { k: "tap" }, now);
    case "shake":
      return applyEvent(s, call.from, { k: "shake" }, now);
    case "players":
      return { state: playersChanged(s, call.list), report: null };
    case "link-down":
      return { state: linkDown(s), report: null };
  }
}

/** The Candle_Time a call may take away according to its report: burn (steps only) and every reported cost. */
function reportedDrop(call: CandleCall, report: Report | null): number {
  if (report === null) return 0;
  const dt = call.kind === "step" && Number.isFinite(call.stepMs) && call.stepMs > 0 ? call.stepMs : 0;
  return (
    BURN_RATE * dt +
    MISS_COST_MS * report.missed +
    OFF_BEAT_COST_MS * report.offBeat +
    OFF_FLASH_COST_MS * report.offFlash +
    WRONG_LOCK_COST_MS * (report.wrongLock === null ? 0 : 1)
  );
}

describe("Requirements 8.11, 8.14: the Candle never rises, and every drop is reported", () => {
  it("8.11: for any Round and any mix of steps, tilts, taps and shakes from any senders, the Candle_Time never rises from one call to the next", () => {
    // Feature: spirit-board, Property 13: The Candle never rises, and every drop is reported
    fc.assert(
      fc.property(candleScenarioArb, ({ state, now, calls }) => {
        let s = state;
        let t = now;
        for (const call of calls) {
          t += call.gap;
          const r = playCandleCall(s, call, t);
          expect(r.state.candle).toBeLessThanOrEqual(s.candle);
          s = r.state;
        }
      }),
      { numRuns: 300 },
    );
  });

  it("8.14: for each call made while Playing, the drop equals burn x step length (steps only) + the reported Missed_Beats, Off_Beat_Taps, Off_Flash_Shakes and wrong Lock costs", () => {
    // Feature: spirit-board, Property 13: The Candle never rises, and every drop is reported
    fc.assert(
      fc.property(candleScenarioArb, ({ state, now, calls }) => {
        let s = state;
        let t = now;
        for (const call of calls) {
          t += call.gap;
          const wasPlaying = s.phase === "playing";
          const r = playCandleCall(s, call, t);
          if (wasPlaying) {
            expect(s.candle - r.state.candle).toBe(reportedDrop(call, r.report));
          } else {
            expect(r.state.candle).toBe(s.candle);
          }
          s = r.state;
        }
      }),
      { numRuns: 300 },
    );
  });
});

// ---- Player list changes, linkDown and the frozen finished Round (task 7.17) ----

/** `beatRound` holders: 1 is Guide and Seer, MEDIUM (101) the Medium, KEEPER (102) the Keeper. */
const GUIDE = 1;
const ALL_CONNECTED = [
  { id: GUIDE, st: "connected" },
  { id: MEDIUM, st: "connected" },
  { id: KEEPER, st: "connected" },
];

/** Freeze a value and everything inside it, so that any write to it throws. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

describe("Requirement 4.10: the Guide's tilt is reset when the Guide is away", () => {
  const tilted = () => applyTilt(beatRound(), GUIDE, [20, -15]);

  it("4.10: a Guide holder that is dropped, unknown or has left the Player list resets the tilt to [0, 0]", () => {
    expect(tilted().tilt).toEqual([20, -15]);
    const dropped = ALL_CONNECTED.map((p) => (p.id === GUIDE ? { ...p, st: "dropped" } : p));
    const unknown = ALL_CONNECTED.map((p) => (p.id === GUIDE ? { ...p, st: "unknown" } : p));
    const left = ALL_CONNECTED.filter((p) => p.id !== GUIDE);
    expect(playersChanged(tilted(), dropped).tilt).toEqual([0, 0]);
    expect(playersChanged(tilted(), unknown).tilt).toEqual([0, 0]);
    expect(playersChanged(tilted(), left).tilt).toEqual([0, 0]);
  });

  it("4.10: a connected Guide keeps the tilt, and the same state comes back", () => {
    const s = tilted();
    expect(playersChanged(s, ALL_CONNECTED)).toBe(s);
  });

  it("4.10: linkDown resets the tilt to [0, 0], and returns the same state when it is already [0, 0]", () => {
    expect(linkDown(tilted()).tilt).toEqual([0, 0]);
    const flat = beatRound();
    expect(linkDown(flat)).toBe(flat);
  });

  it("4.10: after a reset the Pointer moves by Drift only, and a new tilt from the Guide counts again", () => {
    const reset = playersChanged(tilted(), ALL_CONNECTED.slice(1));
    expect(guideVelocity(reset.tilt)).toEqual({ x: 0, y: 0 });
    expect(applyTilt(reset, GUIDE, [10, 0])).toBe(reset); // the Guide left: unheld
    const down = linkDown(tilted());
    expect(applyTilt(down, GUIDE, [10, 0]).tilt).toEqual([10, 0]);
  });
});

describe("Requirements 11.5, 11.10: dropped and departed Role_Holders", () => {
  it("11.5: a dropped holder keeps its Roles, and its taps before and after the rejoin count", () => {
    const first = applyEvent(beatRound(), KEEPER, TAP, at(1000));
    expect(first.state.beats.kept).toEqual([1]);

    const dropped = playersChanged(
      first.state,
      ALL_CONNECTED.map((p) => (p.id === KEEPER ? { ...p, st: "dropped" } : p)),
    );
    expect(dropped.holders).toEqual(first.state.holders);
    expect(rolesOf(dropped, KEEPER)).toEqual(["keeper"]);
    expect(dropped.beats.kept).toEqual([1]); // the tap from before the drop stays counted

    const back = playersChanged(dropped, ALL_CONNECTED);
    expect(back.holders).toEqual(first.state.holders);
    const second = applyEvent(back, KEEPER, TAP, at(2000));
    expect(second.state.beats.kept).toEqual([1, 2]);
    expect(second.report.offBeat).toBe(0);
  });

  it("11.5: a dropped Medium keeps the Role, and its shake counts after the rejoin", () => {
    const s = openRound(at(1000));
    const dropped = playersChanged(
      s,
      ALL_CONNECTED.map((p) => (p.id === MEDIUM ? { ...p, st: "dropped" } : p)),
    );
    expect(dropped.holders.medium).toBe(MEDIUM);
    const lit = applyEvent(playersChanged(dropped, ALL_CONNECTED), MEDIUM, SHAKE, at(2000));
    expect(lit.state.litUntil).toBe(at(2000) + LIGHT_TIME_MS);
  });

  it("11.10: a holder who leaves makes the Role unheld, and no one's inputs count for it", () => {
    const left = playersChanged(
      beatRound(),
      ALL_CONNECTED.filter((p) => p.id !== KEEPER),
    );
    expect(left.holders.keeper).toBeNull();
    expect(left.holders.medium).toBe(MEDIUM);
    expect(rolesOf(left, KEEPER)).toEqual([]);
    for (const from of [GUIDE, MEDIUM, KEEPER, 999]) {
      const r = applyEvent(left, from, TAP, at(1000));
      expect(r.state).toBe(left);
      expect(r.report).toEqual(EMPTY_REPORT);
      const off = applyEvent(left, from, TAP, at(500)); // would be an Off_Beat_Tap for a holder
      expect(off.state).toBe(left);
      expect(off.report).toEqual(EMPTY_REPORT);
    }
  });

  it("11.10: an unheld Medium or Guide counts no shake and no tilt, and the Round keeps running", () => {
    const noMedium = playersChanged(
      openRound(at(1000)),
      ALL_CONNECTED.filter((p) => p.id !== MEDIUM),
    );
    expect(noMedium.holders.medium).toBeNull();
    for (const from of [GUIDE, MEDIUM, KEEPER, 999]) {
      const r = applyEvent(noMedium, from, SHAKE, at(2000));
      expect(r.state).toBe(noMedium);
      expect(r.report).toEqual(EMPTY_REPORT);
    }
    const noGuide = playersChanged(beatRound(), ALL_CONNECTED.slice(1));
    expect(noGuide.holders.guide).toBeNull();
    expect(noGuide.holders.seer).toBeNull(); // the same human held both
    expect(applyTilt(noGuide, 999, [20, 20])).toBe(noGuide);
    const later = step(noGuide, at(1500), 1500);
    expect(later.state.candle).toBe(noGuide.candle - 1500 - MISS_COST_MS); // burns, and Beat 1 was missed
    expect(later.report.missed).toBe(1);
  });

  it("11.10: a Player who is back in the list does not get an unheld Role back", () => {
    const left = playersChanged(
      beatRound(),
      ALL_CONNECTED.filter((p) => p.id !== KEEPER),
    );
    expect(playersChanged(left, ALL_CONNECTED).holders.keeper).toBeNull();
  });
});

describe("Requirement 9.8: a finished Round is frozen", () => {
  it("9.8: in Won and Lost every function returns the same state object and an empty report", () => {
    for (const phase of ["won", "lost"] as const) {
      const s = beatRound({ phase, tilt: [20, 20] });
      expect(applyTilt(s, GUIDE, [-20, 5])).toBe(s);
      expect(applyTilt(s, GUIDE, "nonsense")).toBe(s);
      expect(applyTilt(s, GUIDE, [0, 0])).toBe(s);

      for (const stepMs of [0, 20, 5000, Number.NaN]) {
        const r = step(s, at(1_000_000), stepMs);
        expect(r.state).toBe(s);
        expect(r.report).toEqual(EMPTY_REPORT);
      }
      for (const [from, ev] of [
        [KEEPER, TAP],
        [KEEPER, { k: "vote", id: 1, c: 0 } as const],
        [MEDIUM, SHAKE],
        [GUIDE, TAP],
        [999, SHAKE],
      ] as const) {
        for (const rel of [0, 500, 1000, 100_000]) {
          const r = applyEvent(s, from, ev, at(rel));
          expect(r.state).toBe(s);
          expect(r.report).toEqual(EMPTY_REPORT);
        }
      }
      expect(playersChanged(s, [])).toBe(s);
      expect(playersChanged(s, ALL_CONNECTED)).toBe(s);
      expect(playersChanged(s, [{ id: GUIDE, st: "dropped" }])).toBe(s);
      expect(linkDown(s)).toBe(s);
    }
  });

  it("9.8: a Round that has just ended stays frozen for every later call", () => {
    const ended = step(beatRound({ candle: 5 }), at(500), 100);
    expect(ended.report.ended).toBe("lost");
    const s = ended.state;
    expect(step(s, at(60_000), 60_000).state).toBe(s);
    expect(step(s, at(60_000), 60_000).report).toEqual(EMPTY_REPORT);
    expect(applyEvent(s, KEEPER, TAP, at(60_000)).state).toBe(s);
    expect(playersChanged(s, [])).toBe(s);
    expect(linkDown(s)).toBe(s);
  });
});

describe("Requirement 13.1: the same arguments give the same result", () => {
  it("13.1: two calls with deep-equal frozen arguments give deep-equal results and leave the arguments unchanged", () => {
    const makeState = (seed: number) => applyTilt(start(1, "fill", seed, BEAT_START), GUIDE, [18, -9]);
    const list = [
      { id: GUIDE, st: "dropped" },
      { id: MEDIUM, st: "connected" },
    ];
    for (const seed of [1, 7, 42, 1234]) {
      const calls: Record<string, (s: RoundState) => unknown> = {
        step: (s) => step(s, at(3500), 3500),
        tap: (s) => applyEvent(s, KEEPER, TAP, at(1000)),
        shake: (s) => applyEvent(s, MEDIUM, SHAKE, at(2000)),
        tilt: (s) => applyTilt(s, GUIDE, [-5, 12]),
        players: (s) => playersChanged(s, list),
        "link-down": (s) => linkDown(s),
      };
      for (const [name, call] of Object.entries(calls)) {
        const a = deepFreeze(makeState(seed));
        const b = deepFreeze(makeState(seed));
        const before = structuredClone(a);
        deepFreeze(list);
        expect(call(a), `${name} with seed ${seed}`).toEqual(call(b));
        expect(a).toEqual(before);
        expect(b).toEqual(before);
      }
    }
  });
});

// Feature: spirit-board, Property 7: Locks match the hold model
// A reference model of the hold, written from the requirements and not from rules.ts. It is fed the end-of-step
// Pointer position, the Screen time and the step length after each step, and it keeps only the Spelled_Letters,
// the letter being held with its hold time, and the blocked letter.
type HoldModel = { spelled: string; held: string | null; ms: number; blocked: string | null };

/** The letter whose Letter_Field holds the point (edges included), or null for YES, NO and empty space. */
function refLetterAt(p: { x: number; y: number }): string | null {
  for (const f of FIELDS) {
    if (f.id.length !== 1) continue;
    const r = f.rect;
    if (p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1) return f.id;
  }
  return null;
}

function refHoldStep(
  m: HoldModel,
  round: { name: string; dark: readonly string[]; litUntil: number },
  at: { x: number; y: number },
  now: number,
  stepMs: number,
): { next: HoldModel; locked: string | null; wrong: string | null } {
  const dt = Number.isFinite(stepMs) && stepMs > 0 ? stepMs : 0; // 4.7
  const f = refLetterAt(at);
  const blocked = f !== null && f === m.blocked ? f : null; // blocked until the Pointer leaves the field
  const lockable = f !== null && f !== blocked && (!round.dark.includes(f) || now < round.litUntil);
  if (f === null || !lockable) return { next: { ...m, held: null, ms: 0, blocked }, locked: null, wrong: null };
  const ms = (m.held === f ? m.ms : 0) + dt;
  if (ms < LOCK_HOLD_MS) return { next: { ...m, held: f, ms, blocked }, locked: null, wrong: null };
  const correct = f === round.name.charAt(m.spelled.length);
  return {
    next: { spelled: correct ? m.spelled + f : m.spelled, held: null, ms: 0, blocked: f },
    locked: f,
    wrong: correct ? null : f,
  };
}

describe("Requirements 5.1-5.6, 5.10, 5.12: Locks match the hold model", () => {
  it("5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.10, 5.12: for any Round, Dark_Letters, litUntil, tilts and step lengths the Locks, the Candle_Time and the wrongLock reports equal those of the hold model", () => {
    const seen = { correct: 0, wrong: 0, blockedSteps: 0, darkLocks: 0 };
    fc.assert(
      fc.property(lockScenarioArb, ({ state, now, steps }) => {
        const guide = state.holders.guide as PlayerId;
        const round = { name: state.name, dark: state.dark, litUntil: state.litUntil };
        let s = state;
        let t = now;
        let m: HoldModel = { spelled: state.spelled, held: null, ms: 0, blocked: null };
        let lastLock: string | null = null;
        let leftSinceLock = true;
        for (const op of steps) {
          s = applyTilt(s, guide, op.tilt);
          t += op.advance;
          const before = s;
          const r = step(before, t, op.stepMs);
          const ref = refHoldStep(m, round, r.state.pointer, t, op.stepMs);
          const dt = Number.isFinite(op.stepMs) && op.stepMs > 0 ? op.stepMs : 0;
          const field = refLetterAt(r.state.pointer);

          // 5.1, 5.4, 5.5, 5.6: the Locks, the hold and the blocked letter equal the model's.
          expect(r.state.spelled).toBe(ref.next.spelled);
          expect(r.state.hold).toEqual({ letter: ref.next.held, ms: ref.next.ms });
          expect(r.state.blocked).toBe(ref.next.blocked);
          // 5.2, 5.3: a correct Lock costs nothing, a wrong Lock costs 10000 ms once (on top of the burn).
          expect(r.state.candle).toBe(before.candle - dt - (ref.wrong === null ? 0 : WRONG_LOCK_COST_MS));
          // 5.12: the wrong Lock is reported in the call that made it, and in no other.
          expect(r.report.wrongLock).toBe(ref.wrong);
          // 5.10: at most one letter per step, and a wrong Lock leaves the Spelled_Letters alone.
          expect(r.state.spelled.length - before.spelled.length).toBeLessThanOrEqual(1);
          expect(before.spelled.length).toBeLessThanOrEqual(r.state.spelled.length);
          if (ref.wrong !== null) expect(r.state.spelled).toBe(before.spelled);
          // 5.10: no second Lock of the same letter unless the Pointer left its field in between.
          if (field !== lastLock) leftSinceLock = true;
          if (ref.locked !== null) {
            if (ref.locked === lastLock) expect(leftSinceLock).toBe(true);
            expect(ref.next.blocked).toBe(ref.locked);
            lastLock = ref.locked;
            leftSinceLock = false;
          }
          // 9.1: the whole name spelled is the end of the Round.
          const complete = ref.next.spelled === round.name;
          expect(r.state.phase).toBe(complete ? "won" : "playing");

          if (ref.locked !== null) {
            if (ref.wrong === null) seen.correct += 1;
            else seen.wrong += 1;
            if (round.dark.includes(ref.locked)) seen.darkLocks += 1;
          }
          if (field !== null && field === m.blocked) seen.blockedSteps += 1;

          s = r.state;
          m = ref.next;
          if (complete) break;
        }
      }),
      { numRuns: 300 },
    );
    // The generator must reach the interesting cases, or the property proves nothing.
    expect(seen.correct).toBeGreaterThan(0);
    expect(seen.wrong).toBeGreaterThan(0);
    expect(seen.blockedSteps).toBeGreaterThan(0);
    expect(seen.darkLocks).toBeGreaterThan(0);
  });
});

// Golden values recorded from the Rules as they are before task 1.2 (sub-task 1.1).
// They pin the one-Guide deal and the Pointer motion, so later changes can be checked
// against the old behaviour. Row: [Seat_Mode, humans, seed, holders, rng after the deal].
describe("Requirements 2.6, 3.5, 5.5: golden values of the current Rules", () => {
  const DEAL_GOLDEN: readonly {
    mode: SeatMode;
    humans: number;
    seed: number;
    holders: Record<Role, PlayerId>;
    rng: number;
  }[] = [
    // share, 1 human: Medium and Keeper are the Phantoms, no draw
    { mode: "share", humans: 1, seed: 1, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 1 },
    { mode: "share", humans: 1, seed: 7, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 7 },
    { mode: "share", humans: 1, seed: 42, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 42 },
    { mode: "share", humans: 1, seed: 2026, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 2026 },
    // share, 2 humans
    { mode: "share", humans: 2, seed: 1, holders: { guide: 1, seer: 1, medium: 2, keeper: 2 }, rng: 1831565814 },
    { mode: "share", humans: 2, seed: 7, holders: { guide: 2, seer: 2, medium: 1, keeper: 1 }, rng: 1831565820 },
    { mode: "share", humans: 2, seed: 42, holders: { guide: 1, seer: 1, medium: 2, keeper: 2 }, rng: 1831565855 },
    { mode: "share", humans: 2, seed: 2026, holders: { guide: 2, seer: 2, medium: 1, keeper: 1 }, rng: 1831567839 },
    // share, 3 humans
    { mode: "share", humans: 3, seed: 1, holders: { medium: 3, keeper: 3, guide: 1, seer: 2 }, rng: 3663131627 },
    { mode: "share", humans: 3, seed: 7, holders: { medium: 2, keeper: 2, guide: 3, seer: 1 }, rng: 3663131633 },
    { mode: "share", humans: 3, seed: 42, holders: { medium: 3, keeper: 3, guide: 1, seer: 2 }, rng: 3663131668 },
    { mode: "share", humans: 3, seed: 2026, holders: { medium: 3, keeper: 3, guide: 1, seer: 2 }, rng: 3663133652 },
    // share, 4 humans
    { mode: "share", humans: 4, seed: 1, holders: { guide: 4, seer: 2, medium: 1, keeper: 3 }, rng: 1199730144 },
    { mode: "share", humans: 4, seed: 7, holders: { guide: 3, seer: 2, medium: 4, keeper: 1 }, rng: 1199730150 },
    { mode: "share", humans: 4, seed: 42, holders: { guide: 1, seer: 4, medium: 2, keeper: 3 }, rng: 1199730185 },
    { mode: "share", humans: 4, seed: 2026, holders: { guide: 3, seer: 4, medium: 1, keeper: 2 }, rng: 1199732169 },
    // fill, 1 human
    { mode: "fill", humans: 1, seed: 1, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 1 },
    { mode: "fill", humans: 1, seed: 7, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 7 },
    { mode: "fill", humans: 1, seed: 42, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 42 },
    { mode: "fill", humans: 1, seed: 2026, holders: { guide: 1, seer: 1, medium: 101, keeper: 102 }, rng: 2026 },
    // fill, 2 humans: the Phantoms take Medium and Keeper
    { mode: "fill", humans: 2, seed: 1, holders: { guide: 1, seer: 2, medium: 101, keeper: 102 }, rng: 1831565814 },
    { mode: "fill", humans: 2, seed: 7, holders: { guide: 2, seer: 1, medium: 101, keeper: 102 }, rng: 1831565820 },
    { mode: "fill", humans: 2, seed: 42, holders: { guide: 1, seer: 2, medium: 101, keeper: 102 }, rng: 1831565855 },
    { mode: "fill", humans: 2, seed: 2026, holders: { guide: 2, seer: 1, medium: 101, keeper: 102 }, rng: 1831567839 },
    // fill, 3 humans: one Phantom takes Medium or Keeper
    { mode: "fill", humans: 3, seed: 1, holders: { guide: 3, seer: 1, keeper: 2, medium: 101 }, rng: 1199730144 },
    { mode: "fill", humans: 3, seed: 7, holders: { guide: 2, seer: 3, keeper: 1, medium: 101 }, rng: 1199730150 },
    { mode: "fill", humans: 3, seed: 42, holders: { guide: 3, seer: 1, keeper: 2, medium: 101 }, rng: 1199730185 },
    { mode: "fill", humans: 3, seed: 2026, holders: { guide: 3, seer: 1, keeper: 2, medium: 101 }, rng: 1199732169 },
    // fill, 4 humans: no Phantom
    { mode: "fill", humans: 4, seed: 1, holders: { guide: 4, seer: 2, medium: 1, keeper: 3 }, rng: 1199730144 },
    { mode: "fill", humans: 4, seed: 7, holders: { guide: 3, seer: 2, medium: 4, keeper: 1 }, rng: 1199730150 },
    { mode: "fill", humans: 4, seed: 42, holders: { guide: 1, seer: 4, medium: 2, keeper: 3 }, rng: 1199730185 },
    { mode: "fill", humans: 4, seed: 2026, holders: { guide: 3, seer: 4, medium: 1, keeper: 2 }, rng: 1199732169 },
  ];

  it.each(DEAL_GOLDEN)(
    "2.6: the deal for $humans human(s), $mode, seed $seed gives the recorded Roles and draw",
    ({ mode, humans, seed, holders, rng }) => {
      const phantoms = PHANTOM_IDS.slice(0, phantomsNeeded(humans, mode));
      const r = dealRoles(seats(humans), phantoms, mode, seedRng(seed));
      expect(r).not.toBeNull();
      expect(r?.holders).toEqual(holders);
      expect(r?.rng).toBe(rng);
    },
  );

  it("3.5, 5.5: the Pointer motion for a fixed tilt sequence matches the recorded positions", () => {
    // Two humans, Share: the Guide is Player 2. Seed 7 fixes the Drift angle.
    let s = start(2, "share", 7, 5000);
    expect(s.holders.guide).toBe(2);
    expect(s.pointer).toEqual({ x: 500, y: 300 });
    const tilts: readonly [number, number][] = [
      [30, 0],
      [30, 0],
      [0, 0],
      [-60, 45],
      [-60, 45],
      [0, -90],
      [0, 0],
    ];
    const golden: readonly [number, number][] = [
      [540.2236063178616, 297.0083449038012],
      [580.4472126357232, 294.01668980760235],
      [580.6708189535848, 291.0250347114035],
      [548.8944252714464, 312.0333796152047],
      [517.118031589308, 333.04172451900587],
      [517.3416379071696, 290.05006942280704],
      [517.5652442250312, 287.0584143266082],
    ];
    let now = 5000;
    tilts.forEach((tilt, i) => {
      s = applyTilt(s, s.holders.guide as PlayerId, tilt);
      now += 100;
      s = step(s, now, 100).state;
      const [gx, gy] = golden[i] as [number, number];
      expect(s.pointer.x).toBeCloseTo(gx, 6);
      expect(s.pointer.y).toBeCloseTo(gy, 6);
    });
  });

  it("5.5: with an explicit Guide_Count of One the recorded deals and the Round start are unchanged", () => {
    for (const { mode, humans, seed, holders, rng } of DEAL_GOLDEN) {
      const phantoms = PHANTOM_IDS.slice(0, phantomsNeeded(humans, mode));
      const r = dealRoles(seats(humans), phantoms, mode, seedRng(seed), 1);
      expect(r?.holders).toEqual(holders);
      expect(r?.rng).toBe(rng);
      expect(r?.guides).toEqual([holders.guide]);
    }
    const explicit = startRound({ humans: seats(2), phantoms: [], mode: "share", seed: 7, now: 5000, guides: 1 });
    const implicit = startRound({ humans: seats(2), phantoms: [], mode: "share", seed: 7, now: 5000 });
    expect(explicit).toEqual(implicit);
  });
});

// ---- Several Guides, Guides who leave and the Guide cap (task 1.4) ----

const HUMAN_IDS = [1, 2, 3, 4];

/** A Round of `humans` Human_Players with `guides` as the Guides_Setting. Seed 42 is fixed. */
function guidesRound(humans: number, guides: 1 | 2 | 3, mode: SeatMode = "share"): RoundState {
  const phantoms = PHANTOM_IDS.slice(0, phantomsNeeded(humans, mode));
  const r = startRound({ humans: seats(humans), phantoms, mode, seed: 42, now: 5000, guides });
  if (!r.ok) throw new Error(r.why);
  return r.state;
}

/** The Player list of the four seated humans. Ids in `gone` are not listed; ids in `dropped` are listed as dropped. */
function humanList(gone: readonly number[] = [], dropped: readonly number[] = []) {
  return HUMAN_IDS.filter((id) => !gone.includes(id)).map((id) => ({
    id,
    st: dropped.includes(id) ? "dropped" : "connected",
  }));
}

/** Apply each Guide's Tilt_Value in order. */
function tiltAll(s: RoundState, tilts: readonly [PlayerId, [number, number]][]): RoundState {
  return tilts.reduce((acc, [id, t]) => applyTilt(acc, id, t), s);
}

describe("Requirements 3.4, 4.1, 4.4, 5.2, 5.3: several Guides and Guides who leave", () => {
  it("5.2: the tilt is the Joint_Tilt of the three Counted_Guides", () => {
    const s0 = guidesRound(4, 3);
    const [g0, g1, g2] = s0.guides as readonly [PlayerId, PlayerId, PlayerId];
    expect(s0.guides).toHaveLength(3);

    // A Guide with no tilt yet counts as [0, 0], which is inside the dead zone, so the Joint_Tilt is [0, 0].
    expect(applyTilt(s0, g0, [30, 0]).tilt).toEqual([0, 0]);

    // Average [0, 30]; the smallest tilt has length 30, so the size stays 30.
    const s = tiltAll(s0, [
      [g0, [30, 0]],
      [g1, [0, 60]],
      [g2, [-30, 30]],
    ]);
    expect(s.tilt).toEqual([0, 30]);
  });

  it("5.3: a Guide who leaves is removed from guides and tilts, and the average covers the rest", () => {
    const s0 = guidesRound(4, 3);
    const [g0, g1, g2] = s0.guides as readonly [PlayerId, PlayerId, PlayerId];
    const s = tiltAll(s0, [
      [g0, [30, 0]],
      [g1, [0, 60]],
      [g2, [-30, 30]],
    ]);
    expect(s.tilt).toEqual([0, 30]);

    const left = playersChanged(s, humanList([g1]));
    expect(left.guides).toEqual([g0, g2]);
    expect(left.unlinked).toEqual([]);
    expect(left.tilts[g1]).toBeUndefined();
    expect(left.tilt).toEqual([0, 15]);
    expect(left.holders.guide).toBe(g0);
  });

  it("5.3: a Guide who is not connected is unlinked: it stays a Guide and its tilt is left out of the average", () => {
    const s0 = guidesRound(4, 3);
    const [g0, g1, g2] = s0.guides as readonly [PlayerId, PlayerId, PlayerId];
    const s = tiltAll(s0, [
      [g0, [30, 0]],
      [g1, [0, 60]],
      [g2, [-30, 30]],
    ]);

    const dropped = playersChanged(s, humanList([], [g1]));
    expect(dropped.guides).toEqual([g0, g1, g2]);
    expect(dropped.unlinked).toEqual([g1]);
    expect(dropped.holders).toEqual(s.holders);
    expect(dropped.tilt).toEqual([0, 15]);

    // The unlinked Guide's tilt is not counted, even when it changes.
    expect(applyTilt(dropped, g1, [90, 90]).tilt).toEqual([0, 15]);
  });

  it("5.3: a Guide who rejoins with the same Player_Id starts at a stored tilt of [0, 0]", () => {
    const s0 = guidesRound(4, 3);
    const [g0, g1, g2] = s0.guides as readonly [PlayerId, PlayerId, PlayerId];
    const s = tiltAll(s0, [
      [g0, [30, 0]],
      [g1, [0, 90]],
      [g2, [-30, 30]],
    ]);
    expect(s.tilt).toEqual([0, 30]);

    const dropped = playersChanged(s, humanList([], [g1]));
    const rejoined = playersChanged(dropped, humanList());
    expect(rejoined.guides).toEqual([g0, g1, g2]);
    expect(rejoined.unlinked).toEqual([]);
    // The old [0, 90] is forgotten: g1 counts as [0, 0] again, inside the dead zone, so the Joint_Tilt is [0, 0].
    expect(rejoined.tilts[g1]).toBeUndefined();
    expect(rejoined.tilt).toEqual([0, 0]);
  });

  it("3.4: a tilt from a Player who is not a Guide is ignored while other Guides count", () => {
    const s = guidesRound(4, 2);
    const nonGuides = HUMAN_IDS.filter((id) => !s.guides.includes(id));
    expect(nonGuides).toHaveLength(2);
    for (const id of nonGuides) {
      expect(applyTilt(s, id, [20, 20])).toBe(s);
    }
    expect(applyTilt(s, 999, [20, 20])).toBe(s);
  });

  it("4.1: when the Guide holders.guide points at leaves, holders.guide moves to the first remaining Guide and the average covers the rest", () => {
    const s0 = guidesRound(4, 3);
    const [g0, g1, g2] = s0.guides as readonly [PlayerId, PlayerId, PlayerId];
    expect(s0.holders.guide).toBe(g0);
    const s = tiltAll(s0, [
      [g0, [90, 90]],
      [g1, [10, 10]],
      [g2, [30, -10]],
    ]);

    const left = playersChanged(s, humanList([g0]));
    expect(left.holders.guide).toBe(g1);
    expect(left.holders.seer).toBe(s.holders.seer);
    expect(left.guides).toEqual([g1, g2]);
    expect(left.tilts[g0]).toBeUndefined();
    // Average [20, 0]; the weakest tilt [10, 10] has length 10√2, which caps the size.
    expect(left.tilt[0]).toBeCloseTo(10 * Math.SQRT2, 9);
    expect(left.tilt[1]).toBeCloseTo(0, 9);
  });

  it("4.4: when the last Guide leaves, holders.guide becomes null and the tilt is [0, 0]", () => {
    const s0 = guidesRound(4, 1);
    const g = s0.holders.guide as PlayerId;
    const tilted = applyTilt(s0, g, [40, -20]);
    expect(tilted.tilt).toEqual([40, -20]);

    const gone = playersChanged(tilted, humanList([g]));
    expect(gone.guides).toEqual([]);
    expect(gone.holders.guide).toBeNull();
    expect(gone.tilt).toEqual([0, 0]);
    expect(gone.tilts).toEqual({});
    expect(applyTilt(gone, 2, [10, 10])).toBe(gone);
  });
});

describe("Requirements 2.1, 2.4, 5.4: the Guide cap and Phantoms", () => {
  it("5.4: the Guide count is capped at the Human_Player count", () => {
    expect(guidesRound(1, 3).guides).toEqual([1]);
    expect(guidesRound(2, 3).guides).toHaveLength(2);
    expect(guidesRound(3, 3).guides).toHaveLength(3);
    expect(guidesRound(4, 3).guides).toHaveLength(3);
  });

  it("5.4: no Phantom is listed in guides, with either Seat_Mode", () => {
    for (const mode of ["share", "fill"] as const) {
      const two = guidesRound(2, 3, mode);
      expect(two.guides).toHaveLength(2);
      expect(two.guides.every((id) => id === 1 || id === 2)).toBe(true);

      const three = guidesRound(3, 3, mode);
      expect(three.guides.every((id) => HUMAN_IDS.slice(0, 3).includes(id))).toBe(true);
    }
  });
});

describe("Requirements 3.6, 3.7, 3.8, 5.2: jointTilt examples", () => {
  it("5.2: two Guides at [30, 0] and [10, 0] give a Joint_Tilt of [10, 0]", () => {
    expect(jointTilt([
      [30, 0],
      [10, 0],
    ])).toEqual([10, 0]);
  });

  it("3.7: one Guide at [0, 0] and one at [30, 0] give [0, 0]", () => {
    expect(jointTilt([
      [0, 0],
      [30, 0],
    ])).toEqual([0, 0]);
  });

  it("3.8: opposite tilts [20, 0] and [-20, 0] give [0, 0]", () => {
    expect(jointTilt([
      [20, 0],
      [-20, 0],
    ])).toEqual([0, 0]);
  });

  it("5.2: one tilt gives that tilt unchanged", () => {
    expect(jointTilt([[30, 0]])).toEqual([30, 0]);
  });

  it("5.2: no tilts give [0, 0]", () => {
    expect(jointTilt([])).toEqual([0, 0]);
  });
});
