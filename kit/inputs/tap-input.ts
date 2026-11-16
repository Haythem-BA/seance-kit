// Tap_Input: the "Heartbeat" button. Every tap sends one Tap_Event and gives feedback.
// Non-pure: it gets the Document as an argument and touches no global.
import type { TapFeedback } from "../outputs/tap-feedback.ts";
import { tapEvent } from "./events.ts";
import type { TapEvent } from "./events.ts";
import type { SoundSpec } from "../outputs/sounds.ts";

export type TapInputDeps = {
  sendEvent: (p: TapEvent) => "sent" | "not sent";
  feedback: Pick<TapFeedback, "controllerTap">;
  /** The game's Tap_Sound. Omitted: the kit default. */
  sound?: SoundSpec;
};

/** Returns the click handler body. Keeps no state: no debounce, no queue, no retry. */
export function createTapInput(deps: TapInputDeps): { tap(): void } {
  const { sendEvent, feedback, sound } = deps;
  return {
    tap() {
      try {
        sendEvent(tapEvent());
      } catch {
        // A failing link must not skip the feedback.
      }
      try {
        feedback.controllerTap(true, sound);
      } catch {
        // Feedback errors are not the player's problem.
      }
    },
  };
}

/** Builds the Heartbeat button. It is never disabled. */
export function mountTapInput(doc: Document, deps: TapInputDeps): { element: HTMLButtonElement } {
  const element = doc.createElement("button");
  element.type = "button";
  element.className = "tap-button";
  element.textContent = "Heartbeat";
  element.style.cssText = "touch-action:manipulation;min-height:64px;";
  const input = createTapInput(deps);
  element.addEventListener("click", () => input.tap());
  return { element };
}
