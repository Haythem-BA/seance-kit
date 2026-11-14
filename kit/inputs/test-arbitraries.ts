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

export type Reading = { t: number; size: number };

/** Sizes around the shake threshold (20), plus ordinary and large values. */
const readingSize: fc.Arbitrary<number> = fc.oneof(
  { weight: 2, arbitrary: fc.constantFrom(0, 19.999, 20, 20.001, 20.5, 21, 40) },
  { weight: 3, arbitrary: fc.double({ min: 0, max: 60, noNaN: true }) },
);

/** Time steps biased toward the 1000 ms cooldown boundary. */
const timeStep: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(0, 1, 999, 1000, 1001) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 3000 }) },
);

/** Reading lists with non-decreasing times. */
export const readingList: fc.Arbitrary<Reading[]> = fc
  .tuple(
    fc.integer({ min: 0, max: 100000 }),
    fc.array(fc.tuple(timeStep, readingSize), { maxLength: 60 }),
  )
  .map(([start, steps]) => {
    let t = start;
    return steps.map(([dt, size]) => {
      t += dt;
      return { t, size };
    });
  });

/** Valid vote ids (whole, 0..2^53 - 1), biased toward the edges. No -0. */
const validVoteId: fc.Arbitrary<number> = fc.oneof(
  { weight: 2, arbitrary: fc.constantFrom(0, 1, Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 1000 }) },
  { weight: 3, arbitrary: fc.maxSafeNat() },
);

/** Valid choice indexes 0..7. */
const validChoiceIndex: fc.Arbitrary<number> = fc.integer({ min: 0, max: 7 });

/** Any valid Input_Event. No -0, so JSON round-trips the values unchanged. */
export const validInputEvent: fc.Arbitrary<
  { k: "tap" } | { k: "shake" } | { k: "vote"; id: number; c: number }
> = fc.oneof(
  fc.constant({ k: "tap" as const }),
  fc.constant({ k: "shake" as const }),
  fc.record({ k: fc.constant("vote" as const), id: validVoteId, c: validChoiceIndex }),
);

/** Doubles for `id`: valid ids, values next to the limits, fractions, negatives, NaN, ±Infinity, -0. */
const idDouble: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: validVoteId },
  { weight: 2, arbitrary: fc.double() },
  {
    weight: 2,
    arbitrary: fc.constantFrom(
      -1,
      -0,
      0.5,
      1.5,
      Number.MAX_SAFE_INTEGER + 1,
      Number.MAX_SAFE_INTEGER + 2,
      2 ** 60,
      NaN,
      Infinity,
      -Infinity,
    ),
  },
);

/** Doubles for `c`: valid indexes, values next to 0 and 7, fractions, negatives, NaN, ±Infinity, -0. */
const choiceDouble: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: validChoiceIndex },
  { weight: 2, arbitrary: fc.double() },
  { weight: 2, arbitrary: fc.constantFrom(-1, -0, 0.5, 6.5, 7.5, 8, 9, 100, NaN, Infinity, -Infinity) },
);

/** `(id, c)` pairs of any doubles, about half of them valid. */
export const voteArgs: fc.Arbitrary<[number, number]> = fc.tuple(idDouble, choiceDouble);

/** Any JSON value, plus objects with an own "__proto__" key as `JSON.parse` makes them. */
export const anyJson: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 3, arbitrary: fc.jsonValue() },
  {
    weight: 1,
    arbitrary: fc
      .jsonValue()
      .map((v) => JSON.parse(`{"__proto__":${JSON.stringify(v)}}`) as unknown),
  },
);

/** Values of the wrong type or in the wrong range, to put into a field. */
const retypedValue: fc.Arbitrary<unknown> = fc.oneof(
  fc.constantFrom<unknown>(
    null,
    true,
    false,
    "",
    "1",
    "tap",
    [],
    [1],
    {},
    { k: "tap" },
    -1,
    0.5,
    8,
    Number.MAX_SAFE_INTEGER + 1,
  ),
  fc.jsonValue(),
  fc.double({ noNaN: true }),
);

/** Spellings of `k`: wrong case, wrong word, empty, or another valid word. */
const changedKind: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(
  "Tap",
  "TAP",
  "Shake",
  "Vote",
  "VOTE",
  "tap ",
  " vote",
  "taps",
  "",
  "click",
  "tap",
  "shake",
  "vote",
);

type Obj = Record<string, unknown>;

function withField(o: Obj, key: string, value: unknown): Obj {
  return Object.fromEntries([...Object.entries(o).filter(([name]) => name !== key), [key, value]]);
}

/**
 * A valid Input_Event with at most one change: a field removed, added or
 * retyped, `k` changed, or `id` or `c` replaced by any double. Some results
 * are still valid, so a test needs its own reference predicate.
 */
export const mutatedInputEvent: fc.Arbitrary<unknown> = fc
  .tuple(
    validInputEvent,
    fc.constantFrom("none", "remove", "add", "retype", "kind", "id", "c"),
    fc.nat(2),
    fc.constantFrom("x", "id", "c", "k", "K", "__proto__", "constructor", ""),
    retypedValue,
    changedKind,
    idDouble,
    choiceDouble,
  )
  .map(([event, change, pick, extraKey, value, kind, id, c]): unknown => {
    const o: Obj = { ...event };
    const keys = Object.keys(o);
    const key = keys[pick % keys.length] as string;
    switch (change) {
      case "remove":
        return Object.fromEntries(Object.entries(o).filter(([name]) => name !== key));
      case "add":
        return withField(o, extraKey, value);
      case "retype":
        return withField(o, key, value);
      case "kind":
        return withField(o, "k", kind);
      case "id":
        return withField(o, "id", id);
      case "c":
        return withField(o, "c", c);
      default:
        return o;
    }
  });

