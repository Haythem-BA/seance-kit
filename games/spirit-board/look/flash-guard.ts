// The flash model (pure): which Counted_Effects can make a Flash_Cycle, and how many counted starts
// a 1000 ms span holds. Each Counted_Effect gets a footprint: an upper bound on the area of pixels
// whose Relative_Luminance it can change by FLASH_MIN_CHANGE (0.1) or more, from the Theme colours,
// the effect's level range in motion.ts, the colours that can lie under it, and the Scene_Layout
// boxes. The model ignores the 0.80 rule, which can only make fewer changes count, so it never
// counts too few. No canvas, clock, random source, DOM or network.
//
// The Glow and the Board_Light are not Counted_Effects, so they have no kind here: the guard never
// counts, skips, delays or holds them.
//
// The red model runs next to it on the same pure inputs: each red Red_Checked_Effect gets red
// parts (boxes with an area cap) where its pixels can make a red transition pair, and
// `countsAsRedFlash` tests them against 25 % of one Flash_Field with the grid-corner bound of
// `fieldCover`.
//
// Requirements: 4.5 (pure inputs only), 4.7 (counted from Relative_Luminance, area and the
// Flash_Field), 4.10 (no kind for the Glow and the Board_Light), 4.11 to 4.14 (the red model).
import type { Ms } from "../../../kit/sync/messages.ts";
import { FIELDS } from "../rules/board.ts";
import type { Rgba } from "../../../kit/look/colour.ts";
import { isSaturatedRed, over, parseHex, redMeasure, relLum } from "../../../kit/look/colour.ts";
import { FLASH_FIELD_SHARE, FLASH_MAX_CYCLES, FLASH_MIN_CHANGE, FLASH_SPAN_MS, RED_MIN_CHANGE } from "../constants.ts";
import {
  BOARD_LIGHT_OPACITY,
  CRACK_GLOW_FRENZY,
  CRACK_OPACITY_FRENZY,
  DUST_COUNT,
  FOG_OPACITY_FRENZY,
  HEART_PEAK_GLOW_CALM_PCT,
  HEART_PEAK_GLOW_FRENZY_PCT,
  HEART_PEAK_SCALE_CALM,
  HEART_PEAK_SCALE_FRENZY,
  HEART_RESTING_GLOW,
  RED_EDGE_PEAK_FRENZY,
  WOOD_FACE_KEYS_PCT,
} from "./motion.ts";
import type { Box, SceneLayout } from "../screen/scene-layout.ts";
import {
  CANDLE_DISH_H,
  CANDLE_H,
  COST_TEXT_H,
  COST_W,
  DUST_MOTE_R,
  FLAME_BOX_H,
  FLAME_BOX_W,
  HEART_REST_H,
  HEART_REST_W,
  WAX_STUB_H,
  WICK_H,
} from "../screen/scene-layout.ts";
import type { Theme } from "../theme.ts";
import { THEME } from "../theme.ts";

/** The Counted_Effects of the Game_Screen. */
export const SCREEN_FLASH_KINDS = [
  "scare",
  "blackout",
  "wrong-flash",
  "candle-flicker",
  "heart-glow",
  "red-edge",
  "crack-glow",
  "wood-face",
] as const;
export type ScreenFlashKind = (typeof SCREEN_FLASH_KINDS)[number];

/** The Counted_Effects of a Game_Phone. The Spirit_Glass light joins the Flash, so it has no kind. */
export const PHONE_FLASH_KINDS = ["flash", "clue-blink", "fake-flick", "heart-glow"] as const;
export type PhoneFlashKind = (typeof PHONE_FLASH_KINDS)[number];

/** The Theme colours, by name. A test may pass a copy with other values. */
export type ThemeColours = { readonly [K in keyof Theme["colours"]]: string };
type ColourName = keyof ThemeColours;

/** The dark effects: the Counted_Effects whose footprint depends on their largest change. */
export type DarkEffect = "red-edge" | "screen-heart-glow" | "crack-glow" | "wood-face" | "phone-heart-glow";

