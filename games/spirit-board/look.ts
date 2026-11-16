// The look of both Spirit Board pages: the background colour and the CSS text.
// Each page module injects PAGE_CSS as one <style> element. The pages load no
// other stylesheet (the kit demo pages' styles are not used).
import { BEAT_INTERVAL_MS, CLUE_BLINK_MS } from "./constants.ts";
import * as M from "./motion.ts";
import { THEME } from "./theme.ts";

/** Page background. Relative luminance about 0.002 (limit 0.05). */
export const BACKGROUND = THEME.colours.room;

/** `"Primary", fallback fonts, generic family`, built from THEME.fonts. */
export function fontStack(primary: string): string {
  return [`"${primary}"`, ...THEME.fonts.fallback, THEME.fonts.generic].join(", ");
}

const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * Every CSS custom property the page styles use: Theme colours (`--c-<name>`), the two font
 * stacks, the Motion_Values that CSS needs (`--m-<name>`, with units) and the kit hooks.
 */
export function themeVars(): Readonly<Record<string, string>> {
  const vars: Record<string, string> = {};
  for (const [name, value] of Object.entries(THEME.colours)) vars[`--c-${kebab(name)}`] = value;
  vars["--f-body"] = fontStack(THEME.fonts.body);
  vars["--f-caps"] = fontStack(THEME.fonts.caps);
  vars["--m-qr-turn"] = `${M.QR_CARD_TURN_DEG}deg`;
  vars["--m-clue-turn"] = `${M.CLUE_CARD_TURN_DEG}deg`;
  vars["--m-clue-blink-fade"] = `${M.CLUE_BLINK_FADE_MS}ms`;
  vars["--m-clue-blink-brightness"] = `${M.CLUE_BLINK_BRIGHTNESS}`;
  vars["--m-heart-peak"] = `${M.HEART_PEAK_SCALE_CALM}`;
  vars["--m-heart-resting-glow"] = `${M.HEART_RESTING_GLOW}`;
  vars["--m-heart-peak-glow"] = `${M.HEART_RESTING_GLOW * (1 + M.HEART_PEAK_GLOW_CALM_PCT / 100)}`;
  vars["--m-pulse-ms"] = `${M.PULSE_SHARE_OF_BEAT * BEAT_INTERVAL_MS}ms`;
  vars["--m-fake-tell-loop"] = `${M.FAKE_TELL_LOOP_MS}ms`;
  vars["--m-fake-tell-flick"] = `${M.FAKE_TELL_FLICK_MS}ms`;
  vars["--m-flame-outer-loop"] = `${M.FLAME_OUTER_LOOP_CALM_MS}ms`;
  vars["--m-flame-middle-loop"] = `${M.FLAME_MIDDLE_LOOP_CALM_MS}ms`;
  vars["--m-flame-core-loop"] = `${M.FLAME_CORE_LOOP_CALM_MS}ms`;
  vars["--m-flame-sway"] = `${M.FLAME_SWAY_CALM_DEG}deg`;
  vars["--m-flame-sway-loop"] = `${M.FLAME_SWAY_LOOP_CALM_MS}ms`;
  vars["--m-glow-loop"] = `${M.GLOW_LOOP_CALM_MS}ms`;
  vars["--m-disabled"] = `${M.DISABLED_OPACITY}`;
  vars["--signal-flash-bg"] = THEME.colours.glassLit;
  vars["--away-bg"] = THEME.colours.overlayBg;
  vars["--away-fg"] = THEME.colours.overlayText;
  return vars;
}

