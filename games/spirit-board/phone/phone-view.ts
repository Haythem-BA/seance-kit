// Which Phone_View the Game_Phone shows (pure). One step per Phone_Link event.
import type { Json } from "../../../kit/sync/messages.ts";
import type { Role } from "../rules/rules.ts";
import { parseHostMsg } from "../rules/wire.ts";
import type { WireClue } from "../rules/wire.ts";

/** The Seer's shown Clue_Set with its Letter_Number. */
export type SeerSet = { n: number; m: number; clues: readonly WireClue[] };
export type PhoneView =
  | { v: "waiting" }
  | { v: "roles"; roles: readonly Role[]; seer: SeerSet | null } // seer: the shown Clue_Set, only while roles holds "seer"
  | { v: "watch" }
  | { v: "end"; res: "won" | "lost"; name: string };
export type PhoneStep = {
  view: PhoneView;
  rebuild: boolean;
  signal: boolean;
  pulse: boolean;
  blink: boolean;
  sting: boolean;
  whisper: boolean;
  scareBuzz: boolean; // true only for a Lost Phase that reaches a Role_View or the Watcher_View (21.7)
  win: boolean; // true for a Won Phase (4.1)
  intensity: number | null; // 0 to 1, from a Guide's `i` twentieths
};
export type PhoneEvent = { e: "joined" } | { e: "private" | "broadcast"; p: Json };

function step(view: PhoneView, flags: Partial<Omit<PhoneStep, "view">> = {}): PhoneStep {
  return { view, rebuild: false, signal: false, pulse: false, blink: false, sting: false, whisper: false, scareBuzz: false, win: false, intensity: null, ...flags };
}

/** True when the received Clue_Set is not the shown one: nothing shown, another `n` or `m`, or another list (by value). */
export function clueSetsDiffer(shown: SeerSet | null, received: SeerSet): boolean {
  if (shown === null) return true;
  if (shown.n !== received.n || shown.m !== received.m) return true;
  if (shown.clues.length !== received.clues.length) return true;
  return shown.clues.some((c, i) => {
    const r = received.clues[i] as WireClue;
    return c.t !== r.t || (c.f === 1) !== (r.f === 1);
  });
}

/** True when `received` holds a Fake_Clue whose text is not a Fake_Clue text of `shown` (Requirement 20.3). */
export function newFakeClue(shown: SeerSet | null, received: SeerSet): boolean {
  const old = new Set((shown?.clues ?? []).filter((c) => c.f === 1).map((c) => c.t));
  return received.clues.some((c) => c.f === 1 && !old.has(c.t));
}

function shownSet(view: PhoneView): SeerSet | null {
  return view.v === "roles" && view.roles.includes("seer") ? view.seer : null;
}

function sameRoles(a: readonly Role[], b: readonly Role[]): boolean {
  return a.length === b.length && a.every((r, i) => r === b[i]);
}

export function nextPhoneView(view: PhoneView, ev: PhoneEvent): PhoneStep {
  if (ev.e === "joined") return step({ v: "waiting" }, { rebuild: true });
  const msg = parseHostMsg(ev.p);
  if (msg === null) return step(view);
  const isPrivate = ev.e === "private";
  switch (msg.k) {
    case "phase": {
      // The Phase reaches every phone, so a broadcast counts too.
      if (msg.ph === "lobby") return step({ v: "waiting" }, { rebuild: true });
      // The Scare_Buzz needs a Lost that reaches a Role_View or the Watcher_View; a Waiting_View or End_View gets none.
      const scareBuzz = msg.ph === "lost" && (view.v === "roles" || view.v === "watch");
      return step({ v: "end", res: msg.ph, name: msg.name }, { rebuild: true, scareBuzz, win: msg.ph === "won" });
    }
    case "roles": {
      if (!isPrivate) return step(view);
      // A Clue_Set belongs to the Seer only: without the Seer Role none is kept.
      const received: SeerSet | null =
        msg.r.includes("seer") && msg.c !== undefined && msg.n !== undefined && msg.m !== undefined
          ? { n: msg.n, m: msg.m, clues: msg.c }
          : null;
      const blink = received !== null && clueSetsDiffer(shownSet(view), received);
      const whisper = received !== null && newFakeClue(shownSet(view), received);
      const intensity = msg.i === undefined ? null : msg.i / 20;
      const next: PhoneView = { v: "roles", roles: msg.r, seer: received };
      // The same Roles again (State_Request reply): keep the inputs and the page, no rebuild.
      if (view.v === "roles" && sameRoles(view.roles, msg.r)) return step(next, { blink, whisper, intensity });
      return step(next, { rebuild: true, blink, whisper, intensity });
    }
    case "watch":
      return isPrivate ? step({ v: "watch" }, { rebuild: true }) : step(view);
    case "clues": {
      if (!isPrivate || view.v !== "roles" || !view.roles.includes("seer")) return step(view);
      const received: SeerSet = { n: msg.n, m: msg.m, clues: msg.c };
      return clueSetsDiffer(view.seer, received)
        ? step({ v: "roles", roles: view.roles, seer: received }, { blink: true, whisper: newFakeClue(view.seer, received) })
        : step(view);
    }
    case "wrong":
      return !isPrivate && (view.v === "roles" || view.v === "watch") ? step(view, { sting: true }) : step(view);
    case "intensity":
      return isPrivate ? step(view, { intensity: msg.i / 20 }) : step(view);
    case "signal":
      return isPrivate && view.v === "roles" && view.roles.includes("medium")
        ? step(view, { signal: true })
        : step(view);
    case "beat":
      return isPrivate && view.v === "roles" && view.roles.includes("keeper")
        ? step(view, { pulse: true })
        : step(view);
  }
}