/** Opacity steps (shares of a layer's top opacity) at which an under-colour layer is sampled. */
const UNDER_STEPS = [0, 0.25, 0.5, 0.75, 1];
/** Ternary search rounds for the lowest Relative_Luminance in a level range. */
const SEARCH_ROUNDS = 60;

/** Every colour `top` at the sampled opacities from 0 to `max` over each of `unders`. */
function mixSteps(colours: ThemeColours, top: ColourName, max: number, unders: readonly Rgba[]): Rgba[] {
  const c = parseHex(colours[top]);
  return unders.flatMap((u) => UNDER_STEPS.map((s) => over(c, s * max, u)));
}

/**
 * The largest Relative_Luminance change between two levels from `lo` to `hi` of `top` over `under`.
 * With an opaque under-colour, each sRGB channel is affine in the level and each Linear_RGB channel
 * is a convex function of it, so the Relative_Luminance is convex in the level: its highest value
 * lies at an end of the range, and a ternary search finds its lowest.
 */
function levelSwing(top: Rgba, lo: number, hi: number, under: Rgba): number {
  const f = (a: number): number => relLum(over(top, a, under));
  let a = Math.min(lo, hi);
  let b = Math.max(lo, hi);
  const highest = Math.max(f(a), f(b));
  for (let i = 0; i < SEARCH_ROUNDS; i++) {
    const m1 = a + (b - a) / 3;
    const m2 = b - (b - a) / 3;
    if (f(m1) <= f(m2)) b = m2;
    else a = m1;
  }
  const lowest = Math.min(f(lo), f(hi), f((a + b) / 2));
  return highest - lowest;
}

/** One level range of one colour over a list of under-colours. */
type LevelRun = { top: ColourName; lo: number; hi: number; unders: readonly Rgba[] };

/** The peak Heart glow opacity: resting × (1 + peak glow %). */
const heartGlowPeak = (pct: number): number => HEART_RESTING_GLOW * (1 + pct / 100);

/** The level ranges and under-colours of a dark effect, as in Property 39. */
function levelRuns(effect: DarkEffect, colours: ThemeColours): LevelRun[] {
  const room = [parseHex(colours.room)];
  // The room, with the Fog at up to its Frenzy opacity, both lit by the Board_Light.
  const roomLayers = mixSteps(colours, "glow", BOARD_LIGHT_OPACITY, mixSteps(colours, "fog", FOG_OPACITY_FRENZY, room));
  // The wood panel. The Board_Light is drawn with the room, under the panel, so the Cracks and the
  // Wood_Face lie over plain wood (design "Draw order").
  const wood = [parseHex(colours.wood)];
  switch (effect) {
    case "red-edge":
      return [{ top: "redEdge", lo: 0, hi: RED_EDGE_PEAK_FRENZY, unders: roomLayers }];
    case "screen-heart-glow": {
      const peak = heartGlowPeak(Math.max(HEART_PEAK_GLOW_CALM_PCT, HEART_PEAK_GLOW_FRENZY_PCT));
      return [{ top: "heartGlow", lo: HEART_RESTING_GLOW, hi: peak, unders: roomLayers }];
    }
    case "crack-glow":
      return [
        { top: "crack", lo: 0, hi: CRACK_OPACITY_FRENZY, unders: wood },
        { top: "crackGlow", lo: 0, hi: CRACK_GLOW_FRENZY, unders: mixSteps(colours, "crack", CRACK_OPACITY_FRENZY, wood) },
      ];
    case "wood-face":
      return [{ top: "woodFace", lo: 0, hi: Math.max(...WOOD_FACE_KEYS_PCT) / 100, unders: wood }];
    case "phone-heart-glow": {
      const unders = [parseHex(colours.phoneBg), parseHex(colours.phoneGlow)];
      return [{ top: "heartGlow", lo: HEART_RESTING_GLOW, hi: heartGlowPeak(HEART_PEAK_GLOW_CALM_PCT), unders }];
    }
  }
}

const changeCache = new WeakMap<ThemeColours, Map<DarkEffect, number>>();

/**
 * The largest Relative_Luminance change that a dark effect makes between any two of its levels,
 * over any of its under-colours, with the given Theme colours.
 */
