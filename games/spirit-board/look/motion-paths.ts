// Motion paths of the room (pure): Fog and Dust_Motes. No clock, random source, DOM or network:
// every time value comes in as an argument. All sizes come from `motion.ts` through `blend`.
//
// Requirements: 7.2 (Fog), 7.3 (Dust_Motes), 7.6, 10.3 to 10.6 and 10.8 (flame, Glow, Smoke_Wisps, Candle_Flicker).
import type { Ms } from "../../../kit/sync/messages.ts";

import { BOARD_H, BOARD_W } from "../rules/board.ts";
import { blend, clamp01, wrap01 } from "./blend.ts";
import { parseHex } from "../../../kit/look/colour.ts";
import type { Rgba } from "../../../kit/look/colour.ts";
import { BEAT_INTERVAL_MS, CANDLE_FLICKER_MS, WRONG_FLASH_MS } from "../constants.ts";
import { nextRandom, randomInt, randomRange, seedRng, shuffle } from "../rules/random.ts";
import type { Vec } from "../rules/rules.ts";
import { THEME } from "../theme.ts";
import {
  BLACKOUT_DEPTH_MAX_PCT,
  BLACKOUT_DEPTH_MIN_PCT,
  BLACKOUT_DIP_MAX_MS,
  BLACKOUT_DIP_MIN_MS,
  BLACKOUT_EVERY_MS,
  BLACKOUT_JITTER_MS,
  BOARD_SHAKE_FRENZY,
  BOARD_SHAKE_FRENZY_DEG,
  BOARD_SHAKE_LOOP_MS,
  CRACK_COUNT,
  CRACK_GLOW_FRENZY,
  CRACK_GLOW_PULSE_LOOP_MS,
  CRACK_GLOW_PULSE_MIN_SHARE,
  EMBER_LOOP_MS,
  GHOST_FLOAT,
  GHOST_HALO_LOOP_MS,
  GHOST_HALO_MIN_SHARE,
  GHOST_FLOAT_LOOP_MS,
  GHOST_OPACITY,
  GHOST_RISE,
  GHOST_RISE_MS,
  HEART_PEAK_GLOW_CALM_PCT,
  HEART_PEAK_GLOW_FRENZY_PCT,
  HEART_PEAK_SCALE_CALM,
  HEART_PEAK_SCALE_FRENZY,
  HEART_RESTING_GLOW,
  PULSE_SHARE_OF_BEAT,
  RED_EDGE_PEAK_FRENZY,
  LETTER_JITTER_COUNT,
  LETTER_JITTER_FRENZY,
  LETTER_JITTER_FRENZY_DEG,
  LETTER_JITTER_LOOP_MAX_MS,
  LETTER_JITTER_LOOP_MIN_MS,
  POINTER_TREMBLE_FRENZY,
  POINTER_TREMBLE_LOOP_MS,
  WOOD_FACE_KEYS_PCT,
  DUST_COUNT,
  DUST_LIFE_MS,
  DUST_OPACITY,
  DUST_RISE,
  FLAME_BLUR_CALM,
  FLAME_BLUR_FRENZY,
  FLAME_CORE_LOOP_CALM_MS,
  FLAME_CORE_LOOP_FRENZY_MS,
  FLAME_HEIGHT_MAX_CALM_PCT,
  FLAME_HEIGHT_MIN_CALM_PCT,
  FLAME_LEAN_CALM_DEG,
  FLAME_LEAN_LOOP_MS,
  FLAME_LEAN_MAX_FRENZY_DEG,
  FLAME_LEAN_MIN_FRENZY_DEG,
  FLAME_MIDDLE_LOOP_CALM_MS,
  FLAME_MIDDLE_LOOP_FRENZY_MS,
  FLAME_OUTER_LOOP_CALM_MS,
  FLAME_OUTER_LOOP_FRENZY_MS,
  FLAME_SIZE_CALM_PCT,
  FLAME_SIZE_FRENZY_PCT,
  FLAME_SQUASH_MAX_FRENZY_PCT,
  FLAME_SQUASH_MIN_FRENZY_PCT,
  FLAME_SWAY_CALM_DEG,
  FLAME_SWAY_FRENZY_DEG,
  FLAME_SWAY_LOOP_CALM_MS,
  FLAME_SWAY_LOOP_FRENZY_MS,
  FLAME_WIDTH_MAX_CALM_PCT,
  FLAME_WIDTH_MIN_CALM_PCT,
  FLICKER_FALL_MS,
  FLICKER_LOW_LEVEL,
  FLICKER_RISE_MS,
  FOG_DRIFT,
  FOG_LEG_CALM_MS,
  FOG_LEG_FRENZY_MAX_MS,
  FOG_LEG_FRENZY_MIN_MS,
  FOG_OPACITY_CALM,
  FOG_OPACITY_FRENZY,
  GLOW_CALM_LEVELS,
  GLOW_LOOP_CALM_MS,
  GLOW_LOOP_FRENZY_MS,
  GLOW_MAX_CALM_PCT,
  GLOW_MAX_FRENZY_PCT,
  GLOW_MIN_CALM_PCT,
  GLOW_MIN_FRENZY_PCT,
  LOST_SMOKE_EVERY_MS,
  LOST_SMOKE_LIFE_MS,
  LOST_SMOKE_RISE,
  SMOKE_EVERY_CALM_MS,
  SMOKE_LIFE_CALM_MS,
  SMOKE_RISE_CALM,
  SMOKE_WAVE,
} from "./motion.ts";

