// fast-check generators for the Spirit Board tests.
import fc from "fast-check";
import type { Json, PlayerId } from "../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";
import { NAME_LIST } from "./rules/names.ts";
import { BOARD_H, BOARD_W, FIELDS } from "./rules/board.ts";
import { BEAT_INTERVAL_MS, CANDLE_START_MS, HOST_TICK_MS, LOCK_HOLD_MS, SHAKE_WINDOW_MS, TILT_FULL_SPEED } from "./constants.ts";
import type { Rgba } from "../../kit/look/colour.ts";
import { over, parseHex } from "../../kit/look/colour.ts";
import type { IntensityInput } from "./rules/intensity.ts";
import type { DarkEffect, RedPart } from "./look/flash-guard.ts";
import {
  BOARD_LIGHT_OPACITY,
  CRACK_GLOW_FRENZY,
  CRACK_OPACITY_FRENZY,
  FOG_OPACITY_FRENZY,
  HEART_PEAK_GLOW_CALM_PCT,
  HEART_PEAK_GLOW_FRENZY_PCT,
  HEART_RESTING_GLOW,
  RED_EDGE_PEAK_FRENZY,
  WOOD_FACE_KEYS_PCT,
} from "./look/motion.ts";
import { THEME } from "./theme.ts";
import { applyEvent, applyTilt, nextLetter, startRound, step } from "./rules/rules.ts";
import type { Phase, Report, Role, RoundState, Seat, SeatMode } from "./rules/rules.ts";
import type { FrameInput } from "./screen/screen-frame.ts";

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

/** A finite Calm_Value or Frenzy_Value with an absolute value of at most 1,000,000, the edges drawn often. */
const motionValueArb: fc.Arbitrary<number> = fc.oneof(
  fc.double({ min: -1_000_000, max: 1_000_000, noNaN: true, noDefaultInfinity: true }),
  fc.integer({ min: -1_000_000, max: 1_000_000 }),
  fc.double({ min: -1, max: 1, noNaN: true, noDefaultInfinity: true }),
  fc.constantFrom(0, -0, 1, -1, 1_000_000, -1_000_000, Number.MIN_VALUE, -Number.MIN_VALUE),
);

/**
 * A Calm_Value and a Frenzy_Value for the Blend: each finite with an absolute value of at most
 * 1,000,000, with the Calm_Value below, above or equal to the Frenzy_Value.
 */
export const calmFrenzyArb: fc.Arbitrary<{ calm: number; frenzy: number }> = fc.oneof(
  { arbitrary: fc.record({ calm: motionValueArb, frenzy: motionValueArb }), weight: 4 },
  { arbitrary: motionValueArb.map((v) => ({ calm: v, frenzy: v })), weight: 1 },
);

/** Any Phase. */
export const phaseArb: fc.Arbitrary<Phase> = fc.constantFrom<Phase>("lobby", "playing", "won", "lost");

/**
 * A Candle_Time: negative values, 0, values around and above Candle_Start, ±Infinity and NaN,
 * with the Low_Candle edge (45000 ms) and the examples of Requirement 3.9 drawn often.
 */
export const candleTimeArb: fc.Arbitrary<number> = fc.oneof(
  {
    arbitrary: fc.constantFrom(
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      0,
      -0,
      -5,
      1,
      22_500,
      44_999,
      45_000,
      45_001,
      CANDLE_START_MS,
      CANDLE_START_MS + 1,
      Number.MAX_VALUE,
      -Number.MAX_VALUE,
    ),
    weight: 2,
  },
  { arbitrary: fc.integer({ min: -10_000, max: CANDLE_START_MS * 2 }), weight: 2 },
  { arbitrary: fc.double({ min: 0, max: 60_000, noNaN: true, noDefaultInfinity: true }), weight: 2 },
  { arbitrary: fc.double(), weight: 1 },
);

/**
 * An Intensity_Function argument: any Phase, a Ghost_Name length from 4 to 6, a Spelled_Letters
 * count from 0 to length − 1, a Candle_Time from `candleTimeArb` (with NaN and ±Infinity) and the
 * starting Candle_Start.
 */
export const intensityArgArb: fc.Arbitrary<IntensityInput> = fc
  .record({ phase: phaseArb, nameLength: fc.integer({ min: 4, max: 6 }), candle: candleTimeArb })
  .chain(({ phase, nameLength, candle }) =>
    fc
      .integer({ min: 0, max: nameLength - 1 })
      .map((spelled) => ({ phase, spelled, nameLength, candle, candleStart: CANDLE_START_MS })),
  );