export function darkChange(effect: DarkEffect, colours: ThemeColours = THEME.colours): number {
  let known = changeCache.get(colours);
  if (known === undefined) {
    known = new Map();
    changeCache.set(colours, known);
  }
  const hit = known.get(effect);
  if (hit !== undefined) return hit;
  let largest = 0;
  for (const run of levelRuns(effect, colours)) {
    const top = parseHex(colours[run.top]);
    for (const u of run.unders) largest = Math.max(largest, levelSwing(top, run.lo, run.hi, u));
  }
  known.set(effect, largest);
  return largest;
}

/** The area of a Letter_Field (all are the same size), in Board units². */
const LETTER_FIELD_AREA = Math.max(
  ...FIELDS.filter((f) => f.row !== null).map((f) => (f.rect.x1 - f.rect.x0) * (f.rect.y1 - f.rect.y0)),
);
/** The Dust_Mote area, counted in full: the only bright pixels that can lie under a dark effect. */
const DUST_AREA = DUST_COUNT * Math.PI * DUST_MOTE_R ** 2;

const boxArea = (b: { w: number; h: number }): number => Math.max(0, b.w) * Math.max(0, b.h);

/** The whole box of a dark Screen effect, CSS px². */
function darkBox(k: "heart-glow" | "red-edge" | "crack-glow" | "wood-face", layout: SceneLayout): number {
  switch (k) {
    case "heart-glow":
      return boxArea(layout.heart);
    case "red-edge": {
      const { w, h } = layout.win;
      const e = Math.max(0, layout.redEdgeW);
      return boxArea(layout.win) - Math.max(0, w - 2 * e) * Math.max(0, h - 2 * e);
    }
    case "crack-glow":
    case "wood-face":
      return boxArea(layout.board);
  }
}

/**
 * The footprint of a Screen Counted_Effect in CSS px². `Infinity` means the whole display. A dark
 * effect gets the Dust_Mote area while its largest change stays under FLASH_MIN_CHANGE, and its
 * whole box once it reaches it, so a tuned colour starts to count instead of passing unseen.
 */
export function screenFootprint(k: ScreenFlashKind, layout: SceneLayout, colours: ThemeColours = THEME.colours): number {
  const unit2 = layout.scale ** 2;
  switch (k) {
    case "scare":
    case "blackout":
      return Infinity;
    case "wrong-flash":
      return LETTER_FIELD_AREA * unit2;
    case "candle-flicker":
      return FLAME_BOX_W * FLAME_BOX_H * unit2;
    case "heart-glow":
    case "red-edge":
    case "crack-glow":
    case "wood-face": {
      const effect: DarkEffect = k === "heart-glow" ? "screen-heart-glow" : k;
      return darkChange(effect, colours) >= FLASH_MIN_CHANGE ? darkBox(k, layout) : DUST_AREA * unit2;
    }
  }
}

/**
 * The footprint of a phone Counted_Effect in CSS px² of a page of `page.w` × `page.h`. `Infinity`
 * means the whole page. The Clue list and a Clue_Card lie inside the page, so the page area bounds
 * them. The Heart_Button glow gets 0 while its largest change stays under FLASH_MIN_CHANGE, and the
 * page area once it reaches it.
 */
export function phoneFootprint(k: PhoneFlashKind, page: { w: number; h: number }, colours: ThemeColours = THEME.colours): number {
  switch (k) {
    case "flash":
      return Infinity;
    case "clue-blink":
    case "fake-flick":
      return boxArea(page);
    case "heart-glow":
      return darkChange("phone-heart-glow", colours) >= FLASH_MIN_CHANGE ? boxArea(page) : 0;
  }
}

/**
 * True when changed pixels of `area` CSS px² can cover FLASH_FIELD_SHARE of a Flash_Field (one third
 * of the display's width by one third of its height): area ≥ FLASH_FIELD_SHARE × (w / 3) × (h / 3).
 */
export function countsAsFlash(area: number, display: { w: number; h: number }): boolean {
  return area >= FLASH_FIELD_SHARE * (display.w / 3) * (display.h / 3);
}

