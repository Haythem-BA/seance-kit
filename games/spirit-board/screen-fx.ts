// What the Game_Screen shows and plays besides the Rules' state (pure).
// Reports and frame times go in; the sounds, the heart pulse and the pointer
// reset to do in this frame come out. It never reads `report.signal`,
// `report.offFlash` or `state.shake`: the Medium_Signal is secret to the Medium.
import type { Ms } from "../../kit/sync/messages.ts";
import { BEAT_INTERVAL_MS, POINTER_SMOOTHING } from "./constants.ts";
import type { Phase, Report, RoundState, Vec } from "./rules.ts";

export type Fx = {
  wrong: { letter: string; until: Ms } | null;
  flickerUntil: Ms;
  scareUntil: Ms;
  pulsedBeat: number; // the last Beat that got a heart pulse in the current Round
  pending: readonly Report[]; // reports waiting for the next frame
  // The `startedAt` of the Round the last frame saw. The design's Fx type has no
  // field for this, but "first frame of a new startedAt" needs one.
  roundAt: Ms | null;
};

export type FxFrame = {
  fx: Fx;
  sounds: ("heart" | "wrong" | "scare")[];
  heartPulse: boolean;
  resetPointer: boolean;
};

/** The Fx before any frame: no feedback running, no Round seen. */
export function initialFx(): Fx {
  return { wrong: null, flickerUntil: 0, scareUntil: 0, pulsedBeat: 0, pending: [], roundAt: null };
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
  let resetPointer = false;
  let next: Fx = { ...fx, pending: [] };

  if (state !== null) {
    if (state.startedAt !== fx.roundAt) {
      resetPointer = true;
      next = { ...next, roundAt: state.startedAt, pulsedBeat: 0 };
    }
    if (state.phase === "playing") {
      const beat = Math.floor((now - state.startedAt) / BEAT_INTERVAL_MS);
      if (beat > next.pulsedBeat) {
        heartPulse = true;
        sounds.push("heart");
        next = { ...next, pulsedBeat: beat };
      }
    }
  }
  return { fx: next, sounds, heartPulse, resetPointer };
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

/** Play again shows in Won, and in Lost once the jump scare is over. */
export function playAgainShown(phase: Phase, fx: Fx, now: Ms): boolean {
  if (phase === "won") return true;
  if (phase === "lost") return now >= fx.scareUntil;
  return false;
}
