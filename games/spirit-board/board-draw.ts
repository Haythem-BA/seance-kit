// Plain canvas drawing of the Game_Screen's Board. It draws the letters, YES and
// NO, the hold mark, the blanks, the Candle, the heart and the Pointer, and in
// Won and Lost the Ghost_Name. It never draws Clue text or anything tied to a
// Player's Role: it reads only the fields of the Round_State named here.
import type { Ms } from "../../kit/sync/messages.ts";
import { BOARD_H, BOARD_W, FIELDS, letterAt } from "./board.ts";
import { CANDLE_START_MS, LOCK_HOLD_MS } from "./constants.ts";
import { BACKGROUND, FONT_STACK } from "./look.ts";
import type { RoundState, Vec } from "./rules.ts";
import { endText } from "./screen-fx.ts";
import type { Fx } from "./screen-fx.ts";

/** The part of a 2D canvas context the drawing uses (a fake can implement it). */
export type Ctx2D = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "save"
  | "restore"
  | "setTransform"
  | "fillRect"
  | "strokeRect"
  | "fillText"
  | "beginPath"
  | "moveTo"
  | "bezierCurveTo"
  | "arc"
  | "closePath"
  | "fill"
  | "stroke"
>;

export type DrawView = {
  state: RoundState | null; // null: nothing to draw (Lobby)
  now: Ms; // Screen time
  pointer: Vec; // the smoothed Pointer, in Board units
  /** The running feedback: wrong flash, Candle_Flicker, jump scare and Cost_Text. */
  fx: Pick<Fx, "wrong" | "flickerUntil" | "scareUntil" | "costText">;
  heartPulse: boolean; // draw the heart enlarged and brighter
};

// Colours. Distinct values so a test can tell the parts apart.
export const LETTER_COLOUR = "#eadfc4"; // aged cream; a lit Dark_Letter is drawn in this colour too
export const DARK_LETTER_COLOUR = "#7d7384"; // dimmer than LETTER_COLOUR, still readable (contrast of 3:1 or more) on the board
export const FIELD_COLOUR = "#4a3d2e"; // the thin frame of each field
export const FIELD_PLATE_COLOUR = "#1c1612"; // the field's own plate, a little lighter than the board
export const BOARD_COLOUR = "#130e0c"; // the dark wood of the board, luminance well under 0.05
export const BOARD_TRIM_COLOUR = "#8a6a2a"; // brass border and ornaments
export const BOARD_INNER_TRIM_COLOUR = "#4a3a20";
export const HOLD_STROKE = "#f0c060";
export const HOLD_FILL = "#a87820";
export const BLANK_COLOUR = "#8a7f6a";
export const SPELLED_COLOUR = "#fff4d0";
export const NAME_COLOUR = "#ffe9a0";
export const CANDLE_HOLDER = "#4a3d2e"; // outline of the candle and its dish
export const WAX_COLOUR = "#efe6cf";
export const WAX_SHADE_COLOUR = "#cfc3a6"; // the shaded right side of the wax
export const WICK_COLOUR = "#2a1a10";
export const GLOW_COLOUR = "rgba(255, 179, 71, 0.16)"; // soft light round the flame
export const FLAME_CORE_COLOUR = "#fffbea"; // the pale core of the flame
export const FLAME_COLOUR = "#ffb347";
export const FLAME_DIM_COLOUR = "#9a5a1c"; // flame while the Candle_Flicker is at its dim step
export const FLAME_BRIGHT_COLOUR = "#fff2b8"; // flame while the Candle_Flicker is at its bright step
export const WRONG_FIELD_COLOUR = "#c01818"; // the locked Letter_Field during the wrong flash
export const COST_TEXT_COLOUR = "#ff6a5a";
const YES_NO_COLOUR = "#d9b86a"; // YES and NO are brass, so they read as part of the board
export const HEART_COLOUR = "#a01830";
export const HEART_PULSE_COLOUR = "#d02848"; // the heart's fill while it pulses
export const HEART_GLOW_COLOUR = "rgba(255, 90, 120, 0.28)"; // halo round the pulsing heart
export const POINTER_COLOUR = "#7fd8ff";
export const POINTER_GLOW_COLOUR = "rgba(127, 216, 255, 0.22)";
export const GHOST_COLOUR = "rgba(235, 240, 255, 0.35)"; // see-through, so the letters under it stay readable
export const GHOST_EYE_COLOUR = "#07060a";
export const END_TEXT_COLOUR = "#d8d0f0";
export const SCARE_BACKGROUND = "#000000"; // fills the whole scare canvas
export const SCARE_FACE_COLOUR = "#e9e9f2"; // the pale face of the jump scare
export const SCARE_DARK_COLOUR = "#000000"; // its eyes and open mouth