/**
 * The under-colour lists of Property 41, one per effect: the Glow and the Board_Light (`glow`), the
 * flame layers and blue base (`flame`), the hold mark (`hold-mark`), the Crack glow (`crack-glow`)
 * and the Screen Heart glow (`screen-heart-glow`).
 */
export type UnderColourList = "glow" | "flame" | "hold-mark" | "crack-glow" | "screen-heart-glow";

/** A colour that can lie under an effect, with a name that says how it is mixed from the Theme. */
export type UnderColour = { name: string; colour: Rgba };

type ThemeColourName = keyof typeof THEME.colours;

/** A plain Theme colour as an under-colour. */
const themeUnder = (name: ThemeColourName): fc.Arbitrary<UnderColour> =>
  fc.constant({ name, colour: parseHex(THEME.colours[name]) });

/** An opacity from 0 to `max`, both ends drawn often. */
const opacityUpToArb = (max: number): fc.Arbitrary<number> =>
  fc.oneof(fc.constantFrom(0, max), fc.double({ min: 0, max, noNaN: true }));

/** The Theme colour `top` at an opacity from 0 to `max` over an under-colour of `under`. */
const litUnder = (top: ThemeColourName, max: number, under: fc.Arbitrary<UnderColour>): fc.Arbitrary<UnderColour> =>
  fc.tuple(opacityUpToArb(max), under).map(([a, u]) => ({
    name: `${top} at ${a} over (${u.name})`,
    colour: over(parseHex(THEME.colours[top]), a, u.colour),
  }));

/** `room` and `room` with `fog` at up to `FOG_OPACITY_FRENZY`. */
const roomUnders: fc.Arbitrary<UnderColour> = fc.oneof(
  themeUnder("room"),
  litUnder("fog", FOG_OPACITY_FRENZY, themeUnder("room")),
);

/** The Glow's list: `room`, `room` with `fog` at up to `FOG_OPACITY_FRENZY`, `wood`, `phoneBg` and `phoneGlow`. */
const warmUnders: fc.Arbitrary<UnderColour> = fc.oneof(
  roomUnders,
  themeUnder("wood"),
  themeUnder("phoneBg"),
  themeUnder("phoneGlow"),
);

/**
 * An under-colour from one list of Property 41, read from the Theme, with each mixed layer at an
 * opacity from 0 to its top value (both ends drawn often):
 * - `glow`: `room`, `room` with `fog` at up to `FOG_OPACITY_FRENZY`, `wood`, `phoneBg`, `phoneGlow`;
 * - `flame`: the `glow` list, and each of its colours lit by `glow` at up to `BOARD_LIGHT_OPACITY`;
 * - `hold-mark`: `wood`, and the Crack glow (`danger` at up to `CRACK_GLOW_FRENZY` over `wood`);
 * - `crack-glow`: `wood`, `crack` over `wood` at up to `CRACK_OPACITY_FRENZY`, and `wood` lit by
 *   `glow` at up to `BOARD_LIGHT_OPACITY`;
 * - `screen-heart-glow`: `room`, and `room` with `fog` at up to `FOG_OPACITY_FRENZY`.
 */
export function underColourArb(list: UnderColourList): fc.Arbitrary<UnderColour> {
  const wood = themeUnder("wood");
  switch (list) {
    case "glow":
      return warmUnders;
    case "flame":
      return fc.oneof(warmUnders, litUnder("glow", BOARD_LIGHT_OPACITY, warmUnders));
    case "hold-mark":
      return fc.oneof(wood, litUnder("danger", CRACK_GLOW_FRENZY, wood));
    case "crack-glow":
      return fc.oneof(
        wood,
        litUnder("crack", CRACK_OPACITY_FRENZY, wood),
        litUnder("glow", BOARD_LIGHT_OPACITY, wood),
      );
    case "screen-heart-glow":
      return roomUnders;
  }
}

/** One level pair of a dark effect: its colour at two levels `a1`, `a2` over one under-colour. */
export type LevelPair = { top: ThemeColourName; a1: number; a2: number; under: UnderColour };

/** An opacity from `lo` to `hi`, both ends drawn often. */
const levelArb = (lo: number, hi: number): fc.Arbitrary<number> =>
  fc.oneof(fc.constantFrom(lo, hi), fc.double({ min: lo, max: hi, noNaN: true }));

/** Two levels from `lo` to `hi` of `top` over an under-colour of `under`. */
const pairOver = (top: ThemeColourName, lo: number, hi: number, under: fc.Arbitrary<UnderColour>): fc.Arbitrary<LevelPair> =>
  fc.record({ a1: levelArb(lo, hi), a2: levelArb(lo, hi), under }).map(({ a1, a2, under: u }) => ({ top, a1, a2, under: u }));

