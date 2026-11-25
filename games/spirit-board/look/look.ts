// The look of both Spirit Board pages: the background colour and the CSS text.
// Each page module injects its CSS (SCREEN_CSS, PHONE_CSS) as one <style> element. The pages load no
// other stylesheet (the kit demo pages' styles are not used).
import { BEAT_INTERVAL_MS } from "../constants.ts";
import * as M from "./motion.ts";
import { THEME } from "../theme.ts";

/** Page background. Relative luminance about 0.002 (limit 0.05). */
export const BACKGROUND = THEME.colours.room;

/** `"Primary", fallback fonts, generic family`, built from THEME.fonts. */
export function fontStack(primary: string): string {
  return [`"${primary}"`, ...THEME.fonts.fallback, THEME.fonts.generic].join(", ");
}

/** `"Screen_Font", fallback fonts, generic family` of the Game_Screen, built from THEME.fonts. */
export function screenFontStack(): string {
  return [`"${THEME.fonts.screen}"`, ...THEME.fonts.screenFallback.map((f) => `"${f}"`), THEME.fonts.screenGeneric].join(", ");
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
  vars["--f-screen"] = screenFontStack();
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
  vars["--m-phone-smoke-rise"] = `${M.PHONE_SMOKE_RISE_PX}px`;
  vars["--m-phone-smoke-opacity"] = `${M.PHONE_SMOKE_OPACITY}`;
  vars["--m-phone-flash-opacity"] = `${M.PHONE_FLASH_OPACITY}`;
  vars["--m-lost-smoke-life"] = `${M.LOST_SMOKE_LIFE_MS}ms`;
  vars["--m-disabled"] = `${M.DISABLED_OPACITY}`;
  vars["--signal-flash-bg"] = THEME.colours.glassLit;
  vars["--away-bg"] = THEME.colours.overlayBg;
  vars["--away-fg"] = THEME.colours.overlayText;
  return vars;
}

/**
 * CSS of the Game_Screen page. Colours, fonts, times, angles, scales and opacities are `var(--…)` only.
 * The lobby and round rules are design.md section 1 (copied from screen-css-v2.css, with its changes).
 */
