// Flash: the visual half of a Signal. Never relies on haptics.
import type { Cancel, Ms } from "../sync/messages.ts";

export const FLASH_MS = 300;
export const FLASH_COLOUR = "#c8ffd8";

export type Timer = (ms: Ms, fn: () => void) => Cancel;
export type FlashView = { show(): void; hide(): void };

/**
 * show() lights the view and (re)arms one hide timer, so a second signal during a Flash
 * keeps it lit with no gap until FLASH_MS after the latest signal (Requirements 7.3, 7.7).
 */
export function createFlash(view: FlashView, setTimer: Timer): { show(): void; dispose(): void } {
  let cancel: Cancel | null = null;
  return {
    show() {
      view.show();
      cancel?.();
      cancel = setTimer(FLASH_MS, () => {
        cancel = null;
        view.hide();
      });
    },
    dispose() {
      cancel?.();
      cancel = null;
    },
  };
}

/** One fixed full-page layer above the away overlay (z-index 1000). Shown through style.display. */
export function mountFlash(doc: Document): { element: HTMLElement; view: FlashView } {
  const element = doc.createElement("div");
  element.className = "signal-flash";
  element.setAttribute("aria-hidden", "true");
  element.style.cssText =
    `position:fixed;inset:0;z-index:1001;pointer-events:none;background:var(--signal-flash-bg, ${FLASH_COLOUR});display:none`;
  return {
    element,
    view: {
      show() {
        element.style.display = "block";
      },
      hide() {
        element.style.display = "none";
      },
    },
  };
}