/**
 * How many of `starts` share a whole-millisecond span [s, s + FLASH_SPAN_MS) with a new start at
 * `t`: the starts `c` with t < floor(c) + FLASH_SPAN_MS.
 */
export function startsInSpan(starts: readonly Ms[], t: Ms): number {
  let n = 0;
  for (const c of starts) if (t < Math.floor(c) + FLASH_SPAN_MS) n++;
  return n;
}

// ---------------------------------------------------------------------------------------------
// The red model (Red flash rule)
// ---------------------------------------------------------------------------------------------

/** A red part: a box in CSS px, and an upper bound on the area inside it that can make red transition pairs. */
export type RedPart = { box: Box; area: number };

/** The Screen effects the red model knows. The Glow, the Board_Light, the flame and the hold mark are not red effects. */
export const SCREEN_RED_KINDS = [
  "scare",
  "blackout",
  "red-edge",
  "heart",
  "heart-glow",
  "crack-glow",
  "wrong-flash",
  "cost-text",
  "wick-ember",
] as const;
export type ScreenRedKind = (typeof SCREEN_RED_KINDS)[number];

/** The phone effects the red model knows. */
export const PHONE_RED_KINDS = ["heart-button", "flash", "clue-blink", "fake-flick", "spirit-glass"] as const;
export type PhoneRedKind = (typeof PHONE_RED_KINDS)[number];

/** The red effects whose red footprint depends on their colours (every red kind but the scare and the Blackout). */
export type RedEffect = `screen-${Exclude<ScreenRedKind, "scare" | "blackout">}` | `phone-${PhoneRedKind}`;

/** Level steps sampled from `lo` to `hi` when searching for a red transition pair. */
const RED_LEVEL_STEPS = 200;

/** One level range of one colour over a list of under-colours, for the red model. */
type RedRun = { top: Rgba; lo: number; hi: number; unders: readonly Rgba[] };

/**
 * The largest Red_Measure change between two levels from `lo` to `hi` of `top` over `under`, where
 * at least one of the two states is a Saturated_Red; 0 when no sampled level is a Saturated_Red.
 */
function redSwing(top: Rgba, lo: number, hi: number, under: Rgba): number {
  const measures: number[] = [];
  const saturated: number[] = [];
  for (let i = 0; i <= RED_LEVEL_STEPS; i++) {
    const c = over(top, lo + ((hi - lo) * i) / RED_LEVEL_STEPS, under);
    const m = redMeasure(c);
    measures.push(m);
    if (isSaturatedRed(c)) saturated.push(m);
  }
  if (saturated.length === 0) return 0;
  const most = Math.max(...measures);
  const least = Math.min(...measures);
  let largest = 0;
  for (const m of saturated) largest = Math.max(largest, most - m, m - least);
  return largest;
}

/** `c` with each sRGB channel times `k`, clamped to 255: the CSS `brightness(k)` filter. */
function brightened(c: Rgba, k: number): Rgba {
  const ch = (v: number): number => Math.min(255, v * k);
  return { r: ch(c.r), g: ch(c.g), b: ch(c.b), a: c.a };
}

/** The CSS `brightness()` of the Clue_Blink. */
const CLUE_BLINK_BRIGHTNESS = 1.25;

