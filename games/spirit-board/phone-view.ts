// Which Phone_View the Game_Phone shows (pure). One step per Phone_Link event.
import type { Json } from "../../kit/sync/messages.ts";
import type { Role } from "./rules.ts";
import { parseHostMsg } from "./wire.ts";
import type { WireClue } from "./wire.ts";

export type PhoneView =
  | { v: "waiting" }
  | { v: "roles"; roles: readonly Role[]; clues: readonly WireClue[] }
  | { v: "watch" }
  | { v: "end"; res: "won" | "lost"; name: string };
export type PhoneStep = {
  view: PhoneView;
  rebuild: boolean;
  signal: boolean;
  pulse: boolean;
  cluesChanged: boolean;
};
export type PhoneEvent = { e: "joined" } | { e: "private" | "broadcast"; p: Json };

function step(view: PhoneView, flags: Partial<Omit<PhoneStep, "view">> = {}): PhoneStep {
  return { view, rebuild: false, signal: false, pulse: false, cluesChanged: false, ...flags };
}

export function nextPhoneView(view: PhoneView, ev: PhoneEvent): PhoneStep {
  if (ev.e === "joined") return step({ v: "waiting" }, { rebuild: true });
  const msg = parseHostMsg(ev.p);
  if (msg === null) return step(view);
  const isPrivate = ev.e === "private";
  switch (msg.k) {
    case "phase":
      // The Phase reaches every phone, so a broadcast counts too.
      return msg.ph === "lobby"
        ? step({ v: "waiting" }, { rebuild: true })
        : step({ v: "end", res: msg.ph, name: msg.name }, { rebuild: true });
    case "roles":
      // Clues belong to the Seer only: a roles message without the Seer keeps none, even if it carries `c`.
      return isPrivate
        ? step({ v: "roles", roles: msg.r, clues: msg.r.includes("seer") ? (msg.c ?? []) : [] }, { rebuild: true })
        : step(view);
    case "watch":
      return isPrivate ? step({ v: "watch" }, { rebuild: true }) : step(view);
    case "clues":
      return isPrivate && view.v === "roles" && view.roles.includes("seer")
        ? step({ v: "roles", roles: view.roles, clues: msg.c }, { cluesChanged: true })
        : step(view);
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