/** One UTF-16 code unit: plain, markup-like, or a lone surrogate (high or low). */
const choiceUnit: fc.Arbitrary<string> = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0x20, max: 0x7e }).map((n) => String.fromCharCode(n)) },
  { weight: 2, arbitrary: fc.constantFrom("<", "&", ">", '"', "'", "\n", "\\") },
  { weight: 2, arbitrary: fc.integer({ min: 0xd800, max: 0xdfff }).map((n) => String.fromCharCode(n)) },
  { weight: 1, arbitrary: fc.integer({ min: 0, max: 0xffff }).map((n) => String.fromCharCode(n)) },
);

/** A valid Choice: 1 to 40 UTF-16 code units, often with `<`, `&` and lone surrogates. */
export const validChoice: fc.Arbitrary<string> = fc
  .oneof(
    { weight: 3, arbitrary: fc.array(choiceUnit, { minLength: 1, maxLength: 40 }) },
    { weight: 1, arbitrary: fc.array(choiceUnit, { minLength: 40, maxLength: 40 }) },
    { weight: 1, arbitrary: fc.array(choiceUnit, { minLength: 1, maxLength: 1 }) },
  )
  .map((units) => units.join(""));

/** Strings of 0 to 45 code units, so some are empty or too long. */
export const anyChoiceString: fc.Arbitrary<string> = fc
  .array(choiceUnit, { maxLength: 45 })
  .map((units) => units.join(""));

/** 1 to 8 valid Choices. */
export const validChoices: fc.Arbitrary<string[]> = fc.array(validChoice, { minLength: 1, maxLength: 8 });

/** Any valid Screen_Command. No -0 in `id`, so JSON round-trips it unchanged. */
export const validScreenCommand: fc.Arbitrary<
  | { k: "signal" }
  | { k: "vote-close"; id: number }
  | { k: "vote-open"; id: number; ch: string[] }
> = fc.oneof(
  fc.constant({ k: "signal" as const }),
  fc.record({ k: fc.constant("vote-close" as const), id: validVoteId }),
  fc.record({ k: fc.constant("vote-open" as const), id: validVoteId, ch: validChoices }),
);

/** `(id, ch)` pairs for `voteOpenCommand`: any id double and 0 to 10 strings of 0 to 45 units. */
export const voteOpenArgs: fc.Arbitrary<[number, string[]]> = fc.tuple(
  idDouble,
  fc.oneof(
    { weight: 2, arbitrary: validChoices },
    { weight: 2, arbitrary: fc.array(anyChoiceString, { maxLength: 10 }) },
  ),
);

/** Any double for a vote `id`, for the `voteCloseCommand` bad-input check. */
export const anyVoteIdDouble: fc.Arbitrary<number> = idDouble;

/** Values for a `ch` field: valid lists, and lists that are empty, too long, or hold a bad label. */
const changedChoices: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 2, arbitrary: validChoices },
  {
    weight: 4,
    arbitrary: fc.constantFrom<unknown>(
      [],
      Array(8).fill("a"),
      Array(9).fill("a"),
      Array(20).fill("a"),
      [""],
      ["a", ""],
      ["a".repeat(40)],
      ["a".repeat(41)],
      [1],
      [null],
      [["a"]],
      [{}],
      ["a", 1],
      "a",
      "",
      null,
      {},
      { length: 1, 0: "a" },
      7,
    ),
  },
  { weight: 2, arbitrary: fc.array(fc.oneof(anyChoiceString, fc.jsonValue()), { maxLength: 10 }) },
);

/** Spellings of `k` for Screen_Commands: wrong case, wrong word, empty, or another valid word. */
const changedCommandKind: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(
  "Signal",
  "SIGNAL",
  "Vote-Open",
  "vote_open",
  "voteopen",
  "vote-open ",
  " vote-close",
  "vote",
  "tap",
  "",
  "signal",
  "vote-open",
  "vote-close",
);

/**
 * A valid Screen_Command with at most one change: a field removed, added or
 * retyped, `k` changed, `id` replaced by any double, or `ch` replaced by a
 * list that may be bad. Some results are still valid, so a test needs its
 * own reference predicate.
 */
export const mutatedScreenCommand: fc.Arbitrary<unknown> = fc
  .tuple(
    validScreenCommand,
    fc.constantFrom("none", "remove", "add", "retype", "kind", "id", "ch"),
    fc.nat(2),
    fc.constantFrom("x", "id", "ch", "k", "K", "__proto__", "constructor", ""),
    retypedValue,
    changedCommandKind,
    idDouble,
    changedChoices,
  )
  .map(([command, change, pick, extraKey, value, kind, id, ch]): unknown => {
    const o: Obj = { ...command };
    const keys = Object.keys(o);
    const key = keys[pick % keys.length] as string;
    switch (change) {
      case "remove":
        return Object.fromEntries(Object.entries(o).filter(([name]) => name !== key));
      case "add":
        return withField(o, extraKey, value);
      case "retype":
        return withField(o, key, value);
      case "kind":
        return withField(o, "k", kind);
      case "id":
        return withField(o, "id", id);
      case "ch":
        return withField(o, "ch", ch);
      default:
        return o;
    }
  });
