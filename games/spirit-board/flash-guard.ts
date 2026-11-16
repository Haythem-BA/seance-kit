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
// Requirements: 4.5 (pure inputs only), 4.7 (counted from Relative_Luminance, area and the
// Flash_Field), 4.10 (no kind for the Glow and the Board_Light).
import type { Ms } from "../../kit/sync/messages.ts";
import { FIELDS } from "./board.ts";
import type { Rgba } from "./colour.ts";
import { over, parseHex, relLum } from "./colour.ts";
import { FLASH_FIELD_SHARE, FLASH_MIN_CHANGE, FLASH_SPAN_MS } from "./constants.ts";
import {
  BOARD_LIGHT_OPACITY,
  CRACK_GLOW_FRENZY,
  CRACK_OPACITY_FRENZY,
  DUST_COUNT,
  FOG_OPACITY_FRENZY,
  HEART_PEAK_GLOW_CALM_PCT,
  HEART_PEAK_GLOW_FRENZY_PCT,
  HEART_RESTING_GLOW,
  RED_EDGE_PEAK_FRENZY,
  WOOD_FACE_KEYS_PCT,
} from "./motion.ts";
import type { SceneLayout } from "./scene-layout.ts";
import { DUST_MOTE_R, FLAME_BOX_H, FLAME_BOX_W } from "./scene-layout.ts";
import type { Theme } from "./theme.ts";
import { THEME } from "./theme.ts";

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
        { top: "danger", lo: 0, hi: CRACK_GLOW_FRENZY, unders: mixSteps(colours, "crack", CRACK_OPACITY_FRENZY, wood) },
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
