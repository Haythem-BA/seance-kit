import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { allClues, makeFakeClue, makeRealClue } from "./clues.ts";
import { CLUE_MAX_LENGTH, CLUE_MAX_MATCHES } from "./constants.ts";
import { seedRng } from "./random.ts";
import { seedArb, spelledArb } from "./test-arbitraries.ts";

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