/** CSS of the Game_Screen page. Colours, fonts, times, angles, scales and opacities are `var(--…)` only. */
export const SCREEN_CSS = `[hidden] { display: none !important; }
html, body {
  margin: 0;
  min-height: 100%;
  background: var(--c-room);
  color: var(--c-cream);
  font-family: var(--f-body);
}
#app {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 16px;
  position: relative; /* its own stacking context: the scene canvas sits under the DOM, above the page background */
  z-index: 0;
}
h1 {
  margin: 0 0 8px;
  font-family: var(--f-caps);
  font-weight: normal;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--c-gold);
}
p {
  line-height: 1.4;
}
button, input, select {
  box-sizing: border-box;
  min-height: 48px;
  padding: 8px 20px;
  border: 1px solid var(--c-control-border);
  border-radius: 8px;
  background: var(--c-control-fill);
  color: var(--c-cream);
  font: inherit;
  font-size: 1.1rem;
  letter-spacing: 0.05em;
  box-shadow: none;
}
button:focus-visible, input:focus-visible, select:focus-visible {
  outline: 2px solid var(--c-gold-bright);
  outline-offset: 2px;
}
button:disabled, input:disabled, select:disabled {
  opacity: var(--m-disabled);
  box-shadow: none;
}
/* Lobby_Screen (lobby-view.ts). --option-row-h is a size, not a Theme value. */
:root {
  --option-row-h: 48px;
}
.lobby {
  box-sizing: border-box;
  height: calc(100vh - 32px);
  gap: 32px;
  align-items: start;
}
.lobby-left, .lobby-middle, .lobby-right {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.title {
  font-size: 2.6rem;
  text-shadow: 0 0 18px var(--c-gold);
}
.task {
  margin: 0;
  font-style: italic;
  color: var(--c-cream);
}
.join-url {
  margin: 0;
  font-size: 0.85rem;
  color: var(--c-muted);
}
.warnings, .status-line {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.status-text {
  color: var(--c-cream);
}
.retry {
  padding: 4px 14px;
}
.status-line {
  flex-direction: row;
  align-items: center;
  gap: 12px;
}
.warning, .server-full, .join-failed {
  margin: 0;
  color: var(--c-danger);
}
.qr-card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: fit-content;
  max-width: 100%;
  padding: 14px 18px;
  border-radius: 6px;
  background: var(--c-paper);
  color: var(--c-paper-ink);
  box-shadow: 0 6px 18px var(--c-wood-edge);
}
.qr-card p {
  margin: 0;
  line-height: 1.2;
}
.qr-scan {
  font-family: var(--f-caps);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.qr-canvas {
  display: block;
}
.qr-label {
  font-size: 0.8rem;
}
.qr-code {
  font-size: 2rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.seat-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  width: 100%;
}
.seat-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px solid var(--c-brass);
}
.seat-slot {
  color: var(--c-gold);
}
.seat-name {
  min-width: 0;
  color: var(--c-cream);
}
.seat-name.empty {
  font-style: italic;
  color: var(--c-grey-italic);
}
.phantom-mark, .seat-status {
  font-size: 0.8rem;
  color: var(--c-muted);
}
.seat-candle {
  position: relative;
  flex: none;
  align-self: flex-end;
  box-sizing: border-box;
  width: 10px;
  height: 22px;
  margin-top: 12px;
  border-radius: 4px 4px 1px 1px;
  background: var(--c-cream);
}
.seat-candle::before {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 100%;
  width: 6px;
  height: 11px;
  margin-left: -3px;
  border-radius: 50% 50% 50% 50% / 65% 65% 35% 35%;
  background: var(--c-flame-middle);
  box-shadow: 0 0 8px 2px var(--c-glow);
}
.seat-candle.lit {
  background: var(--c-cream-bright);
}
.seat-candle.dim {
  opacity: var(--m-disabled);
}
.seat-candle.dim::before {
  box-shadow: none;
}
.seat-candle.out {
  background: var(--c-grey-italic);
}
.seat-candle.out::before {
  width: 2px;
  height: 4px;
  margin-left: -1px;
  border-radius: 0;
  background: var(--c-dark-letter);
  box-shadow: none;
}
.reserved-row {
  flex: none;
}
.option-row {
  display: flex;
  flex-direction: row;
  gap: 10px;
  align-items: center;
}
button.option[aria-pressed="true"] {
  border-color: var(--c-gold-bright);
  background: var(--c-wood);
  color: var(--c-cream-bright);
}
.start {
  font-family: var(--f-caps);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  box-shadow: 0 0 14px var(--c-gold);
}
.start:disabled {
  box-shadow: none;
}
/* The scene canvas: the whole window, under the DOM */
canvas.board {
  display: block;
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  z-index: -1;
}

/* Jump scare: a canvas over the whole page, above everything else */
canvas.scare {
  position: fixed;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  z-index: 100;
  background: var(--c-scare-bg);
}
canvas.scare[hidden] {
  display: none;
}
`;

/** The serif font stack of every text on both pages and on the canvas. */
export const FONT_STACK = '"Palatino Linotype", Palatino, Georgia, "Times New Roman", serif';

