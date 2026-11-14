// fast-check generators for the input kit. Test-only: not imported by any
// client or server code.

import fc from "fast-check";

/** Whole-number angles on the edges and just beyond them. */
const edgeAngles = fc.constantFrom(90, -90, 91, -91, 89, -89, 180, -180, 360, -360, 1e6, -1e6);

/** Angles ending in .5, such as 45.5 and -45.5, inside and outside the range. */
const halfAngles = fc.integer({ min: -200, max: 200 }).map((n) => n + 0.5);

/** Values that must map to 0: NaN, ±Infinity, -0 and 0. */
const specialAngles = fc.constantFrom(NaN, Infinity, -Infinity, -0, 0);

/** Any double (including NaN, ±Infinity and -0), biased toward halves, edges and special values. */
export const angleDouble: fc.Arbitrary<number> = fc.oneof(
  { weight: 4, arbitrary: fc.double() },
  { weight: 2, arbitrary: fc.double({ min: -200, max: 200, noNaN: true }) },
  { weight: 2, arbitrary: halfAngles },
  { weight: 2, arbitrary: edgeAngles },
  { weight: 2, arbitrary: specialAngles },
);
