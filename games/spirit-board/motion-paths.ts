// Motion paths of the room (pure): Fog and Dust_Motes. No clock, random source, DOM or network:
// every time value comes in as an argument. All sizes come from `motion.ts` through `blend`.
//
// Requirements: 7.2 (Fog), 7.3 (Dust_Motes).
import type { Ms } from "../../kit/sync/messages.ts";

import { blend, wrap01 } from "./blend.ts";
import {
  DUST_COUNT,
  DUST_LIFE_MS,
  DUST_OPACITY,
  DUST_RISE,
  FLAME_CORE_LOOP_CALM_MS,
  FLAME_CORE_LOOP_FRENZY_MS,
  FLAME_LEAN_LOOP_MS,
  FLAME_MIDDLE_LOOP_CALM_MS,
  FLAME_MIDDLE_LOOP_FRENZY_MS,
  FLAME_OUTER_LOOP_CALM_MS,
  FLAME_OUTER_LOOP_FRENZY_MS,
  FLAME_SWAY_LOOP_CALM_MS,
  FLAME_SWAY_LOOP_FRENZY_MS,
  FOG_DRIFT,
  FOG_LEG_CALM_MS,
  FOG_LEG_FRENZY_MAX_MS,
  FOG_LEG_FRENZY_MIN_MS,
  FOG_OPACITY_CALM,
  FOG_OPACITY_FRENZY,
  GLOW_LOOP_CALM_MS,
  GLOW_LOOP_FRENZY_MS,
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
