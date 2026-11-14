// Tap_Haptic: feedback for the player's own tap only. Never used for screen signals.

export const TAP_HAPTIC_MS = 20;

export type HapticDeps = {
  /** navigator.vibrate bound, or null when it is not a function. */
  vibrate: ((ms: number) => boolean) | null;
  /** Clicks the hidden switch label. */
  clickSwitch: () => void;
};

/** run() never throws (Requirement 8.4). */
export function createTapHaptic(deps: HapticDeps): { run(): void } {
  return {
    run() {
      try {
        if (typeof deps.vibrate === "function") deps.vibrate(TAP_HAPTIC_MS);
        else deps.clickSwitch();
      } catch {
        // A failing haptic must not break the tap.
      }
    },
  };
}

// Rendered but invisible. Not display:none, because the iOS switch trick needs a rendered element.
const HIDDEN_STYLE =
  "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;";

/** Adds a visually hidden <label><input type="checkbox" switch></label> to doc.body. */
export function mountSwitchHaptic(doc: Document): { clickSwitch(): void } {
  const label = doc.createElement("label");
  label.style.cssText = HIDDEN_STYLE;
  label.setAttribute("aria-hidden", "true");
  const input = doc.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.setAttribute("tabindex", "-1");
  label.append(input);
  doc.body.append(label);
  return {
    clickSwitch() {
      label.click();
    },
  };
}