/** The level ranges and under-colours of a red effect. */
function redRuns(effect: RedEffect, colours: ThemeColours): RedRun[] {
  const hex = (n: ColourName): Rgba => parseHex(colours[n]);
  const room = [hex("room"), hex("roomLost")];
  const roomFog = mixSteps(colours, "fog", FOG_OPACITY_FRENZY, room);
  // The room with the Fog, lit by the Board_Light (it never reaches the Heart).
  const roomLit = mixSteps(colours, "glow", BOARD_LIGHT_OPACITY, roomFog);
  const wood = [hex("wood")];
  const crackWood = mixSteps(colours, "crack", CRACK_OPACITY_FRENZY, wood);
  const woodLit = mixSteps(colours, "glow", BOARD_LIGHT_OPACITY, wood);
  const screenGlowPeak = heartGlowPeak(Math.max(HEART_PEAK_GLOW_CALM_PCT, HEART_PEAK_GLOW_FRENZY_PCT));
  const phone = [hex("phoneBg"), hex("phoneGlow")];
  const phoneGlowPeak = heartGlowPeak(HEART_PEAK_GLOW_CALM_PCT);
  switch (effect) {
    case "screen-red-edge":
      return [{ top: hex("redEdge"), lo: 0, hi: RED_EDGE_PEAK_FRENZY, unders: roomLit }];
    case "screen-heart":
      // The Heart is drawn above its glow: a pulse turns room or glow pixels into Heart red.
      return [{ top: hex("heart"), lo: 0, hi: 1, unders: [...roomFog, ...mixSteps(colours, "heartGlow", screenGlowPeak, roomFog)] }];
    case "screen-heart-glow":
      return [{ top: hex("heartGlow"), lo: 0, hi: screenGlowPeak, unders: roomFog }];
    case "screen-crack-glow":
      return [{ top: hex("crackGlow"), lo: 0, hi: CRACK_GLOW_FRENZY, unders: [...wood, ...crackWood, ...woodLit] }];
    case "screen-wrong-flash":
      return [{ top: hex("danger"), lo: 0, hi: 1, unders: [...wood, ...crackWood] }];
    case "screen-cost-text":
      return [{ top: hex("danger"), lo: 0, hi: 1, unders: roomLit }];
    case "screen-wick-ember":
      return [{ top: hex("wickEmber"), lo: 0, hi: 1, unders: roomLit }];
    case "phone-heart-button":
      return [
        { top: hex("heart"), lo: 0, hi: 1, unders: [...phone, ...mixSteps(colours, "heartGlow", phoneGlowPeak, phone)] },
        { top: hex("heartGlow"), lo: 0, hi: phoneGlowPeak, unders: phone },
      ];
    case "phone-flash":
      // The pale Flash covers the Heart_Button and its glow, then uncovers them.
      return [
        {
          top: hex("glassLit"),
          lo: 0,
          hi: 1,
          unders: [hex("heart"), ...mixSteps(colours, "heartGlow", phoneGlowPeak, phone)],
        },
      ];
    case "phone-clue-blink":
      return [hex("paper"), hex("paperInk"), hex("fakeTell")].map((c) => ({
        top: brightened(c, CLUE_BLINK_BRIGHTNESS),
        lo: 0,
        hi: 1,
        unders: [c],
      }));
    case "phone-fake-flick":
      return [{ top: hex("fakeTell"), lo: 0, hi: 1, unders: [hex("paper"), hex("paperInk")] }];
    case "phone-spirit-glass":
      return [{ top: hex("glassLit"), lo: 0, hi: 1, unders: [hex("glassDark")] }];
  }
}

const redCache = new WeakMap<ThemeColours, Map<RedEffect, number>>();

/**
 * The largest Red_Measure change that a red effect makes between two of its levels, over any of
 * its under-colours, with at least one of the two states a Saturated_Red; 0 when no level is a
 * Saturated_Red. Its red footprint is 0 unless this is above RED_MIN_CHANGE (20).
 */
export function redChange(effect: RedEffect, colours: ThemeColours = THEME.colours): number {
  let known = redCache.get(colours);
  if (known === undefined) {
    known = new Map();
    redCache.set(colours, known);
  }
  const hit = known.get(effect);
  if (hit !== undefined) return hit;
  let largest = 0;
  for (const run of redRuns(effect, colours)) {
    for (const u of run.unders) largest = Math.max(largest, redSwing(run.top, run.lo, run.hi, u));
  }
  known.set(effect, largest);
  return largest;
}

const isRed = (effect: RedEffect, colours: ThemeColours): boolean => redChange(effect, colours) > RED_MIN_CHANGE;

const part = (box: Box): RedPart => ({ box, area: boxArea(box) });