/** The cycle positions (each in [0, 1)) that the frame state advances once per frame. */
export type Cycles = {
  flameOuter: number;
  flameMiddle: number;
  flameCore: number;
  sway: number;
  lean: number;
  glow: number;
  fog: number;
  /** The count of finished Fog loops; it picks the Frenzy leg length. */
  fogLoop: number;
};

/** The largest radius, in Scene_Units, at which a Dust_Mote is drawn (the flash model's area bound). */
export const DUST_RADIUS_MAX = 3;

/** A deterministic number in [0, 1) from two whole numbers (no random source). */
export function hash01(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The length of one Fog leg at Drawn_Intensity `i`: 28 s Calm, 7 to 9 s Frenzy (hashed per loop). */
function fogLeg(i: number, fogLoop: number): number {
  const frenzy = FOG_LEG_FRENZY_MIN_MS + (FOG_LEG_FRENZY_MAX_MS - FOG_LEG_FRENZY_MIN_MS) * hash01(fogLoop, 1);
  return blend(FOG_LEG_CALM_MS, frenzy, i);
}

/** The loop length, in ms, of every cycle at Drawn_Intensity `i`. One Fog loop is two legs. */
export function loopLengths(i: number, fogLoop: number): Record<keyof Omit<Cycles, "fogLoop">, number> {
  return {
    flameOuter: blend(FLAME_OUTER_LOOP_CALM_MS, FLAME_OUTER_LOOP_FRENZY_MS, i),
    flameMiddle: blend(FLAME_MIDDLE_LOOP_CALM_MS, FLAME_MIDDLE_LOOP_FRENZY_MS, i),
    flameCore: blend(FLAME_CORE_LOOP_CALM_MS, FLAME_CORE_LOOP_FRENZY_MS, i),
    sway: blend(FLAME_SWAY_LOOP_CALM_MS, FLAME_SWAY_LOOP_FRENZY_MS, i),
    lean: FLAME_LEAN_LOOP_MS,
    glow: blend(GLOW_LOOP_CALM_MS, GLOW_LOOP_FRENZY_MS, i),
    fog: 2 * fogLeg(i, fogLoop),
  };
}

/** The Fog's sideways offset: a cosine of the cycle position, from −FOG_DRIFT / 2 to +FOG_DRIFT / 2. */
export function fogOffset(c: Cycles): number {
  return (-FOG_DRIFT / 2) * Math.cos(2 * Math.PI * c.fog);
}

/** The Fog's opacity: the Blend of its Calm and Frenzy values. */
export function fogOpacity(i: number): number {
  return blend(FOG_OPACITY_CALM, FOG_OPACITY_FRENZY, i);
}

/** The share of a mote's life over which it fades in and again out. */
const DUST_FADE_SHARE = 0.1;

/**
 * The Dust_Motes at time `t`. Mote `k` has life position `wrap01(t / DUST_LIFE_MS + k / DUST_COUNT)`
 * and rises `DUST_RISE × life`. Its `x` is a hash of `k` and its life number, in [0, 1) of the
 * Scene width. The rise does not depend on the Drawn_Intensity.
 *
 * `span` is the height, in Scene_Units, that a mote crosses from the bottom edge to the top edge
 * (default `DUST_RISE`). The screen passes the window height, so the motes fill the whole window.
 * The speed stays `DUST_RISE / DUST_LIFE_MS` units per ms: a larger span lengthens the life, and
 * the start phases `k / DUST_COUNT` spread the motes over the whole cycle.
 */
export function dustMotes(t: Ms, span: number = DUST_RISE): readonly { x: number; y: number; alpha: number }[] {
  const motes: { x: number; y: number; alpha: number }[] = [];
  const height = span > 0 && Number.isFinite(span) ? span : DUST_RISE;
  const lifeMs = (DUST_LIFE_MS * height) / DUST_RISE;
  for (let k = 0; k < DUST_COUNT; k++) {
    const raw = t / lifeMs + k / DUST_COUNT;
    const life = wrap01(raw);
    const lifeNumber = Math.floor(raw);
    const fade = Math.min(1, life / DUST_FADE_SHARE, (1 - life) / DUST_FADE_SHARE);
    motes.push({ x: hash01(k, lifeNumber), y: height * life, alpha: DUST_OPACITY * fade });
  }
  return motes;
}

/** A smooth loop value from 0 up to 1 and back, for a cycle position `p`: 0.5 − 0.5 cos(2πp). */
function wave01(p: number): number {
  return (1 - Math.cos(2 * Math.PI * p)) / 2;
}

/** `lo` to `hi` over one smooth loop. */
function between(lo: number, hi: number, p: number): number {
  return lo + (hi - lo) * wave01(p);
}

/**
 * The flame at Drawn_Intensity `i`: the width and height scale (1 = 100 %) of the outer, middle and
 * core layers, the sway angle and the lean angle in degrees, the overall size (1 = 100 %) and the
 * blur. The lean is 0 when Calm and wanders in 6 to 26 degrees when Frenzy, towards `leanSide`.
 */
export function flameShape(
  c: Cycles,
  i: number,
  leanSide: 1 | -1,
): { layers: readonly { sx: number; sy: number }[]; sway: number; lean: number; size: number; blur: number } {
  const widthMin = blend(FLAME_WIDTH_MIN_CALM_PCT, FLAME_SQUASH_MIN_FRENZY_PCT, i);
  const widthMax = blend(FLAME_WIDTH_MAX_CALM_PCT, FLAME_SQUASH_MAX_FRENZY_PCT, i);
  const heightMin = blend(FLAME_HEIGHT_MIN_CALM_PCT, FLAME_SQUASH_MIN_FRENZY_PCT, i);
  const heightMax = blend(FLAME_HEIGHT_MAX_CALM_PCT, FLAME_SQUASH_MAX_FRENZY_PCT, i);
  const layer = (p: number) => ({ sx: between(widthMin, widthMax, p) / 100, sy: between(heightMin, heightMax, p) / 100 });
  const frenzyLean = between(FLAME_LEAN_MIN_FRENZY_DEG, FLAME_LEAN_MAX_FRENZY_DEG, c.lean);
  return {
    layers: [layer(c.flameOuter), layer(c.flameMiddle), layer(c.flameCore)],
    sway: blend(FLAME_SWAY_CALM_DEG, FLAME_SWAY_FRENZY_DEG, i) * Math.sin(2 * Math.PI * c.sway),
    lean: leanSide * blend(FLAME_LEAN_CALM_DEG, frenzyLean, i),
    size: blend(FLAME_SIZE_CALM_PCT, FLAME_SIZE_FRENZY_PCT, i) / 100,
    blur: blend(FLAME_BLUR_CALM, FLAME_BLUR_FRENZY, i),
  };
}

/**
 * The Glow level in [0, 1] (1 = 100 %). The Calm curve is a step curve over `GLOW_CALM_LEVELS`
 * mapped onto 72 to 100 %, the Frenzy curve is smooth over 30 to 100 %; the result is their Blend
 * at one shared cycle position.
 */
export function glowLevel(c: Cycles, i: number): number {
  const step = Math.min(GLOW_CALM_LEVELS.length - 1, Math.floor(wrap01(c.glow) * GLOW_CALM_LEVELS.length));
  const share = GLOW_CALM_LEVELS[step]!;
  const calm = (GLOW_MIN_CALM_PCT + (GLOW_MAX_CALM_PCT - GLOW_MIN_CALM_PCT) * share) / 100;
  const frenzy = between(GLOW_MIN_FRENZY_PCT, GLOW_MAX_FRENZY_PCT, c.glow) / 100;
  return blend(calm, frenzy, i);
}

/**
 * The Smoke_Wisps alive at time `t` (ms since the Round or Lobby start). Wisp `k` starts at
 * `k × every`, lives `life` ms and rises `rise × age / life` while its `alpha` fades from 1 to 0.
 * Calm: one every 5 s, rising 80 units. Lost: one every 3 s, rising 150 units over 6 s.
 */
export function smokeWisps(t: Ms, lost: boolean): readonly { rise: number; alpha: number; wave: number }[] {
  if (!Number.isFinite(t) || t < 0) return [];
  const every = lost ? LOST_SMOKE_EVERY_MS : SMOKE_EVERY_CALM_MS;
  const life = lost ? LOST_SMOKE_LIFE_MS : SMOKE_LIFE_CALM_MS;
  const rise = lost ? LOST_SMOKE_RISE : SMOKE_RISE_CALM;
  const wisps: { rise: number; alpha: number; wave: number }[] = [];
  for (let k = Math.max(0, Math.floor((t - life) / every) + 1); k <= Math.floor(t / every); k++) {
    const p = (t - k * every) / life;
    if (p < 0 || p >= 1) continue;
    wisps.push({ rise: rise * p, alpha: 1 - p, wave: SMOKE_WAVE * Math.sin(2 * Math.PI * p) });
  }
  return wisps;
}

/** A Candle_Flicker: starts at `start`, ends at `until`; `holdFrom` holds the level after a restart in the rise. */
export type FlickerState = { start: Ms; until: Ms; holdFrom: number | null };

/** The flame brightness (1 = full) of a Candle_Flicker at `now`: falls, stays low, then rises back by `until`. */
export function flickerLevel(f: FlickerState, now: Ms): number {
  if (!(now >= f.start) || now >= f.until) return 1;
  const riseStart = f.until - FLICKER_RISE_MS;
  const fall = (at: number) => {
    const share = clamp01((at - f.start) / FLICKER_FALL_MS);
    return share >= 1 ? FLICKER_LOW_LEVEL : 1 - (1 - FLICKER_LOW_LEVEL) * share;
  };
  if (now < riseStart) return f.holdFrom ?? fall(now);
  const from = f.holdFrom ?? fall(riseStart);
  return from + (1 - from) * clamp01((now - riseStart) / FLICKER_RISE_MS);
}

/**
 * Starts or restarts a Candle_Flicker at `now`. A restart before the rise only moves `until`; a
 * restart during the rise holds the level it has, so no new dip starts (Requirement 10.6).
 */
export function triggerFlicker(f: FlickerState | null, now: Ms): FlickerState {
  const until = now + CANDLE_FLICKER_MS;
  if (f === null || !(now >= f.start) || now >= f.until) return { start: now, until, holdFrom: null };
  if (now < f.until - FLICKER_RISE_MS) return { ...f, until };
  return { start: f.start, until, holdFrom: flickerLevel(f, now) };
}

// ---- Board_Shake, Letter_Jitter, Pointer_Tremble (Requirements 12.1, 12.2, 12.11) ----

/** A fixed sum of two sines whose absolute value never exceeds 1. `u` counts loops. */
function wave(u: number): number {
  return (Math.sin(2 * Math.PI * u) + 0.5 * Math.sin(2 * Math.PI * 2.7 * u + 1)) / 1.5;
}

/** The wave of `t` over `loopMs`, as a (x, y, turn) triple with x² + y² ≤ 1 and |turn| ≤ 1. */
function shakeWave(t: Ms, loopMs: number, phase: number): { x: number; y: number; turn: number } {
  const u = (Number.isFinite(t) ? t : 0) / loopMs + phase;
  const w = wave(u);
  const angle = 2 * Math.PI * (0.37 * u + 0.25);
  return { x: w * Math.cos(angle), y: w * Math.sin(angle), turn: wave(u * 1.3 + 0.4) };
}

/** The Board_Shake at time `t`: a shift (Scene_Units) and a turn (degrees); 0 at Drawn_Intensity 0. */
export function boardShake(t: Ms, i: number): { dx: number; dy: number; rot: number } {
  const w = shakeWave(t, BOARD_SHAKE_LOOP_MS, 0);
  const amp = blend(0, BOARD_SHAKE_FRENZY, i);
  return { dx: amp * w.x + 0, dy: amp * w.y + 0, rot: blend(0, BOARD_SHAKE_FRENZY_DEG, i) * w.turn + 0 };
}

/** A letter that jitters: its own loop length (170 to 290 ms) and phase (in loops). */
export type JitterLetter = { letter: string; loopMs: number; phase: number };

/** The Letter_Jitter of one jittering letter at time `t`. */
export function letterJitter(t: Ms, i: number, jit: JitterLetter): { dx: number; dy: number; rot: number } {
  const w = shakeWave(t, jit.loopMs, jit.phase);
  const amp = blend(0, LETTER_JITTER_FRENZY, i);
  return { dx: amp * w.x + 0, dy: amp * w.y + 0, rot: blend(0, LETTER_JITTER_FRENZY_DEG, i) * w.turn + 0 };
}

/** The Pointer_Tremble at time `t`: a shift in Scene_Units; 0 at Drawn_Intensity 0. */
export function pointerTremble(t: Ms, i: number): { dx: number; dy: number } {
  const w = shakeWave(t, POINTER_TREMBLE_LOOP_MS, 0.5);
  const amp = blend(0, POINTER_TREMBLE_FRENZY, i);
  return { dx: amp * w.x + 0, dy: amp * w.y + 0 };
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** The 17 distinct letters that jitter in a Round, each with its loop and phase, from the seed. */
export function pickJitter(seed: number): readonly JitterLetter[] {
  const shuffled = shuffle(seedRng(seed), LETTERS);
  let rng = shuffled.rng;
  const out: JitterLetter[] = [];
  for (const letter of shuffled.value.slice(0, LETTER_JITTER_COUNT)) {
    const loop = randomRange(rng, LETTER_JITTER_LOOP_MIN_MS, LETTER_JITTER_LOOP_MAX_MS);
    const phase = nextRandom(loop.rng);
    rng = phase.rng;
    out.push({ letter, loopMs: Math.min(LETTER_JITTER_LOOP_MAX_MS, loop.value), phase: phase.value });
  }
  return out;
}

// ---- Cracks (Requirements 12.3, 12.5) ----

const CRACK_STEPS = 6;
const CRACK_STEP_MIN = 50;
const CRACK_STEP_MAX = 110;

/** The CRACK_COUNT Crack polylines. Each starts exactly on an edge of the Board and runs inward. */
export function crackPaths(seed: number): readonly (readonly Vec[])[] {
  // A different stream from pickJitter and blackoutPlan, so the three picks do not echo each other.
  let rng = seedRng(seed) ^ 0x5bd1e995;
  const paths: Vec[][] = [];
  for (let c = 0; c < CRACK_COUNT; c++) {
    const edge = randomInt(rng, 4);
    const along = nextRandom(edge.rng);
    const bend = nextRandom(along.rng);
    rng = bend.rng;
    // Edge 0 top, 1 right, 2 bottom, 3 left. `heading` points inward (radians, y down).
    const inward = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][edge.value]!;
    const start: Vec =
      edge.value === 0 ? { x: along.value * BOARD_W, y: 0 }
      : edge.value === 1 ? { x: BOARD_W, y: along.value * BOARD_H }
      : edge.value === 2 ? { x: along.value * BOARD_W, y: BOARD_H }
      : { x: 0, y: along.value * BOARD_H };
    let heading = inward + (bend.value - 0.5) * 0.8;
    const points: Vec[] = [start];
    let p = start;
    for (let s = 0; s < CRACK_STEPS; s++) {
      const len = randomRange(rng, CRACK_STEP_MIN, CRACK_STEP_MAX);
      const turn = randomRange(len.rng, -0.5, 0.5);
      rng = turn.rng;
      heading += turn.value;
      p = {
        x: Math.min(BOARD_W, Math.max(0, p.x + len.value * Math.cos(heading))),
        y: Math.min(BOARD_H, Math.max(0, p.y + len.value * Math.sin(heading))),
      };
      points.push(p);
    }
    paths.push(points);
  }
  return paths;
}

// ---- Wood_Face and Blackouts (Requirements 12.6, 12.7) ----

/** The Wood_Face loop value (0 to 0.95) at loop position `p`: linear between the keys, 0, 85, 25, 95, 0 %. */
export function woodFaceLevel(p: number): number {
  if (!Number.isFinite(p)) return 0;
  const keys = WOOD_FACE_KEYS_PCT;
  const x = wrap01(p) * (keys.length - 1);
  const k = Math.min(keys.length - 2, Math.floor(x));
  return (keys[k]! + (keys[k + 1]! - keys[k]!) * (x - k)) / 100;
}

/**
 * Blackout `k` (from 0): its start time, dip length and depth (0 to 1, before `× drawnI`). Blackout
 * `k` comes `BLACKOUT_EVERY_MS ± BLACKOUT_JITTER_MS` after Blackout `k − 1`; the first comes that
 * long after `startedAt`. Equal arguments give equal plans.
 */
export function blackoutPlan(seed: number, startedAt: Ms, k: number): { at: Ms; len: number; depth: number } {
  let rng = seedRng(seed) ^ 0x2545f491;
  let at = startedAt;
  let len = BLACKOUT_DIP_MIN_MS;
  let depth = BLACKOUT_DEPTH_MIN_PCT / 100;
  const last = Number.isFinite(k) ? Math.max(0, Math.floor(k)) : 0;
  for (let n = 0; n <= last; n++) {
    const gap = randomRange(rng, BLACKOUT_EVERY_MS - BLACKOUT_JITTER_MS, BLACKOUT_EVERY_MS + BLACKOUT_JITTER_MS);
    const l = randomRange(gap.rng, BLACKOUT_DIP_MIN_MS, BLACKOUT_DIP_MAX_MS);
    const d = randomRange(l.rng, BLACKOUT_DEPTH_MIN_PCT, BLACKOUT_DEPTH_MAX_PCT);
    rng = d.rng;
    at += gap.value;
    len = Math.min(BLACKOUT_DIP_MAX_MS, l.value);
    depth = Math.min(BLACKOUT_DEPTH_MAX_PCT, d.value) / 100;
  }
  return { at, len, depth };
}

// ---- Heart_Pulse, Red_Edge_Pulse, Crack glow, wrong Lock flash (Requirements 11.3, 12.1, 12.5) ----

/** The length of one pulse: the first `PULSE_SHARE_OF_BEAT` of the Beat_Interval. */
const PULSE_MS = PULSE_SHARE_OF_BEAT * BEAT_INTERVAL_MS;

/** The pulse shape in [0, 1] `sinceBeat` ms after a Beat: 0 outside the pulse, 1 at its middle. */
function pulseShape(sinceBeat: Ms): number {
  if (!(sinceBeat >= 0) || sinceBeat >= PULSE_MS) return 0;
  return Math.sin(Math.PI * (sinceBeat / PULSE_MS));
}

/** The time since the latest Beat at or before `t`, or `Infinity` when there is none. */
function sinceLatestBeat(t: Ms, beats: readonly Ms[]): Ms {
  let latest = -Infinity;
  for (const b of beats) if (b <= t && b > latest) latest = b;
  return t - latest;
}

/**
 * One Heart_Pulse `sinceBeat` ms after its Beat: the scale goes from 1 to `peakScale` and back, and
 * the glow opacity from the resting glow to resting × (1 + `peakGlowPct` / 100) and back, all in
 * the first 30 % of the Beat_Interval. Outside that time: scale 1 and the resting glow.
 */
export function heartPulse(sinceBeat: Ms, peakScale: number, peakGlowPct: number): { scale: number; glow: number } {
  const shape = pulseShape(sinceBeat);
  return {
    scale: 1 + (peakScale - 1) * shape,
    glow: HEART_RESTING_GLOW * (1 + (peakGlowPct / 100) * shape),
  };
}

/** The Heart glow opacity `sinceBeat` ms after a Beat, with the peak taken at Drawn_Intensity `i`. */
export function heartGlowLevel(sinceBeat: Ms, i: number): number {
  const peakScale = blend(HEART_PEAK_SCALE_CALM, HEART_PEAK_SCALE_FRENZY, i);
  const peakGlow = blend(HEART_PEAK_GLOW_CALM_PCT, HEART_PEAK_GLOW_FRENZY_PCT, i);
  return heartPulse(sinceBeat, peakScale, peakGlow).glow;
}

/** The Red_Edge_Pulse opacity at `t`: 0 to the Blend of 0 and 0.6, following the latest Beat for 300 ms. */
export function redEdgeLevel(t: Ms, beats: readonly Ms[], i: number): number {
  return blend(0, RED_EDGE_PEAK_FRENZY, i) * pulseShape(sinceLatestBeat(t, beats));
}

/** The Red_Edge_Pulse's drawn colour at `t`: the Theme's `redEdge` with its level as the alpha. */
export function redEdgeColour(t: Ms, beats: readonly Ms[], i: number): Rgba {
  return { ...parseHex(THEME.colours.redEdge), a: redEdgeLevel(t, beats, i) };
}

/** The Crack glow opacity at `t`: 0 to the Blend of 0 and `CRACK_GLOW_FRENZY`, following each Beat for 300 ms. */
export function crackGlowLevel(t: Ms, beats: readonly Ms[], i: number): number {
  return blend(0, CRACK_GLOW_FRENZY, i) * pulseShape(sinceLatestBeat(t, beats));
}

/**
 * The slow loop the Crack glow breathes with (task 13.12): from CRACK_GLOW_PULSE_MIN_SHARE to 1,
 * a sine of `t` over CRACK_GLOW_PULSE_LOOP_MS. It only lowers the glow, so the cap holds.
 */
export function crackGlowPulse(t: Ms): number {
  const s = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / CRACK_GLOW_PULSE_LOOP_MS);
  return CRACK_GLOW_PULSE_MIN_SHARE + (1 - CRACK_GLOW_PULSE_MIN_SHARE) * s;
}

