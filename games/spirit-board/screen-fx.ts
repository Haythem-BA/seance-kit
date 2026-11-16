// What the Game_Screen shows and plays besides the Rules' state (pure).
// Reports and frame times go in; the sounds, the heart pulse and the pointer
// reset to do in this frame come out. It never reads `report.signal`,
// `report.offFlash` or `state.shake`: the Medium_Signal is secret to the Medium.
import type { Ms } from "../../kit/sync/messages.ts";
import {
  BEAT_INTERVAL_MS,
  CANDLE_FLICKER_MS,
  COST_TEXT_MS,
  JUMP_SCARE_MS,
  MISS_COST_MS,
  OFF_BEAT_COST_MS,
  POINTER_SMOOTHING,
  WRONG_FLASH_MS,
  WRONG_LOCK_COST_MS,
} from "./constants.ts";
import type { Phase, Report, RoundState, Vec } from "./rules.ts";

export type Fx = {
  wrong: { letter: string; until: Ms } | null;
  flickerUntil: Ms;
  scareUntil: Ms;
  pulsedBeat: number; // the last Beat that got a heart pulse in the current Round
  pending: readonly Report[]; // reports waiting for the next frame
  costText: { text: string; until: Ms } | null; // the Cost_Text shown now, if any
  // The `startedAt` of the Round the last frame saw. The design's Fx type has no
  // field for this, but "first frame of a new startedAt" needs one.
  roundAt: Ms | null;
};

export type FxFrame = {
  fx: Fx;
  sounds: ("heart" | "wrong" | "scare")[];
  heartPulse: boolean;
  flicker: boolean; // this frame's reports trigger a Candle_Flicker
  beat: number | null; // the latest Beat newly reached in this frame, only while Playing
  resetPointer: boolean;
};

/** The Fx before any frame: no feedback running, no Round seen. */
export function initialFx(): Fx {
  return { wrong: null, flickerUntil: 0, scareUntil: 0, pulsedBeat: 0, pending: [], costText: null, roundAt: null };
}

/**
 * The Cost_Text of one report: "−N s" with the total of all its costs, or null
 * when the report costs nothing or ends the Round as Lost. Off_Flash_Shakes,
 * signals and Beat cues never enter it.
 */
export function costTextOf(r: Report): string | null {
  if (r.ended === "lost") return null;
  const total =
    (r.wrongLock !== null ? WRONG_LOCK_COST_MS : 0) + r.offBeat * OFF_BEAT_COST_MS + r.missed * MISS_COST_MS;
  if (total <= 0) return null;
  return "\u2212" + Math.round(total / 1000) + " s";
}

/** Queue a report. The next frame drains it. */
export function fxReport(fx: Fx, r: Report): Fx {
  return { ...fx, pending: [...fx.pending, r] };
}

/**
 * One drawn frame. Drains the queue; while Playing, gives one heart pulse and
 * one "heart" sound when a new Beat has been reached (once for the latest Beat
 * when a frame passes several); says when the drawn Pointer must jump to the
 * start position because a new Round began.
 */
export function fxFrame(fx: Fx, now: Ms, state: RoundState | null): FxFrame {
  const sounds: ("heart" | "wrong" | "scare")[] = [];
  let heartPulse = false;
  let flicker = false;
  let beat: number | null = null;
  let resetPointer = false;
  let next: Fx = { ...fx, pending: [] };

  // A shown Cost_Text ends at `until`.
  if (next.costText !== null && now >= next.costText.until) next = { ...next, costText: null };

  if (state !== null) {
    if (state.startedAt !== fx.roundAt) {
      resetPointer = true;
      next = { ...next, roundAt: state.startedAt, pulsedBeat: 0, costText: null };
    }
  }

  // Drain the queue in order. A later report restarts or replaces what an
  // earlier one set; the Lost report drops the other feedback of its own call.
  let wrongSound = false;
  let scareSound = false;
  for (const r of fx.pending) {
    if (r.ended === "lost") {
      next = { ...next, scareUntil: now + JUMP_SCARE_MS, costText: null };
      scareSound = true;
      continue;
    }
    if (r.wrongLock !== null) {
      next = {
        ...next,
        wrong: { letter: r.wrongLock, until: now + WRONG_FLASH_MS },
        flickerUntil: now + CANDLE_FLICKER_MS,
      };
      flicker = true;
      wrongSound = true;
    } else if (r.offBeat > 0 || r.missed > 0) {
      next = { ...next, flickerUntil: now + CANDLE_FLICKER_MS };
      flicker = true;
    }
    const text = costTextOf(r);
    if (text !== null) next = { ...next, costText: { text, until: now + COST_TEXT_MS } };
  }
  if (wrongSound) sounds.push("wrong");
  if (scareSound) sounds.push("scare");

  if (state !== null) {
    if (state.phase === "playing") {
      const reached = Math.floor((now - state.startedAt) / BEAT_INTERVAL_MS);
      if (reached > next.pulsedBeat) {
        heartPulse = true;
        beat = reached;
        sounds.push("heart");
        next = { ...next, pulsedBeat: reached };
      }
    }
  }
  return { fx: next, sounds, heartPulse, flicker, beat, resetPointer };
}

/** Move the drawn Pointer part of the way to the Rules' position. */
export function smoothToward(drawn: Vec, target: Vec): Vec {
  return {
    x: drawn.x + POINTER_SMOOTHING * (target.x - drawn.x),
    y: drawn.y + POINTER_SMOOTHING * (target.y - drawn.y),
  };
}

/** The Seat_Mode choice is offered only with 2 or 3 Human_Players. */
export function showSeatChoice(humans: number): boolean {
  return humans === 2 || humans === 3;
}

export const WON_TEXT_PREFIX = "You found the spirit: ";
export const LOST_TEXT = "The candle died";

/**
 * The end text line: the Won text while Won, the Lost text while Lost and the jump
 * scare is over (`now ≥ scareUntil`), and null at every other time (Requirements 9.4, 9.5).
 */
export function endText(phase: Phase, name: string, fx: Pick<Fx, "scareUntil">, now: Ms): string | null {
  if (phase === "won") return WON_TEXT_PREFIX + name;
  if (phase === "lost" && now >= fx.scareUntil) return LOST_TEXT;
  return null;
}

/** Play again shows in Won, and in Lost once the jump scare is over. */
export function playAgainShown(phase: Phase, fx: Fx, now: Ms): boolean {
  if (phase === "won") return true;
  if (phase === "lost") return now >= fx.scareUntil;
  return false;
}
