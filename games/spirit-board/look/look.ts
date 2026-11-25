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
  gap: 48px;
  padding: 0 40px;
  align-items: center;
}
.lobby-left, .lobby-middle, .lobby-right {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 14px;
  min-width: 0;
}
.lobby-left {
  padding: 16px 18px;
  border-radius: 18px;
  background: var(--c-overlay-bg);
}
.lobby-middle {
  box-sizing: border-box;
  align-items: center;
  align-self: center;
  justify-self: center;
  width: 100%;
  max-width: 640px;
  padding: 20px 28px;
  border: 1px solid var(--c-brass);
  border-radius: 10px;
  background: var(--c-wood);
  box-shadow: 0 10px 28px var(--c-wood-edge), inset 0 0 22px var(--c-wood-edge);
}
.title {
  font-size: clamp(1.8rem, 3.4vw, 3rem);
  white-space: nowrap;
  text-shadow: 0 0 18px var(--c-gold);
}
.task {
  margin: 0;
  font-size: clamp(1rem, 1.25vw, 1.5rem);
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
  color: var(--c-muted);
  font-size: 0.85rem;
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
  align-items: center;
  gap: 16px;
  min-height: clamp(56px, 6.5vh, 76px);
  box-sizing: border-box;
  padding: 4px 4px;
  font-size: clamp(1.5rem, 1.7vw, 2.1rem);
  border-bottom: 1px solid var(--c-brass);
}
.seat-row:last-child {
  border-bottom: none;
}
.seat-slot {
  min-width: 1.1em;
  text-align: center;
  font-variant-numeric: lining-nums;
  color: var(--c-gold);
}
.seat-name {
  min-width: 0;
  color: var(--c-cream);
}
.seat-name.empty {
  font-size: 0.84em;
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
  align-self: center;
  box-sizing: border-box;
  width: 12px;
  height: 26px;
  margin: 14px 0 0;
  border-radius: 4px 4px 1px 1px;
  background: var(--c-cream);
}
.seat-candle::before {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 100%;
  width: 8px;
  height: 14px;
  margin-left: -4px;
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
.option-row, .guides-row {
  display: flex;
  flex-direction: row;
  gap: 10px;
  align-items: center;
}
button.option[aria-pressed="true"] {
  border-color: var(--c-gold-bright);
  background: var(--c-wood);
  color: var(--c-cream-bright);
  box-shadow: 0 0 12px var(--c-glow);
}
.start {
  font-family: var(--f-caps);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  align-self: center;
  min-width: 240px;
  min-height: 56px;
  font-size: 1.35rem;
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

/* Round_Screen "Play again" (round-view.ts); the font size comes from the layout */
.play-again {
  background: var(--c-control-fill);
  border: 1px solid var(--c-gold);
  color: var(--c-gold);
  font-family: var(--f-caps);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  text-align: center;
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
