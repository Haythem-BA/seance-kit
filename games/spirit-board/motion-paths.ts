// Motion paths of the room (pure): Fog and Dust_Motes. No clock, random source, DOM or network:
// every time value comes in as an argument. All sizes come from `motion.ts` through `blend`.
//
// Requirements: 7.2 (Fog), 7.3 (Dust_Motes), 7.6, 10.3 to 10.6 and 10.8 (flame, Glow, Smoke_Wisps, Candle_Flicker).
import type { Ms } from "../../kit/sync/messages.ts";

import { blend, clamp01, wrap01 } from "./blend.ts";
import { CANDLE_FLICKER_MS } from "./constants.ts";
import {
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
function hash01(a: number, b: number): number {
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
 */
export function dustMotes(t: Ms): readonly { x: number; y: number; alpha: number }[] {
  const motes: { x: number; y: number; alpha: number }[] = [];
  for (let k = 0; k < DUST_COUNT; k++) {
    const raw = t / DUST_LIFE_MS + k / DUST_COUNT;
    const life = wrap01(raw);
    const lifeNumber = Math.floor(raw);
    const fade = Math.min(1, life / DUST_FADE_SHARE, (1 - life) / DUST_FADE_SHARE);
    motes.push({ x: hash01(k, lifeNumber), y: DUST_RISE * life, alpha: DUST_OPACITY * fade });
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