/** The Letter_Fields' size, Board units. */
const LETTER_FIELDS = FIELDS.filter((f) => f.row !== null);
const LETTER_FIELD_W = Math.max(...LETTER_FIELDS.map((f) => f.rect.x1 - f.rect.x0));
const LETTER_FIELD_H = Math.max(...LETTER_FIELDS.map((f) => f.rect.y1 - f.rect.y0));
/** The box of the two letter rows, Board units from the Board's top-left. */
const LETTER_ROWS = {
  x0: Math.min(...LETTER_FIELDS.map((f) => f.rect.x0)),
  y0: Math.min(...LETTER_FIELDS.map((f) => f.rect.y0)),
  x1: Math.max(...LETTER_FIELDS.map((f) => f.rect.x1)),
  y1: Math.max(...LETTER_FIELDS.map((f) => f.rect.y1)),
};
/** How far the Board_Shake can move a Letter_Field's edges, Board units (design: about 10). */
const SHAKE_REACH = 10;
/** The ring of pixels one Heart_Pulse covers at its largest scale, Board units². */
const HEART_RING_AREA = (Math.max(HEART_PEAK_SCALE_CALM, HEART_PEAK_SCALE_FRENZY) ** 2 - 1) * HEART_REST_W * HEART_REST_H;
/** The Wick_Ember's square, Board units. */
const WICK_EMBER_SIZE = 30;

/** The four Red_Edge bands along the window edges, with no overlap. */
function edgeBands(layout: SceneLayout): RedPart[] {
  const { w, h } = layout.win;
  const e = Math.min(Math.max(0, layout.redEdgeW), w / 2, h / 2);
  return [
    { x: 0, y: 0, w, h: e },
    { x: 0, y: h - e, w, h: e },
    { x: 0, y: e, w: e, h: h - 2 * e },
    { x: w - e, y: e, w: e, h: h - 2 * e },
  ].map(part);
}

/**
 * The red parts of a Screen effect, CSS px. `"whole"` means the whole display (the jump scare and
 * a Blackout dip). An effect whose colours give no red transition pair (no level pair over its
 * under-colours with a Saturated_Red at one end and a Red_Measure change above RED_MIN_CHANGE)
 * gets no parts: a red footprint of 0.
 */
export function screenRedParts(
  k: ScreenRedKind,
  layout: SceneLayout,
  colours: ThemeColours = THEME.colours,
): readonly RedPart[] | "whole" {
  if (k === "scare" || k === "blackout") return "whole";
  if (!isRed(`screen-${k}`, colours)) return [];
  const s = layout.scale;
  const unit2 = s * s;
  switch (k) {
    case "red-edge":
      return edgeBands(layout);
    case "heart":
      return [{ box: layout.heart, area: Math.min(boxArea(layout.heart), HEART_RING_AREA * unit2) }];
    case "heart-glow":
      return [part(layout.heart)];
    case "crack-glow":
      return [part(layout.board)];
    case "wrong-flash": {
      // Any Letter_Field may flash, so the box holds both letter rows, grown by the shake reach.
      const box = {
        x: layout.board.x + (LETTER_ROWS.x0 - SHAKE_REACH) * s,
        y: layout.board.y + (LETTER_ROWS.y0 - SHAKE_REACH) * s,
        w: (LETTER_ROWS.x1 - LETTER_ROWS.x0 + 2 * SHAKE_REACH) * s,
        h: (LETTER_ROWS.y1 - LETTER_ROWS.y0 + 2 * SHAKE_REACH) * s,
      };
      const area = (LETTER_FIELD_W + 2 * SHAKE_REACH) * (LETTER_FIELD_H + 2 * SHAKE_REACH) * unit2;
      return [{ box, area: Math.min(boxArea(box), area) }];
    }
    case "cost-text": {
      // The text may stand anywhere in its column, so the box is the whole column.
      const area = COST_W * COST_TEXT_H * unit2;
      return [{ box: layout.costText, area: Math.min(boxArea(layout.costText), area) }];
    }
    case "wick-ember": {
      // The Wick_Ember shows on the wick of the Stub, centred on it.
      const { candle } = layout;
      const wickMid = CANDLE_H - CANDLE_DISH_H - WAX_STUB_H - WICK_H / 2;
      return [
        part({
          x: candle.x + candle.w / 2 - (WICK_EMBER_SIZE / 2) * s,
          y: candle.y + (wickMid - WICK_EMBER_SIZE / 2) * s,
          w: WICK_EMBER_SIZE * s,
          h: WICK_EMBER_SIZE * s,
        }),
      ];
    }
  }
}

