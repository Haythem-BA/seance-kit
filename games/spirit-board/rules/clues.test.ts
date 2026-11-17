import { describe, expect, it } from "vitest";
import { allClues, makeFakeClue, makeRealClue, matchSet } from "./clues.ts";
import { CLUE_MAX_LENGTH, CLUE_MAX_MATCHES } from "../constants.ts";
import { seedRng } from "./random.ts";

const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

describe("matchSet", () => {
  it("gives the letters of every zone of the top row", () => {
    expect(matchSet("top row, far left")).toEqual(["A", "B", "C"]);
    expect(matchSet("top row, left of centre")).toEqual(["D", "E", "F"]);
    expect(matchSet("top row, dead centre")).toEqual(["G"]);
    expect(matchSet("top row, right of centre")).toEqual(["H", "I", "J"]);
    expect(matchSet("top row, far right")).toEqual(["K", "L", "M"]);
  });

  it("gives the letters of every zone of the bottom row", () => {
    expect(matchSet("bottom row, far left")).toEqual(["N", "O", "P"]);
    expect(matchSet("bottom row, left of centre")).toEqual(["Q", "R", "S"]);
    expect(matchSet("bottom row, dead centre")).toEqual(["T"]);
    expect(matchSet("bottom row, right of centre")).toEqual(["U", "V", "W"]);
    expect(matchSet("bottom row, far right")).toEqual(["X", "Y", "Z"]);
  });

  it("gives the row neighbours for 'beside the' clues, also at the row ends", () => {
    expect(matchSet("beside the A")).toEqual(["B"]);
    expect(matchSet("beside the M")).toEqual(["L"]);
    expect(matchSet("beside the N")).toEqual(["O"]);
    expect(matchSet("beside the G")).toEqual(["F", "H"]);
  });

  it("gives null for texts that are not in the phrase list", () => {
    expect(matchSet("")).toBeNull();
    expect(matchSet("top row")).toBeNull();
    expect(matchSet("top row, far middle")).toBeNull();
    expect(matchSet("middle row, far left")).toBeNull();
    expect(matchSet("beside the a")).toBeNull();
    expect(matchSet("beside the AB")).toBeNull();
    expect(matchSet("beside the ")).toBeNull();
    expect(matchSet("beside the 1")).toBeNull();
  });
});

describe("allClues", () => {
  it("holds 10 zone clues and 26 neighbour clues with 1 to 3 letters each", () => {
    const clues = allClues();
    expect(clues).toHaveLength(36);
    expect(new Set(clues.map((c) => c.text)).size).toBe(36);
    for (const c of clues) {
      expect(c.letters).toEqual(matchSet(c.text));
      expect(c.letters.length).toBeGreaterThanOrEqual(1);
      expect(c.letters.length).toBeLessThanOrEqual(CLUE_MAX_MATCHES);
    }
  });

  it("keeps every text within the length limit", () => {
    const longest = Math.max(...allClues().map((c) => c.text.length));
    expect(longest).toBeLessThanOrEqual(CLUE_MAX_LENGTH);
    expect(longest).toBe("bottom row, right of centre".length);
  });
});

describe("makeRealClue and makeFakeClue", () => {
  it("makes a Real_Clue that holds the letter and a Fake_Clue that leaves it out", () => {
    for (const letter of LETTERS) {
      for (let seed = 0; seed < 20; seed += 1) {
        const real = makeRealClue(letter, seedRng(seed));
        expect(real.clue.letters).toContain(letter);
        expect(real.clue.letters).toEqual(matchSet(real.clue.text));
        const fake = makeFakeClue(letter, real.clue, real.rng);
        expect(fake.clue.letters).not.toContain(letter);
        expect(fake.clue.letters).toEqual(matchSet(fake.clue.text));
      }
    }
  });

  it("never returns the Real_Clue's text as the Fake_Clue", () => {
    for (const letter of LETTERS) {
      for (const real of allClues()) {
        for (let seed = 0; seed < 5; seed += 1) {
          const fake = makeFakeClue(letter, real, seedRng(seed));
          expect(fake.clue.text).not.toBe(real.text);
        }
      }
    }
  });

  it("makes both kinds of Real_Clue across seeds and is repeatable", () => {
    const texts = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) texts.add(makeRealClue("G", seedRng(seed)).clue.text);
    expect([...texts].some((t) => t.startsWith("beside the "))).toBe(true);
    expect([...texts].some((t) => t.startsWith("top row"))).toBe(true);
    expect(makeRealClue("G", seedRng(7))).toEqual(makeRealClue("G", seedRng(7)));
  });
});
