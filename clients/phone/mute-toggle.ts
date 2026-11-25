import type { Mute } from "../../kit/outputs/mute.ts";

export const SOUND_ON_TEXT = "Sound on";
export const SOUND_OFF_TEXT = "Sound off";

export type MuteToggle = {
  readonly element: HTMLButtonElement;
  /** Removes the button from the page and stops following the Mute state. */
  dispose(): void;
};

/** The label for a Muted state: "Sound off" while muted, "Sound on" otherwise. */
export function muteLabel(muted: boolean): string {
  return muted ? SOUND_OFF_TEXT : SOUND_ON_TEXT;
}

// Fixed at the bottom right inside the safe area. Above the page, below the flash (1001).
export const TOGGLE_CSS =
  "position:fixed;" +
  "right:max(8px, env(safe-area-inset-right));" +
  "bottom:max(8px, env(safe-area-inset-bottom));" +
  "width:auto;left:auto;margin:0;min-width:44px;min-height:44px;padding:0 14px;" +
  "font-size:16px;white-space:nowrap;z-index:20;" +
  "background:var(--mute-bg, rgba(7,6,10,0.85));color:var(--mute-fg, #eadfc4);" +
  "border:1px solid var(--mute-line, #a8833f);border-radius:var(--mute-radius, 6px);";

/**
 * Creates the Mute_Toggle button without attaching it. The label and aria-pressed
 * follow the Mute state. A click flips the state.
 */
export function createMuteToggle(doc: Document, mute: Mute): MuteToggle {
  const button = doc.createElement("button");
  button.type = "button";
  button.style.cssText = TOGGLE_CSS;

  const render = (muted: boolean): void => {
    button.textContent = muteLabel(muted);
    button.setAttribute("aria-pressed", muted ? "true" : "false");
  };
  render(mute.isMuted());

  const onClick = (): void => {
    mute.toggle();
  };
  button.addEventListener("click", onClick);
  // A press on the toggle must not count as a game tap (Ghost Run counts page taps as jumps).
  const stop = (e: Event): void => e.stopPropagation();
  button.addEventListener("pointerdown", stop);
  const unsubscribe = mute.onChange(render);

  return {
    element: button,
    dispose() {
      unsubscribe();
      button.removeEventListener("click", onClick);
      button.removeEventListener("pointerdown", stop);
      button.remove();
    },
  };
}

/** Creates the Mute_Toggle and attaches it to document.body. The shell calls this after the Start_Tap. */
export function mountMuteToggle(doc: Document, mute: Mute): MuteToggle {
  const toggle = createMuteToggle(doc, mute);
  doc.body.append(toggle.element);
  return toggle;
}
