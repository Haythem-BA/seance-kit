// The shared phone look of the kit: tokens and one CSS builder. Each game passes its own colours,
// so the game keeps its colour source. Imports nothing.
//
// Requirements: 1.1 (tokens, type, disabled opacity and builder), 1.2 (no imports), 1.3 (every
// colour and font from the arguments), 1.4 (no url, import, media, motion), 1.5 (no colour except
// the passed values and transparent), 1.6 (the six custom properties on :root).

/** The phone tokens of the kit (the front page and the Spirit Board theme values). */
export const PHONE_KIT_COLOURS = {
  night: "#1b1038", nightHigh: "#2d1a5c", tile: "#2a1d4f", tileFoot: "#221640",
  tileLine: "#ffffff14", pillLine: "#ffffff30", shadow: "#00000066",
  pumpkin: "#ff8a2a", pumpkinDark: "#d9621a", ink: "#2a1300", slime: "#8cf06a",
  ghostWhite: "#f4f0ff", ghostDim: "#c9bfe8", moon: "#f3d98a", dangerText: "#ff9d8f",
  awayBg: "#1b1038e6", muteBg: "#221640ee", sheetDim: "#0a0618b3", star: "#ffffff99",
} as const;

/** One CSS colour string for each key of `PHONE_KIT_COLOURS`. */
export type PhoneKitColours = { readonly [K in keyof typeof PHONE_KIT_COLOURS]: string };

/** The opacity of a disabled button. */
export const PHONE_KIT_DISABLED_OPACITY = 0.45;

/** The shared phone CSS. Every colour comes from `c`, the font from `fontStack`. */
export function phoneKitCss(c: PhoneKitColours, fontStack: string): string {
  return `html, body { margin: 0; min-height: 100%; }
body, body * { box-sizing: border-box; }
body {
  background: ${c.night};
  color: ${c.ghostWhite};
  font-family: ${fontStack};
  font-size: 18px;
  line-height: 1.35;
}
body::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background-image:
    radial-gradient(2px 2px at 12% 6%, ${c.star} 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 30% 3%, ${c.star} 50%, transparent 51%),
    radial-gradient(2px 2px at 55% 8%, ${c.star} 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 72% 14%, ${c.star} 50%, transparent 51%),
    radial-gradient(2px 2px at 90% 5%, ${c.star} 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 44% 17%, ${c.star} 50%, transparent 51%),
    linear-gradient(180deg, ${c.nightHigh} 0%, ${c.night} 62%);
}
[hidden] { display: none !important; }
h1, h2, h3 {
  margin: 0;
  font-family: ${fontStack};
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: 0;
  text-transform: none;
  color: ${c.ghostWhite};
}
p { margin: 0; }
#app {
  position: relative;
  min-height: 100svh;
  padding: max(16px, env(safe-area-inset-top)) 0 64px;
  overflow-wrap: anywhere;
}
#app > section {
  width: 100%;
  max-width: 390px;
  margin: 0 auto;
  padding: 24px 20px;
}
button {
  width: 100%;
  min-height: 56px;
  padding: 0 20px;
  border: 2px solid ${c.pillLine};
  border-radius: 18px;
  background: ${c.tileFoot};
  color: ${c.ghostWhite};
  font-family: ${fontStack};
  font-size: 19px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0;
  text-transform: none;
  box-shadow: none;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}
#app > section > button, .join-form button, button.pk-main {
  min-height: 64px;
  border: none;
  border-radius: 20px;
  background: ${c.pumpkin};
  color: ${c.ink};
  font-size: 24px;
  font-weight: 700;
  box-shadow: 0 6px 0 ${c.pumpkinDark};
}
button:disabled { opacity: ${PHONE_KIT_DISABLED_OPACITY}; }
button:focus-visible, input:focus-visible { outline: 3px solid ${c.slime}; outline-offset: 2px; }
#app > section.start-view, #app > section:has(> .ready-steps) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 14px;
  min-height: calc(100svh - 80px);
}
.ready-steps { color: ${c.ghostWhite}; }
#app > section:has(> .ready-steps) > button { margin-top: 10px; }
.join-form { display: flex; flex-direction: column; gap: 0; width: 100%; text-align: left; }
.join-form label {
  display: block;
  margin: 0 0 14px;
  font-family: ${fontStack};
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  letter-spacing: 0;
  text-transform: none;
  color: ${c.ghostDim};
}
.join-form input {
  display: block;
  width: 100%;
  height: 60px;
  min-height: 0;
  margin: 6px 0 0;
  padding: 0 18px;
  border: 3px solid ${c.ghostWhite};
  border-radius: 16px;
  background: ${c.ghostWhite};
  color: ${c.ink};
  font-family: ${fontStack};
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 0;
  text-align: left;
  box-shadow: none;
  -webkit-appearance: none;
  appearance: none;
}
.join-form input[name="room"] { letter-spacing: 0.12em; text-transform: uppercase; }
.join-form button { margin-top: 6px; }
.join-message { min-height: 1.4em; margin-top: 14px; }
.join-message p { margin: 0 0 2px; font-size: 16px; font-weight: 600; line-height: 1.35; color: ${c.dangerText}; }
#app > section:has(> p:only-child), #app > section:has(> p:first-child + button:last-child) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 20px;
  min-height: calc(100svh - 80px);
  text-align: center;
}
#app > section:has(> p:only-child) > p, #app > section:has(> p:first-child + button:last-child) > p { font-size: 22px; font-weight: 600; color: ${c.ghostWhite}; }
.upright-note { margin: 0; padding: 8px 12px; font-size: 15px; font-weight: 600; color: ${c.moon}; text-align: center; }
.screen-away-overlay { font-family: ${fontStack}; font-size: 20px; font-weight: 600; line-height: 1.35; }
.grants { position: fixed; bottom: 4px; left: 0; right: 0; font-size: 11px; opacity: 0.5; text-align: center; }
:root {
  --away-bg: ${c.awayBg};
  --away-fg: ${c.ghostWhite};
  --mute-bg: ${c.muteBg};
  --mute-fg: ${c.ghostWhite};
  --mute-line: ${c.pillLine};
  --mute-radius: 999px;
}`;
}
