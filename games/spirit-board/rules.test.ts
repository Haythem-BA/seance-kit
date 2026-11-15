import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { allClues, makeFakeClue, makeRealClue, matchSet } from "./clues.ts";
import { CLUE_MAX_LENGTH, CLUE_MAX_MATCHES } from "./constants.ts";
import { seedRng } from "./random.ts";
import { letterArb, nonClueTextArb, seedArb, spelledArb } from "./test-arbitraries.ts";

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