/** The peak Heart glow opacity at a peak glow percent: resting × (1 + percent / 100). */
const heartGlowAt = (pct: number): number => HEART_RESTING_GLOW * (1 + pct / 100);

/**
 * A level pair of one dark effect, from the lists of Property 39, read from the Theme and the
 * Motion_File. Each range is the effect's whole range over every Drawn_Intensity, so it holds the
 * range at any one Drawn_Intensity; mixed under-colour layers are at 0 to their top opacity:
 * - `red-edge`: `redEdge` at 0 to `RED_EDGE_PEAK_FRENZY`, over `room`, `room` with `fog` at up to
 *   `FOG_OPACITY_FRENZY`, and both of those lit by `glow` at up to `BOARD_LIGHT_OPACITY`;
 * - `screen-heart-glow`: `heartGlow` from `HEART_RESTING_GLOW` to its Frenzy peak, over the same list;
 * - `crack-glow`: `crack` at up to `CRACK_OPACITY_FRENZY`, or `danger` at up to `CRACK_GLOW_FRENZY`, over `wood`;
 * - `wood-face`: `woodFace` at up to the loop peak (95 %), over `wood`;
 * - `phone-heart-glow`: `heartGlow` from `HEART_RESTING_GLOW` to its Calm peak, over `phoneBg` and `phoneGlow`.
 */
export function levelPairArb(effect: DarkEffect): fc.Arbitrary<LevelPair> {
  const roomLayers = fc.oneof(roomUnders, litUnder("glow", BOARD_LIGHT_OPACITY, roomUnders));
  const wood = themeUnder("wood");
  switch (effect) {
    case "red-edge":
      return pairOver("redEdge", 0, RED_EDGE_PEAK_FRENZY, roomLayers);
    case "screen-heart-glow":
      return pairOver("heartGlow", HEART_RESTING_GLOW, heartGlowAt(HEART_PEAK_GLOW_FRENZY_PCT), roomLayers);
    case "crack-glow":
      return fc.oneof(pairOver("crack", 0, CRACK_OPACITY_FRENZY, wood), pairOver("danger", 0, CRACK_GLOW_FRENZY, wood));
    case "wood-face":
      return pairOver("woodFace", 0, Math.max(...WOOD_FACE_KEYS_PCT) / 100, wood);
    case "phone-heart-glow":
      return pairOver(
        "heartGlow",
        HEART_RESTING_GLOW,
        heartGlowAt(HEART_PEAK_GLOW_CALM_PCT),
        fc.oneof(themeUnder("phoneBg"), themeUnder("phoneGlow")),
      );
  }
}

/** A small display and red parts in it, for the brute-force check of `fieldCover`. */
export type BoxSet = { display: { w: number; h: number }; parts: RedPart[] };

/**
 * A small display (each side a whole multiple of 3 from 3 to 90 CSS pixels, so the Flash_Fields
 * are whole pixels) and 1 to 6 red parts in it. Each part's box has whole-pixel edges inside the
 * display, with a width and height of 0 to the display's (empty and full boxes drawn often), and an
 * area cap of the whole box area or any whole number from 0 to it. With whole-pixel edges and
 * Flash_Field sizes, every field place where a field edge meets a box edge lies on the 1-pixel grid.
 */
export const boxSetArb: fc.Arbitrary<BoxSet> = fc
  .record({ fw: fc.integer({ min: 1, max: 30 }), fh: fc.integer({ min: 1, max: 30 }) })
  .chain(({ fw, fh }) => {
    const w = 3 * fw;
    const h = 3 * fh;
    const span = (size: number): fc.Arbitrary<[number, number]> =>
      fc.oneof(
        fc.tuple(fc.integer({ min: 0, max: size }), fc.integer({ min: 0, max: size })).map(([a, b]): [number, number] => [
          Math.min(a, b),
          Math.abs(a - b),
        ]),
        fc.constantFrom<[number, number]>([0, size], [0, 0], [size, 0]),
      );
    const partArb: fc.Arbitrary<RedPart> = fc
      .record({ x: span(w), y: span(h), cap: fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: undefined }) })
      .map(({ x: [x, bw], y: [y, bh], cap }) => {
        const full = bw * bh;
        return { box: { x, y, w: bw, h: bh }, area: cap === undefined ? full : Math.floor(cap * full) };
      });
    return fc.array(partArb, { minLength: 1, maxLength: 6 }).map((parts) => ({ display: { w, h }, parts }));
  });

