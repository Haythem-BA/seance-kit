// Phantom_Bot (pure): decides when a Phantom answers a Medium_Signal or a Beat_Cue.
// It is a function of the payloads it received, the time and the random values its
// caller passes in. It holds no timer, socket or DOM code and sends no State_Request.
import type { Phantom } from "../../../kit/phantoms/phantom.ts";
import type { Json, Ms } from "../../../kit/sync/messages.ts";
import { BOT_KEEPER, BOT_MEDIUM } from "../constants.ts";
import type { Role } from "../rules/rules.ts";
import { parseHostMsg } from "../rules/wire.ts";

export type BotAct = "shake" | "tap";
export type BotState = { roles: readonly Role[]; due: readonly { at: Ms; act: BotAct }[] };

export const NEW_BOT: BotState = { roles: [], due: [] };

type Behaviour = { delay: { min: Ms; max: Ms }; miss: number };

/** Adds one act unless `r1` is a miss draw. `r2` in [0, 1) picks the delay, uniform. */
function answer(s: BotState, b: Behaviour, act: BotAct, now: Ms, r1: number, r2: number): BotState {
  if (r1 < b.miss) return s;
  const at = now + b.delay.min + r2 * (b.delay.max - b.delay.min);
  return { roles: s.roles, due: [...s.due, { at, act }] };
}

export function botReceive(s: BotState, p: Json, now: Ms, r1: number, r2: number): BotState {
  const m = parseHostMsg(p);
  if (m === null) return s;
  switch (m.k) {
    case "roles":
      return { roles: m.r, due: s.due };
    case "phase":
      return { roles: s.roles, due: [] };
    case "signal":
      return s.roles.includes("medium") ? answer(s, BOT_MEDIUM, "shake", now, r1, r2) : s;
    case "beat":
      return s.roles.includes("keeper") ? answer(s, BOT_KEEPER, "tap", now, r1, r2) : s;
    default:
      return s;
  }
}

/** Returns and removes every entry with `at <= now`, in the order they were added. */
export function botDue(s: BotState, now: Ms): { state: BotState; acts: BotAct[] } {
  const acts: BotAct[] = [];
  const due: { at: Ms; act: BotAct }[] = [];
  for (const d of s.due) {
    if (d.at <= now) acts.push(d.act);
    else due.push(d);
  }
  return { state: { roles: s.roles, due }, acts };
}

export function createBotDriver(
  ph: Pick<Phantom, "privates" | "shake" | "tap">,
  random: () => number,
): { poll(now: Ms): void } {
  let bot = NEW_BOT;
  let read = 0;
  return {
    poll(now: Ms): void {
      const privates = ph.privates;
      while (read < privates.length) {
        const p = privates[read] as Json;
        read += 1;
        const r1 = random();
        const r2 = random();
        bot = botReceive(bot, p, now, r1, r2);
      }
      const d = botDue(bot, now);
      bot = d.state;
      for (const act of d.acts) {
        if (act === "shake") ph.shake();
        else ph.tap();
      }
    },
  };
}
