// fast-check generators for the Spirit Board tests.
import fc from "fast-check";
import type { PlayerId } from "../../kit/sync/messages.ts";
import { NAME_LIST } from "./names.ts";
import { BOARD_H, BOARD_W } from "./board.ts";
import { startRound } from "./rules.ts";
import type { RoundState, Seat, SeatMode } from "./rules.ts";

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

/** A coordinate on one Board axis, with the two edges drawn often. */
function axisArb(size: number): fc.Arbitrary<number> {
  return fc.oneof(
    { arbitrary: fc.constantFrom(0, size, size / 2), weight: 1 },
    { arbitrary: fc.double({ min: 0, max: size, noNaN: true, noDefaultInfinity: true }), weight: 2 },
    { arbitrary: fc.integer({ min: 0, max: size }), weight: 1 },
  );
}

/** A Pointer position inside the Board, edges and corners included. */
export const pointerArb: fc.Arbitrary<{ x: number; y: number }> = fc
  .tuple(axisArb(BOARD_W), axisArb(BOARD_H))
  .map(([x, y]) => ({ x, y }));

/** A Drift direction: an angle in a turn, or any finite angle. */
export const driftAngleArb: fc.Arbitrary<number> = fc.oneof(
  fc.double({ min: 0, max: 2 * Math.PI, noNaN: true, noDefaultInfinity: true }),
  fc.constantFrom(0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2 * Math.PI),
  fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true }),
);

/** A valid Tilt_Value: two whole numbers from -90 to 90, the extremes drawn often. */
export const tiltValueArb: fc.Arbitrary<[number, number]> = fc.tuple(
  fc.oneof(fc.integer({ min: -90, max: 90 }), fc.constantFrom(-90, 0, 90)),
  fc.oneof(fc.integer({ min: -90, max: 90 }), fc.constantFrom(-90, 0, 90)),
);

/** A step length: 0, negative, NaN, Infinity, very large, and ordinary values. */
export const stepLengthArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(
    0,
    -0,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.MAX_VALUE,
    -Number.MAX_VALUE,
    1e300,
    1e9,
  ),
  fc.integer({ min: -1000, max: 100_000 }),
  fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
  fc.double({ min: 0, max: 1e308, noNaN: true, noDefaultInfinity: true }),
  fc.double(),
);

/**
 * A Playing Round_State from a seeded start with a crafted Pointer (anywhere inside the
 * Board), a crafted Drift (angle and change time) and a `now` for the call. The tilt is
 * left at [0, 0]: tests set it with `applyTilt`.
 */
export const roundStateArb: fc.Arbitrary<{ state: RoundState; now: number }> = fc
  .record({
    seed: seedArb,
    startedAt: fc.integer({ min: 0, max: 1_000_000 }),
    pointer: pointerArb,
    angle: driftAngleArb,
    nextAtOffset: fc.integer({ min: -5000, max: 20_000 }),
    elapsed: fc.integer({ min: 0, max: 200_000 }),
  })
  .map(({ seed, startedAt, pointer, angle, nextAtOffset, elapsed }) => {
    const started = startRound({ humans: [{ id: 1, slot: 1 }], phantoms: [101, 102], mode: "fill", seed, now: startedAt });
    if (!started.ok) throw new Error(started.why);
    const now = startedAt + elapsed;
    const state: RoundState = {
      ...started.state,
      pointer,
      drift: { angle, nextAt: now + nextAtOffset },
    };
    return { state, now };
  });

/** One call of a Beat scenario: a step or a Keeper Tap_Event, at `rel` ms after the Round start. */
export type BeatOp = { kind: "step" | "tap"; rel: number };

/** A Round for the Beat tests and the time-ordered calls to play on it. */
export type BeatScenario = { state: RoundState; ops: readonly BeatOp[] };

/** The longest Round time of a Beat scenario, in ms. */
export const BEAT_SCENARIO_MS = 60_000;
/** The most Keeper taps of a Beat scenario. */
export const BEAT_SCENARIO_TAPS = 40;
const BEAT_SCENARIO_STEPS = 120;

/**
 * A time inside the scenario: anywhere, or close to a Beat_Window edge (850 ms, 1000 ms,
 * 1350 ms, ... with the values one ms either side drawn often).
 */
const beatTimeArb: fc.Arbitrary<number> = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: BEAT_SCENARIO_MS }), weight: 2 },
  {
    arbitrary: fc
      .tuple(fc.integer({ min: 0, max: 61 }), fc.constantFrom(-151, -150, -149, -1, 0, 1, 349, 350, 351))
      .map(([beat, offset]) => Math.min(BEAT_SCENARIO_MS, Math.max(0, beat * 1000 + offset))),
    weight: 3,
  },
);

/**
 * A Playing Round with every letter dark and unlit (so that no Lock can happen), and a
 * time-ordered mix of steps and Keeper taps: at most 60 s of Round time and at most 40 taps.
 * The calls are sorted by time; calls at the same time come in any order.
 */
export const beatScenarioArb: fc.Arbitrary<BeatScenario> = fc
  .record({
    seed: seedArb,
    startedAt: fc.integer({ min: 0, max: 1_000_000 }),
    steps: fc.array(beatTimeArb, { maxLength: BEAT_SCENARIO_STEPS }),
    taps: fc.array(beatTimeArb, { maxLength: BEAT_SCENARIO_TAPS }),
    ties: fc.array(fc.integer({ min: 0, max: 1000 }), {
      minLength: BEAT_SCENARIO_STEPS + BEAT_SCENARIO_TAPS,
      maxLength: BEAT_SCENARIO_STEPS + BEAT_SCENARIO_TAPS,
    }),
  })
  .map(({ seed, startedAt, steps, taps, ties }) => {
    const started = startRound({ humans: [{ id: 1, slot: 1 }], phantoms: [101, 102], mode: "fill", seed, now: startedAt });
    if (!started.ok) throw new Error(started.why);
    const state: RoundState = {
      ...started.state,
      dark: "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
      litUntil: startedAt,
    };
    const ops = [
      ...steps.map((rel): BeatOp => ({ kind: "step", rel })),
      ...taps.map((rel): BeatOp => ({ kind: "tap", rel })),
    ]
      .map((op, i) => ({ op, tie: ties[i] as number }))
      .sort((a, b) => a.op.rel - b.op.rel || a.tie - b.tie)
      .map(({ op }) => op);
    return { state, ops };
  });