/** A size from `min` to `max` CSS pixels: whole or fractional, the two ends drawn often. */
function windowSideArb(min: number, max: number): fc.Arbitrary<number> {
  return fc.oneof(
    { arbitrary: fc.constantFrom(min, max), weight: 1 },
    { arbitrary: fc.integer({ min, max }), weight: 2 },
    { arbitrary: fc.double({ min, max, noNaN: true, noDefaultInfinity: true }), weight: 1 },
  );
}

/** A window of 1280 to 3840 × 720 to 2160 CSS pixels in any combination, edges and corners drawn often. */
export const windowArb: fc.Arbitrary<{ w: number; h: number }> = fc
  .tuple(windowSideArb(1280, 3840), windowSideArb(720, 2160))
  .map(([w, h]) => ({ w, h }));

/** A window size that counts as 1: NaN, ±Infinity, 0, negative or below 1. */
const badWindowSideArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -0, -1, 0.5, -Number.MAX_VALUE),
  fc.double({ min: -1e6, max: 1, maxExcluded: true, noNaN: true, noDefaultInfinity: true }),
);

/**
 * A window narrower than 1280 or shorter than 720 CSS pixels (down to 1 × 1), or with a size that
 * is not finite or below 1 (Requirement 5.11).
 */
export const smallWindowArb: fc.Arbitrary<{ w: number; h: number }> = fc
  .oneof(
    { arbitrary: fc.tuple(windowSideArb(1, 1279), windowSideArb(1, 719)), weight: 3 },
    { arbitrary: fc.tuple(windowSideArb(1, 1279), windowSideArb(1, 2160)), weight: 2 },
    { arbitrary: fc.tuple(windowSideArb(1, 3840), windowSideArb(1, 719)), weight: 2 },
    { arbitrary: fc.tuple(badWindowSideArb, fc.oneof(badWindowSideArb, windowSideArb(1, 2160))), weight: 1 },
    { arbitrary: fc.tuple(windowSideArb(1, 3840), badWindowSideArb), weight: 1 },
  )
  .map(([w, h]) => ({ w, h }));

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

/** One call of a Lock scenario: the Guide's tilt, then a step of `stepMs` made `advance` ms of Screen time later. */
export type LockStep = { tilt: [number, number]; stepMs: number; advance: number };

/** A Round for the Lock tests, the Screen time the steps count from, and the steps to make on it. */
export type LockScenario = { state: RoundState; now: number; steps: readonly LockStep[] };

/** The most steps of a Lock scenario. */
export const LOCK_SCENARIO_STEPS = 40;

/** The Candle_Time of a Lock scenario: so large that no scenario can end the Round with Lost. */
export const LOCK_SCENARIO_CANDLE_MS = 1e12;

/** The Guide's tilt: mostly none or inside the dead zone (the Pointer stays put), sometimes any valid value. */
const lockTiltArb: fc.Arbitrary<[number, number]> = fc.oneof(
  { arbitrary: fc.constant<[number, number]>([0, 0]), weight: 5 },
  { arbitrary: fc.tuple(fc.integer({ min: -2, max: 2 }), fc.integer({ min: -2, max: 2 })), weight: 2 },
  { arbitrary: tiltValueArb, weight: 2 },
);

/** A step length of whole ms (so sums stay exact): short, around the Lock_Hold, any, or one that counts as 0 ms. */
const lockStepMsArb: fc.Arbitrary<number> = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: 600 }), weight: 5 },
  { arbitrary: fc.constantFrom(1, 19, 20, 1000, 1999, 2000, 2001, 2500), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 3000 }), weight: 2 },
  { arbitrary: fc.constantFrom(Number.NaN, -1, -1000, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY), weight: 1 },
);

/** The Screen time between two steps, whole ms. */
const lockAdvanceArb: fc.Arbitrary<number> = fc.oneof(
  { arbitrary: fc.integer({ min: 0, max: 600 }), weight: 4 },
  { arbitrary: fc.integer({ min: 0, max: 3000 }), weight: 1 },
  { arbitrary: fc.constantFrom(0, 1, 2000), weight: 1 },
);

const lockStepArb: fc.Arbitrary<LockStep> = fc
  .record({ tilt: lockTiltArb, stepMs: lockStepMsArb, advance: lockAdvanceArb, coupled: fc.boolean() })
  .map(({ tilt, stepMs, advance, coupled }) => ({
    tilt,
    stepMs,
    // Often the Screen time moves by the step length, as the Round_Host does.
    advance: coupled ? (Number.isFinite(stepMs) && stepMs > 0 ? stepMs : 0) : advance,
  }));