export const SCREEN_CSS = `[hidden] { display: none !important; }
html, body {
  margin: 0;
  min-height: 100%;
  background: var(--c-room);
  color: var(--c-ghost-white);
  font-family: var(--f-screen);
}
#app {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 16px;
  position: relative; /* its own stacking context: the scene canvas sits under the DOM, above the page background */
  z-index: 0;
}
h1 {
  margin: 0;
  font-family: var(--f-screen);
  font-weight: 700;
  color: var(--c-ghost-white);
}
p {
  margin: 0;
  line-height: 1.3;
}
button, input, select {
  box-sizing: border-box;
  min-height: 44px;
  padding: 6px 16px;
  border: 2px solid var(--c-pill-line);
  border-radius: 999px;
  background: var(--c-tile-foot);
  color: var(--c-ghost-white);
  font: inherit;
  font-size: 1rem;
  font-weight: 600;
}
button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid var(--c-slime); outline-offset: 2px; }
button:disabled, input:disabled, select:disabled { opacity: var(--m-disabled); }

/* Lobby_Screen (lobby-view.ts). --option-row-h is a size, not a Theme value. */
:root { --option-row-h: 48px; }
.lobby { box-sizing: border-box; height: calc(100vh - 32px); gap: 48px; padding: 0 40px; align-items: center; }
.lobby-left, .lobby-middle, .lobby-right { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; min-width: 0; }
.lobby-left, .lobby-middle {
  box-sizing: border-box;
  width: 100%;
  padding: 22px 24px;
  border-radius: 20px;
  background: var(--c-tile-panel);
  box-shadow: 0 10px 30px var(--c-shadow), inset 0 0 0 2px var(--c-tile-line);
}
.lobby-left { gap: 10px; counter-reset: rule; }
.lobby-middle { align-items: center; align-self: center; justify-self: center; max-width: 640px; gap: 14px; position: relative; }
.warnings, .status-line { display: flex; flex-direction: column; gap: 4px; }
.status-line { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 12px; }
.warning, .server-full, .join-failed { margin: 0; font-size: 0.85rem; color: var(--c-ghost-dim); }

.title { font-size: clamp(2.4rem, 4.4vw, 4rem); line-height: 1; white-space: nowrap; text-shadow: 0 4px 0 var(--c-tile-foot); }
.task { font-size: clamp(1.05rem, 1.5vw, 1.4rem); font-weight: 500; color: var(--c-ghost-dim); margin-bottom: 4px; }
.rule-line {
  counter-increment: rule;
  display: flex; align-items: center; gap: 12px;
  font-size: clamp(1rem, 1.33vw, 1.3rem); font-weight: 500; color: var(--c-ghost-white);
}
.rule-line::before {
  content: counter(rule);
  flex: none; width: 30px; height: 30px; border-radius: 50%;
  background: var(--c-moon); color: var(--c-ink);
  font-weight: 700; line-height: 30px; text-align: center;
}
.qr-card {
  box-sizing: border-box;
  display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto 1fr; column-gap: 16px;
  align-items: start; justify-items: start;
  width: fit-content; max-width: 100%;
  margin: 12px 0 6px 6px; padding: 12px 20px 12px 12px;
  border-radius: 16px;
  background: var(--c-ghost-white); color: var(--c-ink);
  box-shadow: 0 5px 0 var(--c-tile-foot);
  transform: rotate(var(--m-qr-turn));
}
.qr-card p { margin: 0; line-height: 1.15; }
.qr-canvas { display: block; grid-column: 1; grid-row: 1 / 4; width: clamp(132px, 18.4vh, 240px); height: auto; image-rendering: pixelated; }
.qr-scan { grid-column: 2; grid-row: 1; margin-top: 8px; font-size: 1.25rem; font-weight: 600; }
.qr-label { grid-column: 2; grid-row: 2; margin-top: 14px; font-size: 0.9rem; font-weight: 500; }
.qr-code { grid-column: 2; grid-row: 3; font-size: 2.6rem; font-weight: 700; letter-spacing: 0.06em; }
.join-url { font-size: 0.85rem; color: var(--c-ghost-dim); overflow-wrap: anywhere; }

/* Seats: four candles on a shelf. A candle lights when a player joins. */
.seat-rows { list-style: none; margin: 0; padding: 0; width: 100%; display: grid; grid-template-columns: repeat(4, 1fr); }
.seat-row {
  position: relative;
  display: flex; flex-direction: column; align-items: center;
  min-width: 0; min-height: 168px; padding: 0 4px;
  background: linear-gradient(var(--c-tile-foot), var(--c-tile-foot)) 0 115px / 100% 8px no-repeat;
}
.seat-row:first-child { border-radius: 4px 0 0 4px; }
.seat-candle {
  position: relative; flex: none; box-sizing: border-box;
  width: 46px; height: 66px; margin-top: 46px;
  border: 3px solid var(--c-ink); border-radius: 12px 12px 5px 5px;
  background: linear-gradient(90deg, var(--c-wax) 70%, var(--c-wax-shade) 70%);
}
.seat-candle::before {
  content: ""; position: absolute; left: 50%; bottom: calc(100% + 5px);
  width: 22px; height: 34px; margin-left: -11px;
  border-radius: 50% 50% 50% 50% / 68% 68% 32% 32%;
  background: radial-gradient(circle at 50% 72%, var(--c-flame-core) 0 16%, var(--c-flame-middle) 17% 46%, var(--c-flame-outer) 47%);
  box-shadow: 0 0 22px 8px var(--c-glow);
}
.seat-candle::after {
  content: ""; position: absolute; left: 50%; bottom: 100%;
  width: 3px; height: 8px; margin-left: -1.5px; background: var(--c-ink);
}
.seat-candle.dim { opacity: var(--m-disabled); }
.seat-candle.dim::before { box-shadow: none; }
.seat-candle.out { border: 3px dashed var(--c-ghost-dim); background: none; opacity: 0.6; }
.seat-candle.out::before { display: none; }
.seat-candle.out::after { background: var(--c-ghost-dim); }
.seat-slot { position: absolute; top: 70px; left: 0; right: 0; text-align: center; font-size: 1.3rem; font-weight: 700; color: var(--c-ink); }
.seat-candle.out + .seat-slot { color: var(--c-ghost-dim); }
.seat-name { margin-top: 16px; max-width: 100%; text-align: center; font-size: 1.1rem; font-weight: 600; line-height: 1.1; color: var(--c-ghost-white); overflow-wrap: anywhere; }
.seat-name.empty { font-size: 0.9rem; font-weight: 500; color: var(--c-ghost-dim); }
/* 5 to 8 seats (two shelves): a shorter shelf so the lobby still fits 720 px (spirit-board-look 6.11). */
.seat-rows:has(> :nth-child(5)) .seat-row { min-height: 120px; }
.seat-rows:has(> :nth-child(5)) .seat-candle { margin-top: 30px; }
.seat-rows:has(> :nth-child(5)) .seat-name { margin-top: 10px; font-size: 0.95rem; }
.lobby-middle:has(.seat-row:nth-child(5)) { gap: 8px; padding-top: 14px; padding-bottom: 14px; }
.phantom-mark, .seat-status { font-size: 0.8rem; color: var(--c-ghost-dim); }

.reserved-row { flex: none; }
.guides-block, .seat-block { display: flex; flex-direction: column; align-items: center; gap: 5px; }
.guides-label, .seat-label { font-size: 1rem; font-weight: 600; color: var(--c-moon); }
.guides-hint { font-size: 0.9rem; color: var(--c-ghost-dim); }
/* Over the gap of the two hidden choice rows (they keep their space). */
.wait-hint { position: absolute; left: 0; right: 0; top: 50%; margin: 0; text-align: center; font-weight: 500; color: var(--c-ghost-dim); }
.option-row, .guides-row { display: flex; flex-direction: row; gap: 8px; align-items: center; min-height: var(--option-row-h); }
button.option[aria-pressed="true"] { border-color: var(--c-moon); background: var(--c-moon); color: var(--c-ink); }
.start {
  align-self: center; min-width: 240px; min-height: 58px; margin-top: 4px;
  border: none; background: var(--c-pumpkin); color: var(--c-ink);
  font-size: 1.6rem; font-weight: 700;
  box-shadow: 0 5px 0 var(--c-pumpkin-dark);
}

/* Round_Screen DOM (round-view.ts): only colour and weight here; the layout gives the place and the size. */
.corner-title { font-weight: 600; color: var(--c-ghost-white); }
.corner-room { font-weight: 600; color: var(--c-moon); }
.play-again {
  border: none; background: var(--c-pumpkin); color: var(--c-ink);
  font-weight: 700;
  box-shadow: 0 5px 0 var(--c-pumpkin-dark);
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

/** Class of a Fake_Clue's text on the Seer's phone: the Fake_Tell. */
export const FAKE_TELL_CLASS = "fake-tell";
/** Class on the whole Clue list while a Clue_Blink runs. Not the Fake_Tell: other class, other element, other effect. */
export const CLUE_BLINK_CLASS = "clue-blink";
/** Classes the phone adds to the Heart_Button for HEART_BUTTON_SHOWN_MS after a Beat_Cue: the size and the glow. */
export const HEART_BUTTON_PULSE_CLASS = "pulse";
export const HEART_BUTTON_GLOW_CLASS = "pulse-glow";

/** Class the phone adds to a Fake_Clue card for FAKE_TELL_FLICK_MS while a flick shows. */
export const FLICK_CLASS = "flick";

/**
 * CSS of the Game_Phone page. Colours, fonts, times, angles, scales and opacities are `var(--…)` only.
 * Hooks for kit parts: .screen-away-overlay (Away overlay), .upright-note (Upright_Note), .grants,
 * .join-form, .join-message, and the plain sections of the Phone_Shell.
 */
export const PHONE_CSS = `[hidden] { display: none !important; }
html, body {
  margin: 0;
  min-height: 100%;
  background-color: var(--c-phone-bg);
  background-image: radial-gradient(ellipse at 50% 0%, var(--c-phone-glow), var(--c-phone-bg) 70%);
  color: var(--c-cream);
  font-family: var(--f-body);
  font-size: 16px;
  line-height: 1.4;
}
#app {
  box-sizing: border-box;
  min-height: 100vh;
  padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  overflow-wrap: anywhere;
}
.join-header {
  background: radial-gradient(ellipse closest-side at 50% 30%, var(--c-phone-glow), transparent);
}
.join-header h1 {
  margin: 0 0 8px;
  text-align: center;
  font-size: 2rem;
  text-shadow: 0 0 12px var(--c-gold);
}
h1, h2 {
  margin: 0 0 8px;
  font-family: var(--f-caps);
  font-weight: normal;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--c-gold);
}
p {
  margin: 0 0 8px;
  font-size: 1rem;
  line-height: 1.4;
}
label {
  display: block;
  margin: 0 0 12px;
  font-family: var(--f-caps);
  font-size: 0.85rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--c-muted);
}
button, input {
  box-sizing: border-box;
  max-width: 100%;
  min-height: 48px;
  padding: 8px 20px;
  border: 1px solid var(--c-control-border);
  border-radius: 8px;
  background: var(--c-control-fill);
  color: var(--c-cream);
  font-family: var(--f-body);
  font-size: 1.1rem;
  letter-spacing: 0.05em;
  box-shadow: none;
  -webkit-appearance: none;
  appearance: none;
}
button {
  cursor: pointer;
}
input {
  display: block;
  width: 100%;
  margin-top: 6px;
  text-transform: none;
}
input::placeholder {
  color: var(--c-muted);
}
button:focus-visible, input:focus-visible {
  outline: 2px solid var(--c-gold-bright);
  outline-offset: -1px;
}
button:active {
  background: var(--c-phone-pressed);
  border-color: var(--c-gold-bright);
  color: var(--c-cream-bright);
}
button:disabled, input:disabled {
  opacity: var(--m-disabled);
  box-shadow: none;
}