/**
 * The red parts of a phone effect on a page of `page.w` × `page.h` CSS px. `heartButton` is the
 * Heart_Button's box, or null on a phone without one (no Keeper Role). The Flash is red only on a
 * phone with a Heart_Button, which it covers and uncovers. An effect whose colours give no red
 * transition pair gets no parts; a tuned colour that gives one makes the Clue_Blink, the Fake_Tell
 * flick and the Spirit_Glass light count over the whole page box.
 */
export function phoneRedParts(
  k: PhoneRedKind,
  page: { w: number; h: number },
  heartButton: Box | null,
  colours: ThemeColours = THEME.colours,
): readonly RedPart[] | "whole" {
  if (!isRed(`phone-${k}`, colours)) return [];
  switch (k) {
    case "heart-button":
      return heartButton === null ? [] : [part(heartButton)];
    case "flash":
      return heartButton === null ? [] : "whole";
    case "clue-blink":
    case "fake-flick":
    case "spirit-glass":
      return [part({ x: 0, y: 0, w: page.w, h: page.h })];
  }
}

/** A size that is not finite or is below 0 counts as 0. */
const extent = (v: number): number => (Number.isFinite(v) && v > 0 ? v : 0);

/** The overlap length of [p, p + len) with [b, b + bLen). */
const overlap1 = (p: number, len: number, b: number, bLen: number): number =>
  Math.max(0, Math.min(p + len, b + Math.max(0, bLen)) - Math.max(p, b));

/** Field places along one axis: the display ends and every place where a field edge lies on a box edge. */
function fieldPlaces(edges: readonly number[], len: number, size: number): number[] {
  const last = Math.max(0, size - len);
  const places = new Set<number>([0, last]);
  for (const e of edges) {
    for (const p of [e, e - len]) if (p > 0 && p < last) places.add(p);
  }
  return [...places].sort((a, b) => a - b);
}

/**
 * An upper bound on the largest Σ min(part.area, area of part.box inside F) over every Flash_Field
 * F of the display (one third of its width by one third of its height). Field places form a grid
 * whose lines are the display ends and the places where a field edge meets a box edge. Inside one
 * cell each part's overlap is a product of two one-way linear factors, so it is largest at a cell
 * corner; the bound adds each part's largest corner overlap (capped by its area) and takes the
 * largest cell sum.
 */
export function fieldCover(parts: readonly RedPart[], display: { w: number; h: number }): number {
  if (parts.length === 0) return 0;
  const W = extent(display.w);
  const H = extent(display.h);
  const fw = W / 3;
  const fh = H / 3;
  const xs = fieldPlaces(parts.flatMap((p) => [p.box.x, p.box.x + p.box.w]), fw, W);
  const ys = fieldPlaces(parts.flatMap((p) => [p.box.y, p.box.y + p.box.h]), fh, H);
  // Overlap lengths of each part at each grid line.
  const ox = parts.map((p) => xs.map((x) => overlap1(x, fw, p.box.x, p.box.w)));
  const oy = parts.map((p) => ys.map((y) => overlap1(y, fh, p.box.y, p.box.h)));
  const cellsX = Math.max(1, xs.length - 1);
  const cellsY = Math.max(1, ys.length - 1);
  let best = 0;
  for (let i = 0; i < cellsX; i++) {
    for (let j = 0; j < cellsY; j++) {
      let sum = 0;
      for (let n = 0; n < parts.length; n++) {
        const x = Math.max(ox[n][i], ox[n][Math.min(i + 1, xs.length - 1)]);
        const y = Math.max(oy[n][j], oy[n][Math.min(j + 1, ys.length - 1)]);
        sum += Math.min(Math.max(0, parts[n].area), x * y);
      }
      best = Math.max(best, sum);
    }
  }
  return best;
}

/**
 * True when red parts can make a Red_Flash_Cycle: `"whole"`, or a `fieldCover` of at least
 * FLASH_FIELD_SHARE × (w / 3) × (h / 3).
 */
