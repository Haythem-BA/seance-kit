export const SCREEN_AWAY_TEXT = "The screen is away. Waiting for it to come back\u2026";

export type AwayOverlay = {
  readonly element: HTMLElement;
  setAway(away: boolean): void;
};

/**
 * Full-page layer that swallows taps while the screen is away (Req 11.9, 11.12).
 * Visibility is set through `style.display` only, never `hidden`, because an inline
 * `display:flex` would override the `hidden` attribute.
 */
export function createAwayOverlay(doc: Document): AwayOverlay {
  const overlay = doc.createElement("div");
  overlay.className = "screen-away-overlay";
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:1000;align-items:center;justify-content:center;" +
    "background:var(--away-bg, rgba(0,0,0,0.85));color:var(--away-fg, #fff);text-align:center;padding:1rem;touch-action:none;display:none";
  const text = doc.createElement("p");
  text.textContent = SCREEN_AWAY_TEXT;
  overlay.append(text);
  for (const type of ["pointerdown", "click"]) {
    overlay.addEventListener(type, (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
  }
  return {
    element: overlay,
    setAway(away) {
      overlay.style.display = away ? "flex" : "none";
    },
  };
}