/* Phone_Shell views: Touch to start, join form, joining, reconnecting, ended */
section {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}
section > button, .join-form button {
  width: 100%;
  font-family: var(--f-caps);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  border-color: var(--c-gold);
  box-shadow: 0 0 14px var(--c-gold);
}
section > button:disabled, .join-form button:disabled {
  box-shadow: none;
}
.start-view {
  align-items: center;
  justify-content: center;
  gap: 24px;
  min-height: calc(100svh - 32px);
}
.start-view > button {
  min-height: 64px;
  min-width: 70%;
  width: auto;
  font-size: 1.4rem;
}
.join-form input[name="room"] {
  text-align: center;
  font-size: 2rem;
  letter-spacing: 0.3em;
  text-transform: uppercase;
}
.join-message p {
  margin: 8px 0 0;
  color: var(--c-danger-text);
  overflow-wrap: anywhere;
}
.join-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Join header: a small CSS candle. Flame layers sway and breathe by the --m-flame-* variables; the Glow breathes behind them. */
.join-candle {
  position: relative;
  width: 4.5rem;
  height: 9rem;
  margin: 8px auto 4px;
}
.join-glow {
  position: absolute;
  left: 50%;
  top: 0;
  width: 7rem;
  height: 7rem;
  margin-left: -3.5rem;
  border-radius: 50%;
  background: radial-gradient(circle, var(--c-glow), transparent 70%);
  animation: join-glow-breathe var(--m-glow-loop) ease-in-out infinite alternate;
}
.join-flame {
  position: absolute;
  left: 50%;
  bottom: 5.4rem;
  border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;
  transform-origin: 50% 100%;
  animation: join-flame-breathe var(--m-flame-outer-loop) ease-in-out infinite alternate, join-flame-sway var(--m-flame-sway-loop) ease-in-out infinite alternate;
}
.join-flame-outer {
  width: 1.8rem;
  height: 4.2rem;
  margin-left: -0.9rem;
  background: var(--c-flame-outer);
}
.join-flame-middle {
  width: 1.2rem;
  height: 3rem;
  margin-left: -0.6rem;
  background: var(--c-flame-middle);
  animation-duration: var(--m-flame-middle-loop), var(--m-flame-sway-loop);
}
.join-flame-core {
  width: 0.6rem;
  height: 1.7rem;
  margin-left: -0.3rem;
  background: var(--c-flame-core);
  animation-duration: var(--m-flame-core-loop), var(--m-flame-sway-loop);
}
.join-wick {
  position: absolute;
  left: 50%;
  bottom: 5rem;
  width: 0.2rem;
  height: 0.5rem;
  margin-left: -0.1rem;
  background: var(--c-crack);
}
.join-wax {
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 3rem;
  height: 5rem;
  margin-left: -1.5rem;
  border-radius: 6px 6px 2px 2px;
  background: var(--c-cream);
  border-bottom: 6px solid var(--c-brass);
}
@keyframes join-flame-breathe {
  from { scale: ${M.FLAME_WIDTH_MIN_CALM_PCT / 100} ${M.FLAME_HEIGHT_MIN_CALM_PCT / 100}; }
  to { scale: ${M.FLAME_WIDTH_MAX_CALM_PCT / 100} ${M.FLAME_HEIGHT_MAX_CALM_PCT / 100}; }
}
@keyframes join-flame-sway {
  from { rotate: calc(var(--m-flame-sway) * -1); }
  to { rotate: var(--m-flame-sway); }
}
@keyframes join-glow-breathe {
  from { opacity: ${M.GLOW_MIN_CALM_PCT / 100}; }
  to { opacity: ${M.GLOW_MAX_CALM_PCT / 100}; }
}
/* Seat view: the candle (lit, out or cold), the name with the seat, the hint and the message. */
.seat-view {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: calc(100svh - 32px);
  text-align: center;
}
.seat-view p {
  margin: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.seat-view-name {
  font-family: var(--f-caps);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--c-gold);
}
.seat-view-hint {
  font-style: italic;
  color: var(--c-muted);
}
.seat-view > p:last-child {
  font-family: var(--f-caps);
  font-size: 1.6rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  text-align: center;
  overflow-wrap: anywhere;
}
.join-candle.out .join-glow {
  display: none;
}
.join-smoke {
  position: absolute;
  left: 50%;
  bottom: 5.5rem;
  width: 2px;
  height: 2.5rem;
  margin-left: -1px;
  background: linear-gradient(to top, var(--c-smoke), transparent);
  opacity: 0;
  animation: join-smoke-rise var(--m-lost-smoke-life) ease-out infinite;
}
.join-candle.cold .join-glow {
  background: radial-gradient(circle, var(--c-ghost), transparent 70%);
  animation: none;
  opacity: 0.4;
}
@keyframes join-smoke-rise {
  from { opacity: var(--m-phone-smoke-opacity); transform: translateY(0); }
  to { opacity: 0; transform: translateY(calc(var(--m-phone-smoke-rise) * -1)); }
}
/* Flash: the kit's full-page layer is dimmed, so the lit Spirit_Glass under it stays the bright spot. */
.signal-flash {
  opacity: var(--m-phone-flash-opacity);
}
.grants {
  margin-top: 16px;
}
.grants p {
  margin: 0 0 4px;
  color: var(--c-muted);
}
.grant-dots {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 16px;
  color: var(--c-muted);
}
.grant-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.grant-dots.all-granted {
  display: none;
}
.grant-dot {
  box-sizing: border-box;
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--c-gold);
  line-height: 10px;
  text-align: center;
  font-size: 12px;
  color: var(--c-gold);
}
.grant-dot.filled {
  background: var(--c-gold);
}
.grant-dot.ring {
  background: transparent;
}
.grant-dot.cross {
  background: transparent;
  border-style: dashed;
}
.upright-note {
  margin: 0 0 12px;
  color: var(--c-gold-bright);
  text-align: center;
}
/* Away overlay: covers the whole page, the Grant_Dots included. Its colours come from --away-bg and --away-fg. */
.screen-away-overlay {
  font-family: var(--f-body);
}
.waiting-view, .watcher-view, .end-view {
  margin: 24px 0;
  text-align: center;
  font-style: italic;
  font-size: 1.2rem;
  color: var(--c-cream);
}
.end-view {
  font-family: var(--f-caps);
  font-style: normal;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--c-gold);
}