// Layout of the parts that are not fields, in Board units.
const BLANK_Y = 410; // baseline of the blanks, between row 2 (ends 250) and YES / NO (start 480)
const BLANK_W = 60;
const BLANK_PITCH = 90;
const CANDLE_X = 890;
const CANDLE_W = 40;
const CANDLE_TOP = 290;
const CANDLE_BASE = 460;
export const CANDLE_H = CANDLE_BASE - CANDLE_TOP;
const HEART = { x: 110, y: 390, r: 34 };
const END_TEXT_Y = BLANK_Y + 62; // baseline of the end text, under the name row, clear of YES / NO and the Candle
const POINTER_R = 14;
const BOARD_MARGIN = 14; // the board panel starts this far inside the Board area
const ORNAMENT_Y = 535; // the moon between YES and NO
const FLICKER_STEP_MS = 50; // the flame switches between dim and bright this often

/** The flame colour: normal, or dim / bright in turn while the Candle_Flicker runs. */
export function flameColour(now: Ms, flickerUntil: Ms): string {
  if (!(now < flickerUntil)) return FLAME_COLOUR;
  return Math.floor((flickerUntil - now) / FLICKER_STEP_MS) % 2 === 0 ? FLAME_DIM_COLOUR : FLAME_BRIGHT_COLOUR;
}

/** The jump scare covers the page from the Lost report until `scareUntil`. */
export function scareRunning(fx: Pick<Fx, "scareUntil">, now: Ms): boolean {
  return now < fx.scareUntil;
}

/** Share of the Candle left, from 0 (fully burned) to 1. Anything not a positive number counts as 0. */
export function candleFraction(candle: number): number {
  if (!Number.isFinite(candle) || candle <= 0) return 0;
  return Math.min(1, candle / CANDLE_START_MS);
}

/** Dark_Letters are lit while the Screen time is before Lit_Until. */
function isLit(s: RoundState, now: Ms): boolean {
  return now < s.litUntil;
}

/** A Lockable_Letter: not a Dark_Letter, or a Dark_Letter while lit. */
export function isLockable(s: RoundState, letter: string, now: Ms): boolean {
  return !s.dark.includes(letter) || isLit(s, now);
}

/**
 * The hold mark to show: the Letter_Field the Rules' Pointer is in, if its letter is a
 * Lockable_Letter that the last Lock does not block, with how full the mark is (0 to 1).
 * Null at every other time.
 */
export function holdMark(s: RoundState, now: Ms): { letter: string; fill: number } | null {
  if (s.phase !== "playing") return null;
  const letter = letterAt(s.pointer);
  if (letter === null || letter === s.blocked || !isLockable(s, letter, now)) return null;
  const ms = s.hold.letter === letter && Number.isFinite(s.hold.ms) ? s.hold.ms : 0;
  return { letter, fill: Math.min(1, Math.max(0, ms / LOCK_HOLD_MS)) };
}

