// fast-check generators for the Spirit Board tests.
import fc from "fast-check";
import { NAME_LIST } from "./names.ts";

/** A seed for the seeded generator: any uint32. */
export const seedArb: fc.Arbitrary<number> = fc.integer({ min: 0, max: 0xffffffff });

/** A Ghost_Name from the Name_List. */
export const ghostNameArb: fc.Arbitrary<string> = fc.constantFrom(...NAME_LIST);

/** A Ghost_Name and the Spelled_Letters so far: a prefix shorter than the name. */
export const spelledArb: fc.Arbitrary<{ name: string; spelled: string }> = ghostNameArb.chain(
  (name) =>
    fc.integer({ min: 0, max: name.length - 1 }).map((n) => ({ name, spelled: name.slice(0, n) })),
);

/** One Board letter, A to Z. */
export const letterArb: fc.Arbitrary<string> = fc.constantFrom(
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
);

/**
 * A string that is not a text of the Clue_Phrase_List: arbitrary strings, near misses of
 * listed texts (changed case, cut short, extra characters) and odd "beside the" endings.
 */
export function nonClueTextArb(listedTexts: readonly string[]): fc.Arbitrary<string> {
  const listed = new Set(listedTexts);
  const listedText = fc.constantFrom(...listedTexts);
  return fc
    .oneof(
      fc.string({ maxLength: 60 }),
      fc.string({ unit: "grapheme", maxLength: 20 }),
      listedText.map((t) => t.toUpperCase()),
      listedText.map((t) => t.slice(0, -1)),
      listedText.map((t) => t.slice(1)),
      fc.tuple(listedText, fc.string({ minLength: 1, maxLength: 3 })).map(([t, s]) => t + s),
      fc.tuple(listedText, fc.string({ minLength: 1, maxLength: 3 })).map(([t, s]) => s + t),
      fc.string({ maxLength: 4 }).map((s) => `beside the ${s}`),
      fc.constantFrom("a", "z", "1", " ", "AB").map((s) => `beside the ${s}`),
      fc.constantFrom("", " ", "top row", "bottom row", "beside the", "beside the  A"),
    )
    .filter((s) => !listed.has(s));
}