/* Phone: one block per held Role */
.role {
  margin: 0 0 20px;
  padding: 14px;
  border: 1px solid var(--c-brass);
  border-radius: 12px;
  background: var(--c-control-fill);
  box-shadow: inset 0 0 0 3px var(--c-phone-bg), inset 0 0 0 4px var(--c-brass);
}
.role-label {
  margin: 0;
  color: var(--c-muted);
  font-family: var(--f-caps);
  font-size: 0.8rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.role-name {
  margin: 4px 0;
  font-size: 1.2rem;
}
.role-divider {
  height: 1px;
  margin: 6px 0;
  background: var(--c-brass);
}
.role-instruction {
  margin: 0 0 8px;
}
.letter-line {
  margin: 8px 0 0;
  color: var(--c-muted);
  font-family: var(--f-caps);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.clue-list {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 1.4rem;
}
.clue-card {
  margin: 6px 0;
  padding: 6px 10px;
  overflow-wrap: anywhere;
  white-space: normal;
  border-left: 3px solid var(--c-brass);
  background: var(--c-phone-glow);
  color: var(--c-cream-bright);
}

/* Fake_Tell: the phone starts each flick through the flick gate and adds .flick for FAKE_TELL_FLICK_MS. The card turns violet; the text colour, size and place stay. */
.${FAKE_TELL_CLASS}.${FLICK_CLASS} {
  background: var(--c-fake-tell);
}

/* Clue_Blink: one brightening of the whole Clue list; the text only gets brighter */
.${CLUE_BLINK_CLASS} {
  animation: clue-blink-flash calc(var(--m-clue-blink-fade) * 2) ease-in-out 1;
}
@keyframes clue-blink-flash {
  0% { filter: brightness(1); }
  50% { filter: brightness(var(--m-clue-blink-brightness)); }
  100% { filter: brightness(1); }
}

/* Guide: the dial canvas and the Drag_Pad (the kit's inline border is replaced) */
.guide-dial {
  display: block;
  width: 12.5rem;
  max-width: 100%;
  height: auto;
  margin: 12px auto;
}
.drag-pad {
  border: 2px solid var(--c-brass) !important;
  border-radius: 12px !important;
  background: var(--c-control-fill);
  color: var(--c-muted);
  font-family: var(--f-caps);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

/* Medium: the Spirit_Glass is dark until the Flash; .lit uses the Flash colour (--signal-flash-bg is glassLit). The Shake_Button gets the Theme look (the kit's inline style stays). */
.spirit-glass {
  box-sizing: border-box;
  width: 9rem;
  height: 9rem;
  margin: 12px auto;
  border: 4px solid var(--c-brass);
  border-radius: 50%;
  background: var(--c-glass-dark);
  box-shadow: inset 0 0 14px var(--c-phone-shadow);
}
.spirit-glass.lit {
  background: var(--c-glass-lit);
}
.shake-button {
  border: 2px solid var(--c-brass);
  border-radius: 12px;
  background: var(--c-control-fill);
  color: var(--c-cream-bright);
  font-family: var(--f-caps);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

/* Heart button: a round blood-red button. A pulse scales it up and brightens its glow, then back. */
.heart-button {
  display: block;
  width: 9rem;
  height: 9rem;
  margin: 12px auto;
  padding: 0;
  border: 2px solid var(--c-heart-glow);
  border-radius: 50%;
  background: radial-gradient(circle at 50% 38%, var(--c-heart-glow), var(--c-heart) 70%, var(--c-heart-dull));
  color: var(--c-cream-bright);
  box-shadow: 0 0 10px color-mix(in srgb, var(--c-heart-glow) calc(var(--m-heart-resting-glow) * 100%), transparent);
}
.heart-button.${HEART_BUTTON_PULSE_CLASS} {
  animation: heart-pulse-size var(--m-pulse-ms) ease-out 1;
}
.heart-button.${HEART_BUTTON_GLOW_CLASS} {
  animation: heart-pulse-glow var(--m-pulse-ms) ease-out 1;
}
.heart-button.${HEART_BUTTON_PULSE_CLASS}.${HEART_BUTTON_GLOW_CLASS} {
  animation: heart-pulse-size var(--m-pulse-ms) ease-out 1, heart-pulse-glow var(--m-pulse-ms) ease-out 1;
}
@keyframes heart-pulse-size {
  0% { transform: scale(1); }
  50% { transform: scale(var(--m-heart-peak)); }
  100% { transform: scale(1); }
}
@keyframes heart-pulse-glow {
  0% { box-shadow: 0 0 10px color-mix(in srgb, var(--c-heart-glow) calc(var(--m-heart-resting-glow) * 100%), transparent); }
  50% { box-shadow: 0 0 28px color-mix(in srgb, var(--c-heart-glow) calc(var(--m-heart-peak-glow) * 100%), transparent); }
  100% { box-shadow: 0 0 10px color-mix(in srgb, var(--c-heart-glow) calc(var(--m-heart-resting-glow) * 100%), transparent); }
}
`;