/** Class of a Fake_Clue's text on the Seer's phone: the Fake_Tell. */
export const FAKE_TELL_CLASS = "fake-tell";
/** Class on the whole Clue list while a Clue_Blink runs. Not the Fake_Tell: other class, other element, other effect. */
export const CLUE_BLINK_CLASS = "clue-blink";
/** Class added to the heart button for HEART_PULSE_MS after a Beat_Cue. */
export const HEART_PULSE_CLASS = "heart-pulse";
/** How long the phone keeps HEART_PULSE_CLASS. Shorter than the Beat interval. */
export const HEART_PULSE_MS = 250;

export const PAGE_CSS = `
[hidden] { display: none !important; }
html, body {
  margin: 0;
  min-height: 100%;
  background: ${BACKGROUND};
  color: #eadfc4;
  font-family: ${FONT_STACK};
}
#app {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 16px;
}
h1 {
  margin: 0 0 8px;
  font-weight: normal;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #d9b86a;
  text-shadow: 0 0 14px rgba(217, 184, 106, 0.35);
}
p {
  line-height: 1.4;
}
button {
  min-height: 48px;
  padding: 8px 20px;
  border: 1px solid #a8925a;
  border-radius: 8px;
  background: linear-gradient(#2a2119, #161110);
  color: #eadfc4;
  font: inherit;
  font-size: 1.1rem;
  letter-spacing: 0.05em;
}
button:disabled {
  opacity: 0.45;
}
canvas.board {
  display: block;
  width: 100%;
  height: 70vh;
  background: ${BACKGROUND};
}

/* Jump scare: a canvas over the whole page, above everything else */
canvas.scare {
  position: fixed;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  z-index: 100;
  background: #000;
}
canvas.scare[hidden] {
  display: none;
}

/* Phone: one block per held Role */
.role-block {
  margin: 0 0 20px;
  padding: 14px;
  border: 1px solid #5a4a32;
  border-radius: 12px;
  background: linear-gradient(#17110e, #0e0a0a);
  box-shadow: inset 0 0 0 3px #0e0a0a, inset 0 0 0 4px #3a2f22;
}
.role-block h2 {
  margin: 0 0 6px;
  font-size: 1.2rem;
  font-weight: normal;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #d9b86a;
}
.letter-line {
  margin: 8px 0 0;
  color: #a89c82;
  font-size: 0.95rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.clue-list {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 1.4rem;
}
.clue-list li {
  margin: 6px 0;
  padding: 6px 10px;
  border-left: 3px solid #8a6a2a;
  background: rgba(217, 184, 106, 0.06);
  color: #f2e8cc;
}

/* Fake_Tell: only Fake_Clues flicker, like a bad candle, with a cold violet edge. The text stays readable (opacity 0.4 or more). */
.${FAKE_TELL_CLASS} {
  animation: fake-tell-flicker 0.9s steps(1, end) infinite;
}
@keyframes fake-tell-flicker {
  0% { opacity: 1; text-shadow: none; }
  20% { opacity: 0.4; text-shadow: 2px 0 #7a5cff; }
  35% { opacity: 1; text-shadow: -1px 0 #7a5cff; }
  60% { opacity: 0.55; text-shadow: 2px 0 #7a5cff; }
  75% { opacity: 1; text-shadow: none; }
}

/* Clue_Blink: one brightening of the whole Clue list for ${CLUE_BLINK_MS} ms; the text only gets brighter */
.${CLUE_BLINK_CLASS} {
  animation: clue-blink-flash ${CLUE_BLINK_MS}ms ease-in-out 1;
}
@keyframes clue-blink-flash {
  0% { filter: brightness(1); }
  50% { filter: brightness(1.8); }
  100% { filter: brightness(1); }
}
/* Heart button: a round blood-red button; scale 1.25 and brighter for ${HEART_PULSE_MS} ms */
.heart-button {
  display: block;
  width: 9rem;
  height: 9rem;
  margin: 12px auto;
  border: 2px solid #c8506a;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 38%, #c8284a, #7a1028 70%, #4a0a18);
  color: #ffe9ee;
  box-shadow: 0 0 10px rgba(160, 24, 48, 0.45);
  transition: transform 100ms ease-out, filter 100ms ease-out, box-shadow 100ms ease-out;
}
.heart-button.${HEART_PULSE_CLASS} {
  transform: scale(1.25);
  filter: brightness(1.6);
  box-shadow: 0 0 28px rgba(255, 90, 120, 0.8);
}
`;
