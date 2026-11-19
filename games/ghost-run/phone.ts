// Ghost Run Game_Phone stub. It shows text and coloured boxes only, and creates no <canvas>.
// It starts the flick input with the shake grant, so nothing is sent before the page's
// "Touch to start" tap (the shell calls mountGhostRunPhone only after that tap).
// Snag feedback is one signal() call, which plays a sound and shows a flash. It never vibrates.

import { mountFlickInput } from "../../kit/inputs/flick-input.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import type { SoundSpec } from "../../kit/outputs/sounds.ts";
import type { Json, Ms } from "../../kit/sync/messages.ts";
import type { LinkEvent, PhoneLink } from "../../kit/sync/phone-link.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectPhoneStyle } from "./look/phone-style.ts";

// One fixed colour per ghost index. They are distinct and are not theme colours.
export const GHOST_COLOURS: readonly string[] = ["#e4572e", "#29b6f6", "#9ccc65", "#ffca28"];

/**
 * Prepares the Ghost Run phone page once, before the Phone_Shell starts: loads the fonts and adds
 * the Phone_Style. The page entry calls it, so the start and join views are styled too.
 */
export function preparePhonePage(doc: Document): void {
  // ensureFonts never rejects. A failed font load keeps the fallback stacks.
  void ensureFonts(doc);
  injectPhoneStyle(doc);
}

export type GhostRunPhoneParts = {
  doc: Document;
  win: Window;
  link: Pick<PhoneLink, "on" | "setInput">;
  view: HTMLElement; // the shell's joined section
  grants: { shake: Grant }; // from the page's one Start_Tap
  signal: (sound?: SoundSpec) => void; // shell: Signal_Output (sound and flash, no haptics)
  now: () => Ms;
  setTimer: Timer;
};

function fieldsOf(p: Json): Record<string, Json> | null {
  return typeof p === "object" && p !== null && !Array.isArray(p) ? p : null;
}

export function mountGhostRunPhone(parts: GhostRunPhoneParts): { dispose(): void } {
  const { doc, link, view, signal } = parts;

  const flick = mountFlickInput(doc, parts.win, {
    grant: parts.grants.shake,
    now: parts.now,
    setTimer: parts.setTimer,
    setInput: (v) => link.setInput(v),
  });

  const status = doc.createElement("p");
  const box = doc.createElement("div");
  box.className = "ghost-box";
  view.replaceChildren(status, box);

  const showBox = (ghost: number): void => {
    const colour = GHOST_COLOURS[ghost];
    box.textContent = String(ghost);
    if (colour !== undefined) box.style.backgroundColor = colour;
  };

  function onMessage(p: Json): void {
    const f = fieldsOf(p);
    if (f === null) return;
    switch (f.k) {
      case "ghost-index": {
        const ghost = typeof f.ghost === "number" ? f.ghost : -1;
        status.textContent = `You are ghost ${String(ghost)}.`;
        showBox(ghost);
        return;
      }
      case "snag":
        status.textContent = "Snag!";
        signal();
        return;
      case "watch":
        status.textContent = "You are watching this round.";
        return;
      case "round-end":
        status.textContent = `Round over: ${String(f.outcome)}`;
        return;
      case "phase":
        if (f.ph === "lobby") status.textContent = "Waiting for the next round.";
        return;
      default:
        return;
    }
  }

  const cancel = link.on((ev: LinkEvent) => {
    // Game messages come as private (one Phone) or broadcast (all Phones).
    if (ev.e === "private" || ev.e === "broadcast") onMessage(ev.p);
  });

  return {
    dispose() {
      cancel();
      flick.stop();
      view.replaceChildren();
    },
  };
}