/** Where the Pointer starts: on the Next_Letter, on any letter, on YES or NO, or anywhere on the Board. */
const lockTargetArb: fc.Arbitrary<"next" | "anywhere" | string> = fc.oneof(
  { arbitrary: fc.constant("next"), weight: 4 },
  { arbitrary: letterArb, weight: 3 },
  { arbitrary: fc.constantFrom("YES", "NO"), weight: 1 },
  { arbitrary: fc.constant("anywhere"), weight: 1 },
);

/** A fraction of a field's width or height, the edges drawn often. */
const fractionArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(0, 0.5, 1),
  fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
);

/**
 * A Playing Round for the Lock property: a Ghost_Name with 0 or more Spelled_Letters, crafted
 * Dark_Letters (any set of letters, the Next_Letter among them often) and a crafted `litUntil`
 * near the Screen times of the steps, the Pointer starting in a field (the Next_Letter's most
 * often) or anywhere, and a crafted Drift. The Candle is huge and every Beat is already cued and
 * judged, so only Locks change the Candle_Time and the Round can only end with Won. The steps are
 * up to 40 calls, each a Guide tilt and then a step, in time order.
 */
export const lockScenarioArb: fc.Arbitrary<LockScenario> = fc
  .record({
    seed: seedArb,
    startedAt: fc.integer({ min: 0, max: 1_000_000 }),
    spelledName: spelledArb,
    dark: fc.uniqueArray(letterArb, { maxLength: 26 }),
    darkNext: fc.boolean(),
    litOffset: fc.oneof(fc.integer({ min: -1000, max: 9000 }), fc.constantFrom(-1, 0, 1, 2000, 2500, 4000)),
    target: lockTargetArb,
    fx: fractionArb,
    fy: fractionArb,
    anywhere: pointerArb,
    angle: driftAngleArb,
    nextAtOffset: fc.oneof(fc.integer({ min: -5000, max: 20_000 }), fc.constant(10_000_000)),
    steps: fc.array(lockStepArb, { maxLength: LOCK_SCENARIO_STEPS }),
  })
  .map(
    ({ seed, startedAt, spelledName, dark, darkNext, litOffset, target, fx, fy, anywhere, angle, nextAtOffset, steps }) => {
      const started = startRound({ humans: [{ id: 1, slot: 1 }], phantoms: [101, 102], mode: "fill", seed, now: startedAt });
      if (!started.ok) throw new Error(started.why);
      const { name, spelled } = spelledName;
      const next = name.charAt(spelled.length);
      const darkLetters = darkNext && !dark.includes(next) ? [...dark, next] : dark;
      const fieldId = target === "next" ? next : target;
      const field = FIELDS.find((f) => f.id === fieldId);
      const pointer =
        field === undefined
          ? anywhere
          : {
              x: field.rect.x0 + fx * (field.rect.x1 - field.rect.x0),
              y: field.rect.y0 + fy * (field.rect.y1 - field.rect.y0),
            };
      const state: RoundState = {
        ...started.state,
        name,
        spelled,
        dark: darkLetters.slice().sort(),
        litUntil: startedAt + litOffset,
        pointer,
        drift: { angle, nextAt: startedAt + nextAtOffset },
        candle: LOCK_SCENARIO_CANDLE_MS,
        beats: { ...started.state.beats, cued: 1_000_000, judged: 1_000_000 },
      };
      return { state, now: startedAt, steps };
    },
  );

/** The latest time of a Red_Edge_Pulse scenario's Beats and wrong Locks, in ms of Screen time. */
export const PULSE_SCENARIO_MS = 12_000;

/**
 * Beat start times on the Screen clock, whole ms, exactly `BEAT_INTERVAL_MS` apart: 0 to 12 Beats,
 * the first one at 0 to 3000 ms (0 and the interval edges drawn often).
 */
export const beatTimesArb: fc.Arbitrary<readonly number[]> = fc
  .record({
    first: fc.oneof(fc.constantFrom(0, 1, BEAT_INTERVAL_MS - 1, BEAT_INTERVAL_MS), fc.integer({ min: 0, max: 3000 })),
    count: fc.integer({ min: 0, max: 12 }),
  })
  .map(({ first, count }) => Array.from({ length: count }, (_, k) => first + k * BEAT_INTERVAL_MS));

/**
 * Wrong Lock times on the Screen clock, whole ms, at least `LOCK_HOLD_MS` apart: 0 to 6 locks, the
 * first at 0 to 10 000 ms, each gap `LOCK_HOLD_MS` (drawn often) to 5000 ms.
 */
