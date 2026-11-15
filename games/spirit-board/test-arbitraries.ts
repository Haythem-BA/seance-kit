// fast-check generators for the Spirit Board tests.
import fc from "fast-check";
import type { PlayerId } from "../../kit/sync/messages.ts";
import { NAME_LIST } from "./names.ts";
import type { Seat, SeatMode } from "./rules.ts";

/** A seed for the seeded generator: any uint32. */
export const seedArb: fc.Arbitrary<number> = fc.integer({ min: 0, max: 0xffffffff });

/** A Ghost_Name from the Name_List. */
export const ghostNameArb: fc.Arbitrary<string> = fc.constantFrom(...NAME_LIST);

/** A Ghost_Name and the Spelled_Letters so far: a prefix shorter than the name. */
export const spelledArb: fc.Arbitrary<{ name: string; spelled: string }> = ghostNameArb.chain(
  (name) =>
    fc.integer({ min: 0, max: name.length - 1 }).map((n) => ({ name, spelled: name.slice(0, n) })),
);

/**
 * A Seat list of 1 to 8 Human_Players with distinct Slots from 1 to 8 and distinct Player ids
 * from 1 to 999, in any order.
 */
export const seatsArb: fc.Arbitrary<Seat[]> = fc
  .tuple(
    fc.uniqueArray(fc.integer({ min: 1, max: 8 }), { minLength: 1, maxLength: 8 }),
    fc.uniqueArray(fc.integer({ min: 1, max: 999 }), { minLength: 8, maxLength: 8 }),
  )
  .map(([slots, ids]) => slots.map((slot, i) => ({ id: ids[i] as number, slot })));

/** Either Seat_Mode. */
export const seatModeArb: fc.Arbitrary<SeatMode> = fc.constantFrom<SeatMode>("share", "fill");

/** Two distinct Phantom ids, none of them a human id of `seatsArb` (those are 1 to 999). */
export const phantomIdsArb: fc.Arbitrary<[PlayerId, PlayerId]> = fc
  .uniqueArray(fc.integer({ min: 1000, max: 9999 }), { minLength: 2, maxLength: 2 })
  .map(([a, b]) => [a as number, b as number]);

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