export function countsAsRedFlash(parts: readonly RedPart[] | "whole", display: { w: number; h: number }): boolean {
  if (parts === "whole") return true;
  if (parts.length === 0) return false;
  return fieldCover(parts, display) >= FLASH_FIELD_SHARE * (extent(display.w) / 3) * (extent(display.h) / 3);
}

// ---------------------------------------------------------------------------------------------
// The Screen guard
// ---------------------------------------------------------------------------------------------

/** The Screen guard's state: the counted starts of the last FLASH_SPAN_MS, on both lists. */
export type ScreenFlash = {
  starts: readonly Ms[];
  redStarts: readonly Ms[];
};

/** What one Screen frame holds, for the guard. */
export type ScreenFlashInput = {
  /** Counted_Effects other than the Blackout that start in this frame. */
  kinds: readonly ScreenFlashKind[];
  /** Red Red_Checked_Effects that change in this frame. */
  red: readonly ScreenRedKind[];
  /** A planned Blackout dip comes due in this frame. */
  blackoutDue: boolean;
  playing: boolean;
};

/** The starts that still share a span with a new start at `now`. */
const prune = (starts: readonly Ms[], now: Ms): Ms[] => starts.filter((c) => now < Math.floor(c) + FLASH_SPAN_MS);

/**
 * One Screen frame of the guard. This frame's kinds always start (one counted start and one red
 * start at most). A due Blackout dip starts when it joins a frame that already holds both starts,
 * or when both lists keep room for it and, while Playing, for a jump scare. A skipped Blackout
 * leaves the next one at its planned time. No dip starts outside Playing. Nothing else is skipped.
 */
export function screenFlashFrame(
  g: ScreenFlash,
  now: Ms,
  f: ScreenFlashInput,
  layout: SceneLayout,
): { g: ScreenFlash; blackout: boolean } {
  let starts = prune(g.starts, now);
  let redStarts = prune(g.redStarts, now);

  const area = f.kinds.reduce((sum, k) => sum + screenFootprint(k, layout), 0);
  const counted = f.kinds.length > 0 && countsAsFlash(area, layout.win);

  let parts: RedPart[] | "whole" = [];
  for (const k of f.red) {
    const p = screenRedParts(k, layout);
    if (p === "whole") {
      parts = "whole";
      break;
    }
    parts.push(...p);
  }
  const redCounted = f.red.length > 0 && countsAsRedFlash(parts, layout.win);

  if (counted) starts = [...starts, now];
  if (redCounted) redStarts = [...redStarts, now];

  let blackout = false;
  if (f.blackoutDue && f.playing) {
    if (counted && redCounted) {
      blackout = true;
    } else {
      const reserve = 1 + (f.playing ? 1 : 0);
      if (startsInSpan(starts, now) + reserve <= FLASH_MAX_CYCLES && startsInSpan(redStarts, now) + reserve <= FLASH_MAX_CYCLES) {
        blackout = true;
        starts = [...starts, now];
        redStarts = [...redStarts, now];
      }
    }
  }
  return { g: { starts, redStarts }, blackout };
}

// ---------------------------------------------------------------------------------------------
// The phone flick gate (Requirements 4.2, 4.9)
// ---------------------------------------------------------------------------------------------

/** The phone flick gate's state: when the last Fake_Tell flick started, and whether one waits. */
export type FlickGate = { lastFlick: Ms | null; waiting: boolean };

/**
 * One call of the phone flick gate. A due flick starts when no flick started in the last
 * FLASH_SPAN_MS (the same whole-millisecond span as `startsInSpan`). Otherwise it waits and starts
 * at the first call where that holds. A flick that comes due while one waits merges with it, so at
 * most one waits.
 */
export function flickGate(g: FlickGate, now: Ms, due: boolean): { g: FlickGate; flick: boolean } {
  const pending = g.waiting || due;
  if (!pending) return { g, flick: false };
  const free = g.lastFlick === null || startsInSpan([g.lastFlick], now) === 0;
  if (free) return { g: { lastFlick: now, waiting: false }, flick: true };
  return { g: { lastFlick: g.lastFlick, waiting: true }, flick: false };
}