export const wrongLockTimesArb: fc.Arbitrary<readonly number[]> = fc
  .record({
    first: fc.integer({ min: 0, max: 10_000 }),
    gaps: fc.array(
      fc.oneof(fc.constant(LOCK_HOLD_MS), fc.integer({ min: LOCK_HOLD_MS, max: LOCK_HOLD_MS + 3000 })),
      { maxLength: 5 },
    ),
    some: fc.boolean(),
  })
  .map(({ first, gaps, some }) => {
    if (!some) return [];
    const times = [first];
    for (const g of gaps) times.push((times[times.length - 1] as number) + g);
    return times;
  });

/**
 * A Drawn_Intensity path from 0 to 1 over Screen time: held steady (0, 1 and any value between), or
 * changing along straight legs between up to 6 points inside `PULSE_SCENARIO_MS` (and held at the
 * first and last value outside them). Every value is from 0 to 1.
 */
export const drawnIPathArb: fc.Arbitrary<(t: number) => number> = fc.oneof(
  {
    arbitrary: fc
      .oneof(fc.constantFrom(0, 0.5, 1), fc.double({ min: 0, max: 1, noNaN: true }))
      .map((v): ((t: number) => number) => () => v),
    weight: 2,
  },
  {
    arbitrary: fc
      .array(
        fc.record({
          t: fc.integer({ min: 0, max: PULSE_SCENARIO_MS + 1000 }),
          i: fc.oneof(fc.constantFrom(0, 1), fc.double({ min: 0, max: 1, noNaN: true })),
        }),
        { minLength: 2, maxLength: 6 },
      )
      .map((points): ((t: number) => number) => {
        const knots = [...points].sort((a, b) => a.t - b.t);
        return (t) => {
          const first = knots[0] as { t: number; i: number };
          const last = knots[knots.length - 1] as { t: number; i: number };
          if (t <= first.t) return first.i;
          if (t >= last.t) return last.i;
          for (let k = 1; k < knots.length; k++) {
            const a = knots[k - 1] as { t: number; i: number };
            const b = knots[k] as { t: number; i: number };
            if (t < b.t) return b.t === a.t ? b.i : a.i + ((b.i - a.i) * (t - a.t)) / (b.t - a.t);
          }
          return last.i;
        };
      }),
    weight: 3,
  },
);

/** A Player list for the Seat_Rows, with the Phantom ids of its `PhantomView`. */
export type PlayerListCase = { players: PlayerEntry[]; live: Set<PlayerId>; gone: Set<PlayerId> };

/**
 * A Player list of 0 to 8 Players with distinct Slots from 1 to 8, distinct ids from 1 to 999, any
 * names and any status, in any order; and any `live` and `gone` sets of ids, drawn from the listed
 * ids and a few unlisted ones (the two sets may overlap).
 */
export const playerListArb: fc.Arbitrary<PlayerListCase> = fc
  .tuple(
    fc.uniqueArray(fc.integer({ min: 1, max: 8 }), { maxLength: 8 }),
    fc.uniqueArray(fc.integer({ min: 1, max: 999 }), { minLength: 8, maxLength: 8 }),
    fc.array(fc.string({ minLength: 1, maxLength: 12 }), { minLength: 8, maxLength: 8 }),
    fc.array(fc.constantFrom<PlayerEntry["st"]>("connected", "dropped", "unknown"), { minLength: 8, maxLength: 8 }),
  )
  .chain(([slots, ids, names, sts]) => {
    const players = slots.map((slot, i): PlayerEntry => ({
      id: ids[i] as number,
      name: names[i] as string,
      slot,
      st: sts[i] as PlayerEntry["st"],
    }));
    const pool = fc.constantFrom(...players.map((p) => p.id), 1000, 1001, 1002);
    return fc.record({
      players: fc.constant(players),
      live: fc.uniqueArray(pool, { maxLength: 8 }).map((a) => new Set(a)),
      gone: fc.uniqueArray(pool, { maxLength: 8 }).map((a) => new Set(a)),
    });
  });

/** One Screen run: the frame inputs of 1 to 3 Rounds, in order of Screen time. */
export type ScreenRun = { frames: readonly FrameInput[] };

type RunOp = { gap: number; aim: number; tap: "none" | "on-beat" | "off-beat"; shake: boolean };

const runOpArb: fc.Arbitrary<RunOp> = fc.record({
  gap: fc.oneof(fc.integer({ min: 0, max: 1500 }), fc.integer({ min: 1, max: 59 })),
  // -2: no tilt, -1: toward the next letter to spell, 0 and up: toward that Letter_Field
  aim: fc.integer({ min: -2, max: FIELDS.length - 1 }),
  tap: fc.constantFrom<RunOp["tap"]>("none", "on-beat", "off-beat"),
  shake: fc.boolean(),
});