/** The wrong Lock flash fill (1 or 0): on for `WRONG_FLASH_MS` from the wrong Lock, then off. */
export function wrongFlashLevel(sinceWrong: Ms): number {
  return sinceWrong >= 0 && sinceWrong < WRONG_FLASH_MS ? 1 : 0;
}

// ---- Ghost_Figure and Wick_Ember (Requirements 10.8, 13.1, 13.7, 13.8) ----

/**
 * The Ghost_Figure `sinceWon` ms after the Won Phase starts. During the rise, offset and opacity
 * follow a smoothstep. After it the figure floats up and down around the top of the rise, starting
 * from its middle point, so nothing jumps.
 */
export function ghostRise(sinceWon: Ms): { offset: number; opacity: number } {
  const t = Number.isFinite(sinceWon) && sinceWon > 0 ? sinceWon : 0;
  if (t < GHOST_RISE_MS) {
    const p = t / GHOST_RISE_MS;
    const e = p * p * (3 - 2 * p);
    return { offset: GHOST_RISE * e, opacity: GHOST_OPACITY * e };
  }
  const phase = (2 * Math.PI * (t - GHOST_RISE_MS)) / GHOST_FLOAT_LOOP_MS;
  return { offset: GHOST_RISE + GHOST_FLOAT * Math.sin(phase), opacity: GHOST_OPACITY };
}

/**
 * The Ghost_Figure halo level in [0, 1] `sinceWon` ms after Won: a slow pulse on `GHOST_HALO_LOOP_MS`,
 * faded in with the rise. Part of the Ghost_Figure drawing, not a Counted_Effect.
 */
export function ghostHaloLevel(sinceWon: Ms): number {
  const t = Number.isFinite(sinceWon) && sinceWon > 0 ? sinceWon : 0;
  const pulse = GHOST_HALO_MIN_SHARE + (1 - GHOST_HALO_MIN_SHARE) * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / GHOST_HALO_LOOP_MS));
  return pulse * clamp01(ghostRise(t).opacity / GHOST_OPACITY);
}

/** The Wick_Ember brightness in [0, 1] at `t`: one smooth pulse every `EMBER_LOOP_MS`. */
export function emberLevel(t: Ms): number {
  return wave01((Number.isFinite(t) ? t : 0) / EMBER_LOOP_MS);
}
