// Pure maths of the Ghost Run Screen: smoothing, frame delta, scroll, clock text, scene positions,
// jump and snag state, and the label text of the HUD, lobby and end screens (Requirements 2.5 to
// 2.8, 3.2, 3.7, 4.4, 4.6, 4.9 to 4.11, 5.1 to 5.5, 6.10 to 6.12, 7.1, 7.3, 7.5, 7.6). The file has
// no DOM, so Vitest runs it in Node.
import {
  BASE_SPEED_MPS,
  GHOST_SPACING_S,
  JUMP_WINDOW_S,
  ROUND_S,
  SNAG_SLOW_S,
} from "../constants.ts";
import type { RoundResult } from "../rules/step.ts";
import {
  FRAME_MS_MAX,
  JUMP_LIFT_PX,
  SMOOTH_KEEP_PER_REF_FRAME,
  SMOOTH_REF_FRAME_MS,
  SNAG_SCROLL_FACTOR,
} from "../look/motion.ts";

/** Scene pixels per metre (design constants table). */
export const PX_PER_M = 32;
/** x of the Front_Ghost (ghost 0), in scene pixels. */
export const FRONT_X = 740;
/** Distance between neighbouring ghosts, in scene pixels. */
export const GHOST_SPACING_PX = GHOST_SPACING_S * BASE_SPEED_MPS * PX_PER_M;

/** Gap_Tape: x where the tape starts, scale in pixels per metre, and the metre cap. */
const TAPE_X = 290;
const GAP_PX_PER_M = 24;
const GAP_CAP_M = 20;

/** Obstacles are drawn only while their x is in this range (Requirement 5.2). */
const OBSTACLE_VISIBLE_MIN_X = -80;
const OBSTACLE_VISIBLE_MAX_X = 1040;

/** Jump state of one ghost at one time. A jump has a lift in scene pixels. */
export type JumpState = { kind: "none" } | { kind: "jump"; lift: number } | { kind: "snag" };

/** Clamps `value` to the range from `low` to `high`. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/**
 * The frame time in ms between two animation frame timestamps. The first frame of a run has no
 * earlier frame, so it returns 0 and nothing moves. The result is capped at FRAME_MS_MAX, so a
 * background tab does not make drawn values jump.
 */
export function frameDeltaMs(prevTs: number | null, ts: number): number {
  if (prevTs === null) return 0;
  return Math.min(FRAME_MS_MAX, Math.max(0, ts - prevTs));
}

/**
 * Moves a drawn value toward its target. It keeps 0.75 of the remaining difference per 16.67 ms of
 * frame time. A null `drawn` (the start of a round) returns the target directly.
 */
export function smoothStep(drawn: number | null, target: number, frameMs: number): number {
  if (drawn === null) return target;
  const keep = SMOOTH_KEEP_PER_REF_FRAME ** (frameMs / SMOOTH_REF_FRAME_MS);
  return drawn + (target - drawn) * (1 - keep);
}

/**
 * The new ground scroll in scene pixels. The scroll follows the distance change, and it moves at
 * SNAG_SCROLL_FACTOR of the normal speed while the Front_Ghost is in a Snag_Visual.
 */
export function scrollStep(scrollPx: number, distanceDeltaM: number, frontSnag: boolean): number {
  const factor = frontSnag ? SNAG_SCROLL_FACTOR : 1;
  return scrollPx + distanceDeltaM * PX_PER_M * factor;
}

/** The time left as `m:ss`. The seconds are rounded down and never go below 0:00. */
export function clockText(time: number): string {
  const left = Math.floor(Math.max(0, ROUND_S - time));
  const minutes = Math.floor(left / 60);
  const seconds = left % 60;
  return `${String(minutes)}:${String(seconds).padStart(2, "0")}`;
}

/** The x of the Team_Marker on the Gap_Tape. The gap is clamped to 0..20 metres. */
export function tapeMarkerX(gap: number): number {
  return TAPE_X + clamp(gap, 0, GAP_CAP_M) * GAP_PX_PER_M;
}

/** The x of obstacle i, which is at `t0` in round seconds, when the round is at `time`. */
export function obstacleX(t0: number, time: number): number {
  return FRONT_X + (t0 - time) * BASE_SPEED_MPS * PX_PER_M;
}

/** True while an obstacle at x is in the draw range, from -80 to 1040 scene pixels. */
export function obstacleVisible(x: number): boolean {
  return x >= OBSTACLE_VISIBLE_MIN_X && x <= OBSTACLE_VISIBLE_MAX_X;
}

