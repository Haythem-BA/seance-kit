// The look of both Spirit Board pages: the background colour and the CSS text.
// Each page module injects its CSS (SCREEN_CSS, PHONE_CSS) as one <style> element. The pages load no
// other stylesheet (the kit demo pages' styles are not used).
import { BEAT_INTERVAL_MS } from "../constants.ts";
import * as M from "./motion.ts";
import { THEME } from "../theme.ts";
import { phoneKitCss } from "../../../kit/look/phone-kit.ts";
import type { PhoneKitColours } from "../../../kit/look/phone-kit.ts";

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

/** The phone kit colours as Theme variables, so PHONE_CSS keeps no colour literal. */
const PHONE_KIT_VARS: PhoneKitColours = {
  night: "var(--c-phone-bg)", nightHigh: "var(--c-phone-glow)", tile: "var(--c-tile)",
  tileFoot: "var(--c-tile-foot)", tileLine: "var(--c-tile-line)", pillLine: "var(--c-pill-line)",
  shadow: "var(--c-shadow)", pumpkin: "var(--c-pumpkin)", pumpkinDark: "var(--c-pumpkin-dark)",
  ink: "var(--c-ink)", slime: "var(--c-slime)", ghostWhite: "var(--c-ghost-white)",
  ghostDim: "var(--c-ghost-dim)", moon: "var(--c-moon)", dangerText: "var(--c-danger-text)",
  awayBg: "var(--c-overlay-bg)", muteBg: "var(--c-mute-bg)", sheetDim: "var(--c-night-shade)",
  star: "var(--c-star)",
};

/**
 * CSS of the Game_Phone page, one <style> element in three parts:
 * 1. the phone kit CSS (`phoneKitCss`, kit/look/phone-kit.ts), given the Theme colours as
 *    `var(--c-…)` strings (`PHONE_KIT_VARS`) and the Screen_Font stack;
 * 2. the shared parts and the candle (Part A): the join header candle, the seat view, the signal
 *    flash and the Grant_Dots;
 * 3. the role views: one Role_Panel per held Role, the clue cards, the Guide_Dial, the Spirit_Glass
 *    and the Heart_Button.
 * Every colour is a `var(--c-…)`, and fonts, times, angles, scales and opacities are `var(--…)`.
 * The kit part holds two fixed opacities (0.45 for disabled buttons, 0.5 for the grants).
 * Hooks for kit parts: .screen-away-overlay (Away overlay), .upright-note (Upright_Note), .grants,
 * .join-form, .join-message, and the plain sections of the Phone_Shell.
 */
