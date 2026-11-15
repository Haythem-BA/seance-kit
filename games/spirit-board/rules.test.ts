import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { allClues, makeFakeClue, makeRealClue, matchSet } from "./clues.ts";
import { CLUE_MAX_LENGTH, CLUE_MAX_MATCHES } from "./constants.ts";
import { POINTER_START } from "./board.ts";
import { CANDLE_START_MS } from "./constants.ts";
import { NAME_LIST } from "./names.ts";
import { seedRng } from "./random.ts";
import { ROLES, clueSet, dealRoles, nextLetter, phantomsNeeded, rolesOf, startRound, step } from "./rules.ts";
import type { Role, Seat, SeatMode } from "./rules.ts";
import type { PlayerId } from "../../kit/sync/messages.ts";
import {
  letterArb,
  nonClueTextArb,
  phantomIdsArb,
  seatModeArb,
  seatsArb,
  seedArb,
  spelledArb,
} from "./test-arbitraries.ts";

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

  it("3.4: share with 2 humans gives Guide + Keeper to one and Seer + Medium to the other", () => {
    const h = deal(2, "share");
    expect(h.guide).toBe(h.keeper);
    expect(h.seer).toBe(h.medium);
    expect(h.guide).not.toBe(h.seer);
    expect(phantomsNeeded(2, "share")).toBe(0);
  });

  it("3.4: share with 3 humans keeps one Role_Pair whole and splits the other", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      const h = deal(3, "share", seed);
      const wholeGK = h.guide === h.keeper;
      const wholeSM = h.seer === h.medium;
      expect(wholeGK !== wholeSM).toBe(true);
      expect(new Set(ROLES.map((r) => h[r])).size).toBe(3);
      expect(ROLES.every((r) => h[r] === 1 || h[r] === 2 || h[r] === 3)).toBe(true);
      seen.add(wholeGK ? "gk" : "sm");
    }
    expect(seen.size).toBe(2);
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

  it("3.13: Guide and Seer differ with 2 or more humans", () => {
    for (let humans = 2; humans <= 8; humans += 1) {
      for (const mode of ["share", "fill"] as const) {
        for (let seed = 0; seed < 10; seed += 1) {
          const h = deal(humans, mode, seed);
          expect(h.guide).not.toBe(h.seer);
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

        // Guide and Seer differ with 2 or more humans (3.13).
        if (humans.length >= 2) expect(h.guide).not.toBe(h.seer);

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
          if (n === 2) {
            expect(h.guide).toBe(h.keeper);
            expect(h.seer).toBe(h.medium);
          } else {
            const guideKeeperWhole = h.guide === h.keeper;
            const seerMediumWhole = h.seer === h.medium;
            expect(guideKeeperWhole !== seerMediumWhole).toBe(true);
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

  it("step returns its input unchanged with an empty report for now", () => {
    const s = start(1, "fill");
    const r = step(s, 6000, 20);
    expect(r.state).toBe(s);
    expect(r.report).toEqual({
      wrongLock: null,
      offBeat: 0,
      missed: 0,
      offFlash: 0,
      beat: null,
      signal: false,
      cluesChanged: false,
      ended: null,
    });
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