/** The centre x of ghost k. Ghost 0 is the Front_Ghost. */
export function ghostX(k: number): number {
  return FRONT_X - k * GHOST_SPACING_PX;
}

/**
 * True when ghost k is in a Snag_Visual at `time` (Requirement 5.4). The snag starts at the end of
 * its jump window and lasts SNAG_SLOW_S seconds. It applies only when `credits[k]` is false (a
 * missing entry counts as false).
 */
export function snagOf(credits: readonly boolean[], k: number, t0: number, time: number): boolean {
  if (credits[k] === true) return false;
  const from = t0 + k * GHOST_SPACING_S + JUMP_WINDOW_S;
  return time >= from && time < from + SNAG_SLOW_S;
}

/**
 * The jump state of ghost k for the obstacle at `t0`. `credits` is the row of that obstacle, so
 * `credits[k]` says whether ghost k jumped it. Inside the jump window the lift follows a sine arc,
 * up to JUMP_LIFT_PX at the window centre. After the window, a missed obstacle shows a snag.
 */
export function jumpOf(
  credits: readonly boolean[],
  k: number,
  t0: number,
  time: number,
): JumpState {
  const centre = t0 + k * GHOST_SPACING_S;
  if (credits[k] === true && Math.abs(time - centre) <= JUMP_WINDOW_S) {
    const phase = (time - (centre - JUMP_WINDOW_S)) / (2 * JUMP_WINDOW_S);
    return { kind: "jump", lift: JUMP_LIFT_PX * Math.sin(Math.PI * phase) };
  }
  if (snagOf(credits, k, t0, time)) return { kind: "snag" };
  return { kind: "none" };
}

/**
 * The gap text, for example `gap 12 m`. When the Door is placed, it adds how far the gate is,
 * for example ` · 15 m to the gate`. Both numbers are rounded to whole metres.
 */
export function gapLabel(gap: number, distance: number, doorDistance: number | null): string {
  let text = `gap ${String(Math.round(gap))} m`;
  if (doorDistance !== null) {
    const toGate = Math.round(Math.max(0, doorDistance - distance));
    text += ` · ${String(toGate)} m to the gate`;
  }
  return text;
}

/**
 * The lobby Start button and notice text. Start is enabled when a human phone is connected or when
 * Phantoms are on (`phantoms` above 0). The `waiting` notice takes priority over the `joinFailed`
 * notice. No notice text mentions Phantoms.
 */
export function lobbyStatusText(view: {
  humans: number;
  phantoms: number;
  waiting: boolean;
  joinFailed: boolean;
}): {
  startLabel: string;
  startDisabled: boolean;
  notice: string | null;
} {
  let notice: string | null = null;
  if (view.waiting) {
    notice = "The ghosts are joining...";
  } else if (view.joinFailed) {
    notice = "The ghosts could not join. Press Start to try again.";
  }
  const canStart = view.humans > 0 || view.phantoms > 0;
  return {
    startLabel: canStart ? "Start" : "Waiting for a phone...",
    startDisabled: !canStart,
    notice,
  };
}

/** The ESCAPED End line for a round with the given ghost count (Requirements 4.1, 4.2). */
function escapedLine(ghostCount: number): string {
  switch (ghostCount) {
    case 1:
      return "The ghost is through the gate. Still tied.";
    case 2:
      return "Both are through the gate. Still tied.";
    case 3:
      return "All three through the gate. Still tied.";
    case 4:
      return "All four through the gate. Still tied.";
    default:
      throw new RangeError(`No End line for ghost count ${String(ghostCount)}`);
  }
}

/**
 * The title, line and three stat plates of the end screen (Requirements 4.1 to 4.3, 7.1, 7.3, 7.5,
 * 7.6). The line depends on the round's ghost count, which the caller passes in.
 */
export function endLabels(
  result: RoundResult,
  ghostCount: number,
): {
  title: string;
  line: string;
  plates: { value: string; label: string }[];
} {
  const escaped = result.outcome === "ESCAPED";
  return {
    title: escaped ? "Escaped!" : "Caught!",
    line: escaped ? escapedLine(ghostCount) : "The Shroud got the last ghost.",
    plates: [
      { value: String(Math.round(result.distance)), label: "m run" },
      { value: String(result.cleanWaves), label: "clean waves" },
      { value: String(result.snags), label: "snags" },
    ],
  };
}
