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