export const PHONE_CSS = `${phoneKitCss(PHONE_KIT_VARS, "var(--f-screen)")}
#app > section { display: flex; flex-direction: column; align-items: stretch; gap: 12px; }
.join-header { text-align: center; }
.join-header h1 { margin: 0 0 6px; font-size: 34px; text-shadow: 0 4px 0 var(--c-tile-foot); }

/* Join header and Seat_View candle: the cartoon seat candle of the TV lobby. Flame layers sway and breathe by the --m-flame-* variables; the Glow breathes behind them. */
.join-candle { position: relative; width: 72px; height: 150px; margin: 8px auto 12px; }
.join-glow {
  position: absolute; left: 50%; top: 0; width: 112px; height: 112px; margin-left: -56px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--c-glow), transparent 70%);
  animation: join-glow-breathe var(--m-glow-loop) ease-in-out infinite alternate;
}
.join-flame {
  position: absolute; left: 50%; bottom: 92px;
  border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;
  transform-origin: 50% 100%;
  animation: join-flame-breathe var(--m-flame-outer-loop) ease-in-out infinite alternate, join-flame-sway var(--m-flame-sway-loop) ease-in-out infinite alternate;
}
.join-flame-outer { width: 28px; height: 54px; margin-left: -14px; background: var(--c-flame-outer); }
.join-flame-middle {
  width: 19px; height: 38px; margin-left: -9.5px; background: var(--c-flame-middle);
  animation-duration: var(--m-flame-middle-loop), var(--m-flame-sway-loop);
}
.join-flame-core {
  width: 10px; height: 22px; margin-left: -5px; background: var(--c-flame-core);
  animation-duration: var(--m-flame-core-loop), var(--m-flame-sway-loop);
}
.join-wick { position: absolute; left: 50%; bottom: 86px; width: 4px; height: 10px; margin-left: -2px; background: var(--c-ink); }
.join-wax {
  position: absolute; left: 50%; bottom: 8px; width: 52px; height: 80px; margin-left: -26px;
  border: 3px solid var(--c-ink); border-radius: 13px 13px 5px 5px;
  background: linear-gradient(90deg, var(--c-wax) 70%, var(--c-wax-shade) 70%);
  box-shadow: 0 8px 0 -1px var(--c-pumpkin-dark), 0 8px 0 2px var(--c-ink);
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
.seat-view { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: calc(100svh - 150px); text-align: center; }
.seat-view p { margin: 0; max-width: 100%; overflow-wrap: anywhere; }
.seat-view-name { font-size: 20px; font-weight: 600; color: var(--c-moon); }
.seat-view-hint { font-size: 17px; font-weight: 500; font-style: normal; color: var(--c-ghost-dim); }
.seat-view > p:last-child, .end-view { margin-top: 10px; font-size: 28px; font-weight: 700; font-style: normal; line-height: 1.15; letter-spacing: 0; text-transform: none; color: var(--c-ghost-white); }
.waiting-view, .watcher-view { text-align: center; font-style: normal; }
.join-candle.out .join-glow { display: none; }
.join-smoke {
  position: absolute; left: 50%; bottom: 96px; width: 3px; height: 40px; margin-left: -1.5px;
  border-radius: 2px;
  background: linear-gradient(to top, var(--c-smoke), transparent);
  opacity: 0;
  animation: join-smoke-rise var(--m-lost-smoke-life) ease-out infinite;
}
.join-candle.cold .join-glow { background: radial-gradient(circle, var(--c-ghost), transparent 70%); animation: none; opacity: 0.4; }
@keyframes join-smoke-rise {
  from { opacity: var(--m-phone-smoke-opacity); transform: translateY(0); }
  to { opacity: 0; transform: translateY(calc(var(--m-phone-smoke-rise) * -1)); }
}

/* Flash: the kit's full-page layer is dimmed, so the lit Spirit_Glass under it stays the bright spot. */
.signal-flash { opacity: var(--m-phone-flash-opacity); }
.grant-dots { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0 20px; font-size: 15px; color: var(--c-ghost-dim); }
.grant-row { display: inline-flex; align-items: center; gap: 6px; }
.grant-dots.all-granted { display: none; }
.grant-dot { box-sizing: border-box; display: inline-block; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--c-moon); line-height: 10px; text-align: center; font-size: 12px; color: var(--c-moon); }
.grant-dot.filled { background: var(--c-moon); }
.grant-dot.ring { background: transparent; }
.grant-dot.cross { background: transparent; border-style: dashed; }

/* Phone: one Role_Panel per held Role */
.role {
  margin: 0 0 4px;
  padding: 18px;
  border: none;
  border-radius: 20px;
  background: var(--c-tile);
  box-shadow: 0 10px 30px var(--c-shadow), inset 0 0 0 2px var(--c-tile-line);
}
.role-label { margin: 0; font-size: 14px; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--c-ghost-dim); }
.role-name { margin: 2px 0 0; font-size: 30px; }
.role-divider { height: 2px; margin: 10px 0; border-radius: 1px; background: var(--c-pill-line); }
.role-instruction { margin: 0 0 10px; font-size: 18px; font-weight: 500; color: var(--c-ghost-white); }
.letter-line { margin: 8px 0 0; font-size: 16px; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--c-moon); }
.clue-list { margin: 8px 0 0; padding: 0; list-style: none; font-size: 22px; font-weight: 500; }
.clue-card {
  margin: 8px 0; padding: 10px 14px;
  overflow-wrap: anywhere; white-space: normal;
  border-left: 5px solid var(--c-moon); border-radius: 12px;
  background: var(--c-tile-foot); color: var(--c-ghost-white);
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
.guide-dial { display: block; width: 200px; max-width: 100%; height: auto; margin: 12px auto 0; }
.drag-pad {
  border: 3px dashed var(--c-pumpkin) !important; border-radius: 22px !important;
  background: var(--c-tile-foot); color: var(--c-ghost-white);
  font-size: 20px; font-weight: 600; letter-spacing: 0; text-transform: none;
}

/* Medium: the Spirit_Glass is dark until the Flash; .lit uses the Flash colour. The Shake_Button is the action, so it is pumpkin (the kit's inline style stays). */
.spirit-glass {
  box-sizing: border-box; width: 144px; height: 144px; margin: 14px auto;
  border: 5px solid var(--c-moon); border-radius: 50%;
  background: var(--c-glass-dark);
  box-shadow: 0 0 0 3px var(--c-ink), inset 0 0 14px var(--c-tile-foot);
}
.spirit-glass.lit { background: var(--c-glass-lit); }
.shake-button {
  width: 100%; border: none; border-radius: 20px;
  background: var(--c-pumpkin); color: var(--c-ink);
  font-size: 24px; font-weight: 700; letter-spacing: 0; text-transform: none;
  box-shadow: 0 6px 0 var(--c-pumpkin-dark);
}

/* Heart button: a round blood-red button with an ink outline. The selector is as specific as the kit's #app > section > button rule, so the kit's pumpkin square does not win. A pulse scales it up and brightens its glow, then back. */
#app > section > button.heart-button {
  display: block; width: 144px; height: 144px; margin: 14px auto 6px; padding: 0;
  border: 4px solid var(--c-ink); border-radius: 50%;
  background:
    url("/art/spirit-board/heart.svg") center / 64% auto no-repeat,
    radial-gradient(circle at 50% 38%, var(--c-heart-glow), var(--c-heart) 70%, var(--c-heart-dull));
  color: transparent; font-size: 48px;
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