const runRoundArb = fc.record({
  seed: seedArb,
  ops: fc.array(runOpArb, { maxLength: 80 }),
  tail: fc.array(fc.integer({ min: 0, max: 1500 }), { minLength: 1, maxLength: 6 }),
});

const emptyRunReport = (r: Report): boolean =>
  r.wrongLock === null && r.offBeat === 0 && r.missed === 0 && r.offFlash === 0 && r.beat === null && !r.signal && !r.cluesChanged && r.ended === null;

/**
 * A Screen run driven by the real Rules: 1 to 3 Rounds of 4 humans in "share" mode, each started with
 * `startRound`, played with tilt, tap and shake inputs between frames and stepped on the Round_Host's
 * 20 ms ticks, then run on until Lost (or Won) and through the scare, then "Play again" (a Lobby
 * frame). Frame gaps are 0 to 1500 ms (and some short ones), at any time against the ticks. The
 * window is 1280 × 720 or 1920 × 1080. Reports reach the frame that follows them, as on the Screen.
 */
export const screenRunArb: fc.Arbitrary<ScreenRun> = fc
  .record({
    win: fc.constantFrom({ w: 1280, h: 720 }, { w: 1920, h: 1080 }),
    start: fc.integer({ min: 0, max: 5000 }),
    rounds: fc.array(runRoundArb, { minLength: 1, maxLength: 3 }),
  })
  .map(({ win, start, rounds }) => {
    const frames: FrameInput[] = [];
    const humans: Seat[] = [1, 2, 3, 4].map((id) => ({ id, slot: id }));
    let pending: Report[] = [];
    let now = start;
    const push = (state: RoundState | null, phase: Phase): void => {
      frames.push({
        now,
        win,
        view: { phase, waiting: false, joinFailed: false, state },
        reports: pending,
        shell: { status: "", retry: false, room: null, serverFull: false },
        phantoms: { live: new Set<PlayerId>(), gone: new Set<PlayerId>() },
        players: [],
        humans: 4,
      });
      pending = [];
    };
    push(null, "lobby");
    for (const round of rounds) {
      now += 500;
      const started = startRound({ humans, phantoms: [], mode: "share", seed: round.seed, now });
      if (!started.ok) throw new Error("the 4-human deal must start");
      let s = started.state;
      let tick = now;
      const advance = (to: number): void => {
        while (tick + HOST_TICK_MS <= to) {
          tick += HOST_TICK_MS;
          const r = step(s, tick, HOST_TICK_MS);
          s = r.state;
          if (!emptyRunReport(r.report)) pending.push(r.report);
        }
      };
      const frame = (gap: number, op: RunOp | null): void => {
        now += gap;
        if (op !== null && op.tap === "on-beat") {
          const rel = now - s.startedAt;
          now = s.startedAt + Math.ceil(rel / BEAT_INTERVAL_MS) * BEAT_INTERVAL_MS + 20;
        }
        advance(now);
        if (op !== null) {
          const guide = s.holders.guide;
          if (guide !== null) {
            let tilt: [number, number] = [0, 0];
            const field = op.aim === -1 ? FIELDS.find((f) => f.id === nextLetter(s)) : op.aim >= 0 ? FIELDS[op.aim] : undefined;
            if (field !== undefined) {
              const dx = (field.rect.x0 + field.rect.x1) / 2 - s.pointer.x;
              const dy = (field.rect.y0 + field.rect.y1) / 2 - s.pointer.y;
              const d = Math.hypot(dx, dy);
              if (d > 0) tilt = [(dx / d) * TILT_FULL_SPEED, (dy / d) * TILT_FULL_SPEED];
            }
            s = applyTilt(s, guide, tilt);
          }
          if (op.tap !== "none" && s.holders.keeper !== null) {
            const r = applyEvent(s, s.holders.keeper, { k: "tap" }, now);
            s = r.state;
            if (!emptyRunReport(r.report)) pending.push(r.report);
          }
          if (op.shake && s.holders.medium !== null) {
            const r = applyEvent(s, s.holders.medium, { k: "shake" }, now);
            s = r.state;
            if (!emptyRunReport(r.report)) pending.push(r.report);
          }
        }
        push(s, s.phase);
      };
      for (const op of round.ops) {
        if (s.phase !== "playing") break;
        frame(op.gap, op);
      }
      for (let i = 0; s.phase === "playing" && i < 600; i++) frame(1000 + Math.floor((round.tail[i % round.tail.length] as number) / 3), null);
      for (let i = 0; i < 6; i++) frame(round.tail[i % round.tail.length] as number, null);
      now += 300;
      push(null, "lobby"); // "Play again"
    }
    return { frames };
  });