/** The Player ids of `candleScenarioArb`: the Guide and Seer (1), the Medium (101), the Keeper (102) and a stranger. */
export const CANDLE_SENDERS: readonly PlayerId[] = [1, 101, 102, 999];

/** One call of a Candle scenario, made `gap` ms after the call before it (the first one after the scenario's start). */
export type CandleCall =
  | { kind: "step"; gap: number; stepMs: number }
  | { kind: "tilt"; gap: number; from: PlayerId; value: unknown }
  | { kind: "tap"; gap: number; from: PlayerId }
  | { kind: "shake"; gap: number; from: PlayerId }
  | { kind: "players"; gap: number; list: readonly { id: PlayerId; st: string }[] }
  | { kind: "link-down"; gap: number };

/** A Playing Round, the Screen time the calls count from, and the calls to make on it. */
export type CandleScenario = { state: RoundState; now: number; calls: readonly CandleCall[] };

const candleGapArb: fc.Arbitrary<number> = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: 1500 }), weight: 4 },
  { arbitrary: fc.constantFrom(0, 1, 150, 350, 849, 850, 1000, 3000, 3001), weight: 2 },
  { arbitrary: fc.integer({ min: 0, max: 12_000 }), weight: 1 },
);

/** A step length of whole ms (so sums stay exact), long ones often, and the lengths that count as 0 ms. */
const candleStepMsArb: fc.Arbitrary<number> = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: 3000 }), weight: 4 },
  { arbitrary: fc.integer({ min: 2000, max: 3000 }), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 100 }), weight: 2 },
  { arbitrary: fc.constantFrom(Number.NaN, -1, -1000, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY), weight: 1 },
);

const candleSenderArb: fc.Arbitrary<PlayerId> = fc.constantFrom(...CANDLE_SENDERS);

/** A tilt payload: a valid Tilt_Value, or anything at all. */
const candleTiltPayloadArb: fc.Arbitrary<unknown> = fc.oneof(
  { arbitrary: tiltValueArb, weight: 3 },
  { arbitrary: fc.anything(), weight: 1 },
);

/** A Player list: any of the 4 senders, each left out or listed with any status. */
const candlePlayerListArb: fc.Arbitrary<{ id: PlayerId; st: string }[]> = fc
  .tuple(...CANDLE_SENDERS.map(() => fc.constantFrom("absent", "connected", "dropped", "unknown")))
  .map((sts) =>
    CANDLE_SENDERS.flatMap((id, i) => (sts[i] === "absent" ? [] : [{ id, st: sts[i] as string }])),
  );

const candleCallArb: fc.Arbitrary<CandleCall> = fc.oneof(
  { arbitrary: fc.record({ kind: fc.constant("step" as const), gap: candleGapArb, stepMs: candleStepMsArb }), weight: 5 },
  {
    arbitrary: fc.record({
      kind: fc.constant("tilt" as const),
      gap: candleGapArb,
      from: candleSenderArb,
      value: candleTiltPayloadArb,
    }),
    weight: 2,
  },
  { arbitrary: fc.record({ kind: fc.constant("tap" as const), gap: candleGapArb, from: candleSenderArb }), weight: 3 },
  { arbitrary: fc.record({ kind: fc.constant("shake" as const), gap: candleGapArb, from: candleSenderArb }), weight: 3 },
  {
    arbitrary: fc.record({ kind: fc.constant("players" as const), gap: candleGapArb, list: candlePlayerListArb }),
    weight: 1,
  },
  { arbitrary: fc.record({ kind: fc.constant("link-down" as const), gap: candleGapArb }), weight: 1 },
);

/**
 * A Playing Round (1 human Guide and Seer, a Medium, a Keeper; the Pointer anywhere inside the Board; the
 * Drift crafted; up to 20 s of Round time already passed) and a mixed sequence of up to 60 calls: steps,
 * tilts (valid or any value), Keeper taps and Medium shakes, each from any of 4 senders, Player list changes
 * (any subset of the senders with any status) and Screen_Link losses. The calls come in time order.
 */
export const candleScenarioArb: fc.Arbitrary<CandleScenario> = fc
  .record({
    seed: seedArb,
    startedAt: fc.integer({ min: 0, max: 1_000_000 }),
    elapsed: fc.integer({ min: 0, max: 20_000 }),
    pointer: pointerArb,
    angle: driftAngleArb,
    nextAtOffset: fc.integer({ min: -5000, max: 20_000 }),
    calls: fc.array(candleCallArb, { maxLength: 60 }),
  })
  .map(({ seed, startedAt, elapsed, pointer, angle, nextAtOffset, calls }) => {
    const started = startRound({ humans: [{ id: 1, slot: 1 }], phantoms: [101, 102], mode: "fill", seed, now: startedAt });
    if (!started.ok) throw new Error(started.why);
    const now = startedAt + elapsed;
    const state: RoundState = { ...started.state, pointer, drift: { angle, nextAt: now + nextAtOffset } };
    return { state, now, calls };
  });