/** The board itself: dark wood with a double brass border and a moon between YES and NO. */
function drawBoardPanel(ctx: Ctx2D): void {
  const x = BOARD_MARGIN;
  const y = BOARD_MARGIN;
  const w = BOARD_W - 2 * BOARD_MARGIN;
  const h = BOARD_H - 2 * BOARD_MARGIN;
  ctx.fillStyle = BOARD_COLOUR;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = BOARD_TRIM_COLOUR;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = BOARD_INNER_TRIM_COLOUR;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  // brass studs in the four corners
  ctx.fillStyle = BOARD_TRIM_COLOUR;
  for (const cx of [x + 22, x + w - 22]) {
    for (const cy of [y + 22, y + h - 22]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** A crescent moon with a star on each side, between YES and NO. Shapes only, no text. */
function drawOrnament(ctx: Ctx2D): void {
  const cx = BOARD_W / 2;
  ctx.fillStyle = BOARD_TRIM_COLOUR;
  ctx.beginPath();
  ctx.arc(cx, ORNAMENT_Y, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = BOARD_COLOUR; // the bite that makes the crescent
  ctx.beginPath();
  ctx.arc(cx + 9, ORNAMENT_Y - 4, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = BOARD_TRIM_COLOUR;
  for (const [dx, dy, r] of [[-70, -6, 4], [-110, 8, 3], [70, -6, 4], [110, 8, 3]] as const) {
    ctx.beginPath();
    ctx.arc(cx + dx, ORNAMENT_Y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFields(ctx: Ctx2D, s: RoundState, now: Ms, fx: DrawView["fx"]): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 2;
  const wrong = fx.wrong !== null && now < fx.wrong.until ? fx.wrong.letter : null;
  for (const f of FIELDS) {
    const r = f.rect;
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;
    ctx.fillStyle = FIELD_PLATE_COLOUR;
    ctx.fillRect(r.x0, r.y0, w, h);
    if (wrong !== null && f.id === wrong) {
      ctx.fillStyle = WRONG_FIELD_COLOUR;
      ctx.fillRect(r.x0, r.y0, w, h);
    }
    ctx.strokeStyle = wrong !== null && f.id === wrong ? WRONG_FIELD_COLOUR : FIELD_COLOUR;
    ctx.strokeRect(r.x0, r.y0, w, h);
    const dim = f.row !== null && s.dark.includes(f.id) && !isLit(s, now);
    ctx.fillStyle = f.row === null ? YES_NO_COLOUR : dim ? DARK_LETTER_COLOUR : LETTER_COLOUR;
    ctx.font = f.row === null ? `bold 30px ${FONT_STACK}` : `48px ${FONT_STACK}`;
    ctx.fillText(f.id, r.x0 + w / 2, r.y0 + h / 2);
  }
}

function drawHoldMark(ctx: Ctx2D, s: RoundState, now: Ms): void {
  const mark = holdMark(s, now);
  if (mark === null) return;
  const field = FIELDS.find((f) => f.id === mark.letter);
  if (field === undefined) return;
  const r = field.rect;
  const w = r.x1 - r.x0;
  const h = r.y1 - r.y0;
  if (mark.fill > 0) {
    ctx.fillStyle = HOLD_FILL;
    ctx.fillRect(r.x0, r.y1 - h * mark.fill, w, h * mark.fill); // fills from the bottom up
  }
  ctx.strokeStyle = HOLD_STROKE;
  ctx.lineWidth = 4;
  ctx.strokeRect(r.x0, r.y0, w, h);
}

function drawBlanks(ctx: Ctx2D, s: RoundState): void {
  const n = s.name.length;
  const x0 = BOARD_W / 2 - ((n - 1) * BLANK_PITCH) / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (let i = 0; i < n; i += 1) {
    const cx = x0 + i * BLANK_PITCH;
    ctx.fillStyle = BLANK_COLOUR;
    ctx.fillRect(cx - BLANK_W / 2, BLANK_Y + 8, BLANK_W, 4);
    if (i < s.spelled.length) {
      ctx.fillStyle = SPELLED_COLOUR;
      ctx.font = `56px ${FONT_STACK}`;
      ctx.fillText(s.spelled.charAt(i), cx, BLANK_Y);
    }
  }
}

function drawName(ctx: Ctx2D, s: RoundState): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = NAME_COLOUR;
  ctx.font = `64px ${FONT_STACK}`;
  ctx.fillText(s.name, BOARD_W / 2, BLANK_Y);
}

/** The end text line, when there is one, as one centred line under the blanks row. */
function drawEndText(ctx: Ctx2D, s: RoundState, fx: DrawView["fx"], now: Ms): void {
  const text = endText(s.phase, s.name, fx, now);
  if (text === null) return;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = END_TEXT_COLOUR;
  ctx.font = `36px ${FONT_STACK}`;
  ctx.fillText(text, BOARD_W / 2, END_TEXT_Y);
}

/** The ghost figure of the Won Phase: a see-through sheet shape with two eyes, over the middle of the Board. */
function drawGhost(ctx: Ctx2D): void {
  ctx.fillStyle = GHOST_COLOUR;
  ctx.beginPath();
  ctx.moveTo(410, 340);
  ctx.bezierCurveTo(400, 130, 600, 130, 590, 340); // dome and sides
  ctx.bezierCurveTo(575, 365, 560, 365, 545, 340); // wavy hem, right to left
  ctx.bezierCurveTo(530, 365, 515, 365, 500, 340);
  ctx.bezierCurveTo(485, 365, 470, 365, 455, 340);
  ctx.bezierCurveTo(440, 365, 425, 365, 410, 340);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = GHOST_EYE_COLOUR;
  for (const x of [465, 535]) {
    ctx.beginPath();
    ctx.arc(x, 230, 14, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * The jump scare image on a canvas of `width` × `height` pixels: the whole canvas is
 * filled, then a pale face with two black eyes and an open mouth is drawn in the middle.
 * It draws no text.
 */
export function drawScare(ctx: Ctx2D, width: number, height: number): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = SCARE_BACKGROUND;
  ctx.fillRect(0, 0, width, height);
  if (width > 0 && height > 0) {
    const s = Math.min(width, height) / 100;
    ctx.setTransform(s * 0.85, 0, 0, s, width / 2, height / 2); // a face a little taller than wide
    ctx.fillStyle = SCARE_FACE_COLOUR;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SCARE_DARK_COLOUR;
    for (const x of [-17, 17]) {
      ctx.beginPath();
      ctx.arc(x, -12, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-12, 14);
    ctx.bezierCurveTo(-16, 46, 16, 46, 12, 14); // open mouth
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCandle(ctx: Ctx2D, candle: number, now: Ms, flickerUntil: Ms): void {
  const cx = CANDLE_X + CANDLE_W / 2;
  // the dish under the candle stays even when the wax is gone
  ctx.fillStyle = CANDLE_HOLDER;
  ctx.fillRect(CANDLE_X - 12, CANDLE_BASE, CANDLE_W + 24, 8);
  ctx.strokeStyle = CANDLE_HOLDER;
  ctx.lineWidth = 2;
  ctx.strokeRect(CANDLE_X, CANDLE_TOP, CANDLE_W, CANDLE_H);
  const f = candleFraction(candle);
  if (f <= 0) return; // fully burned: no wax, no flame
  const wax = CANDLE_H * f;
  const top = CANDLE_BASE - wax;
  ctx.fillStyle = WAX_COLOUR;
  ctx.fillRect(CANDLE_X, top, CANDLE_W, wax);
  ctx.fillStyle = WAX_SHADE_COLOUR; // the right quarter in shade, so the wax looks round
  ctx.fillRect(CANDLE_X + CANDLE_W * 0.75, top, CANDLE_W * 0.25, wax);
  ctx.fillStyle = WICK_COLOUR;
  ctx.fillRect(cx - 1.5, top - 10, 3, 10);
  // the light the flame throws, then the flame: three stacked circles make a teardrop
  ctx.fillStyle = GLOW_COLOUR;
  ctx.beginPath();
  ctx.arc(cx, top - 20, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = flameColour(now, flickerUntil); // only the brightness changes, never the length
  ctx.beginPath();
  for (const [dy, r] of [[-14, 10], [-24, 7], [-31, 3.5]] as const) {
    ctx.moveTo(cx + r, top + dy);
    ctx.arc(cx, top + dy, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = FLAME_CORE_COLOUR;
  ctx.beginPath();
  ctx.arc(cx, top - 13, 4, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The Cost_Text, right-aligned just left of the Candle (the strip above it is taken by the
 * Z field and the flame). Drawn only while it is shown and never during the jump scare.
 */
function drawCostText(ctx: Ctx2D, fx: DrawView["fx"], now: Ms): void {
  const c = fx.costText;
  if (c === null || !(now < c.until) || scareRunning(fx, now)) return;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = COST_TEXT_COLOUR;
  ctx.font = `bold 36px ${FONT_STACK}`;
  ctx.fillText(c.text, CANDLE_X - 16, CANDLE_TOP + 40);
}

function drawHeart(ctx: Ctx2D, pulse: boolean): void {
  const k = pulse ? 1.25 : 1;
  const r = HEART.r * k;
  const { x, y } = HEART;
  if (pulse) {
    ctx.fillStyle = HEART_GLOW_COLOUR; // a halo while it pulses
    ctx.beginPath();
    ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = pulse ? HEART_PULSE_COLOUR : HEART_COLOUR;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.5);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.closePath();
  ctx.fill();
  if (pulse) {
    ctx.strokeStyle = "#ff8090";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function drawPointer(ctx: Ctx2D, p: Vec): void {
  ctx.fillStyle = POINTER_GLOW_COLOUR; // a soft halo, so the ring is easy to follow in a dark room
  ctx.beginPath();
  ctx.arc(p.x, p.y, POINTER_R * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = POINTER_COLOUR;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, POINTER_R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = POINTER_COLOUR;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draw one frame on a canvas of `width` × `height` pixels. The Board is scaled to fit
 * and centred. With no Round (null state) only the background is drawn.
 */
export function drawBoard(ctx: Ctx2D, width: number, height: number, v: DrawView): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, width, height);
  const s = v.state;
  if (s !== null && width > 0 && height > 0) {
    const scale = Math.min(width / BOARD_W, height / BOARD_H);
    ctx.setTransform(scale, 0, 0, scale, (width - BOARD_W * scale) / 2, (height - BOARD_H * scale) / 2);
    drawBoardPanel(ctx);
    drawFields(ctx, s, v.now, v.fx);
    drawOrnament(ctx);
    drawCandle(ctx, s.candle, v.now, v.fx.flickerUntil);
    drawCostText(ctx, v.fx, v.now);
    if (s.phase === "playing") {
      drawHoldMark(ctx, s, v.now);
      drawBlanks(ctx, s);
      drawHeart(ctx, v.heartPulse);
    } else {
      if (s.phase === "won") drawGhost(ctx);
      if (s.phase === "won" || !scareRunning(v.fx, v.now)) drawName(ctx, s); // in Lost the name shows after the jump scare
    }
    drawEndText(ctx, s, v.fx, v.now);
    drawPointer(ctx, v.pointer);
  }
  ctx.restore();
}