// ---- Game_Phone runs (Property 8) ----
/** One message to a phone: when it arrives, whether it is private, and the wire body. */
export type PhoneMsgAt = { at: number; priv: boolean; p: Json };
/** A realizable Game_Phone run: one dealt Role combination, a page and the messages the Round_Host can send. */
export type PhoneRun = { roles: Role[]; page: { w: number; h: number }; msgs: readonly PhoneMsgAt[] };
const PHONE_ROLE_SETS: readonly Role[][] = [
  ["guide"],
  ["seer"],
  ["medium"],
  ["keeper"],
  ["guide", "seer"],
  ["medium", "keeper"],
];
/** Clue_Sets the Seer can be shown, some with Fake_Clues. */
const PHONE_CLUE_SETS: readonly { n: number; m: number; c: { t: string; f?: 1 }[] }[] = [
  { n: 1, m: 5, c: [{ t: "cold hands" }, { t: "a ring", f: 1 }] },
  { n: 2, m: 5, c: [{ t: "old house" }, { t: "a bell" }] },
  { n: 3, m: 5, c: [{ t: "the attic", f: 1 }, { t: "a lamp", f: 1 }, { t: "mist" }] },
  { n: 4, m: 5, c: [{ t: "a stair" }] },
];
const PHONE_END_MS = 15_000;
const timeArb = fc.integer({ min: 0, max: PHONE_END_MS });
/** Starts of a list of gaps, each at least `min` after the one before. */
const spacedTimesArb = (min: number): fc.Arbitrary<number[]> =>
  fc.array(fc.integer({ min, max: min + 4000 }), { maxLength: 6 }).map((gaps) => {
    const out: number[] = [];
    let t = 0;
    for (const g of gaps) {
      t += g;
      if (t <= PHONE_END_MS) out.push(t);
    }
    return out;
  });
export const phoneRunArb: fc.Arbitrary<PhoneRun> = fc
  .record({
    roles: fc.constantFrom(...PHONE_ROLE_SETS),
    page: fc.constantFrom({ w: 360, h: 640 }, { w: 430, h: 932 }),
    first: fc.nat(PHONE_CLUE_SETS.length - 1),
    signalTimes: spacedTimesArb(SHAKE_WINDOW_MS),
    clueAsks: fc.array(fc.tuple(timeArb, fc.nat(PHONE_CLUE_SETS.length - 1)), { maxLength: 14 }),
    beatDelays: fc.array(fc.integer({ min: 0, max: 2000 }), { maxLength: 15 }),
    wrongTimes: fc.array(timeArb, { maxLength: 8 }),
    intensities: fc.array(fc.tuple(timeArb, fc.integer({ min: 0, max: 20 })), { maxLength: 8 }),
  })
  .map(({ roles, page, first, signalTimes, clueAsks, beatDelays, wrongTimes, intensities }) => {
    const msgs: PhoneMsgAt[] = [];
    const seer = roles.includes("seer");
    const set = (i: number) => PHONE_CLUE_SETS[i]!;
    const rolesMsg: Json = seer
      ? { k: "roles", r: [...roles], c: set(first).c, n: set(first).n, m: set(first).m }
      : { k: "roles", r: [...roles], ...(roles.includes("guide") ? { i: 0 } : {}) };
    msgs.push({ at: 0, priv: true, p: rolesMsg });
    if (roles.includes("medium")) for (const at of signalTimes) msgs.push({ at, priv: true, p: { k: "signal" } });
    if (seer) {
      // Any 2000 ms holds at most two different Clue_Sets; the first one counts as shown at 0.
      let shown = first;
      const changes: number[] = [0];
      for (const [at, i] of [...clueAsks].sort((a, b) => a[0] - b[0])) {
        if (i !== shown) {
          const recent = changes.filter((c) => at - c < 2000);
          if (recent.length >= 2) continue;
          changes.push(at);
          shown = i;
        }
        msgs.push({ at, priv: true, p: { k: "clues", c: set(i).c, n: set(i).n, m: set(i).m } });
      }
    }
    if (roles.includes("keeper")) {
      beatDelays.forEach((d, b) => msgs.push({ at: (b + 1) * BEAT_INTERVAL_MS + d, priv: true, p: { k: "beat" } }));
    }
    for (const at of wrongTimes) msgs.push({ at, priv: false, p: { k: "wrong" } });
    if (roles.includes("guide")) for (const [at, i] of intensities) msgs.push({ at, priv: true, p: { k: "intensity", i } });
    // The roles message stays first; the others keep their time order (stable sort).
    msgs.sort((a, b) => a.at - b.at);
    return { roles: [...roles], page, msgs };
  });
