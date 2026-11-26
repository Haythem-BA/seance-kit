// Canvas drawing of the Candle (Requirements 1.6, 10.1, 10.3, 10.5, 10.7, 10.8, 10.9): the brass
// dish, the cream wax with drips, the wick, the three Flame_Layers on the blue base, the Glow, the
// Smoke_Wisps, the Stub with its Wick_Ember and the Cost_Text. It draws only what the `SceneFrame`
// holds, reads colours and font names from `THEME`, and reads no clock, state or random source.
// The flame's soft edge is made with radial gradients, never `ctx.filter`.
import { screenFontStack } from "../../look/look.ts";
import {
  CANDLE_BULGE,
  CANDLE_DISH_OVERHANG,
  CANDLE_DRIP_LENS,
  CANDLE_DRIP_SHARES,
  CANDLE_DRIP_WIDTHS,
  CANDLE_FLAME_SCALE,
  CANDLE_GLOW_PEAK,
  CANDLE_GLOW_RADIUS,
  CANDLE_TOP_ROUND,
  EMBER_GLOW_MIN,
  EMBER_GLOW_REST,
  EMBER_GLOW_R_MAX,
  LOST_SMOKE_BLUR,
  LOST_SMOKE_BLUR_BASE,
  LOST_SMOKE_STEPS,
  LOST_SMOKE_W,
  LOST_SMOKE_CURL,
  LOST_SMOKE_CURL_TURNS,
} from "../../look/motion.ts";
import { CANDLE_DISH_H, FLAME_CALM_H, WICK_H } from "../scene-layout.ts";
import type { Box } from "../scene-layout.ts";
import type { CandleLook, SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";
import type { SpiritBoardArt } from "../art.ts";

/** The part of a 2D canvas context the drawing uses (a fake can implement it). */
export type Ctx2D = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "lineCap"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "globalAlpha"
  | "shadowBlur"
  | "shadowColor"
  | "shadowOffsetY"
  | "save"
  | "restore"
  | "setTransform"
  | "translate"
  | "rotate"
  | "scale"
  | "fillRect"
  | "strokeRect"
  | "fillText"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "bezierCurveTo"
  | "quadraticCurveTo"
  | "arc"
  | "closePath"
  | "fill"
  | "stroke"
  | "createLinearGradient"
  | "createRadialGradient"
  | "measureText"
  | "drawImage"
>;

// ---- shapes in Board units (scale 1), before the layout scale ----
const WAX_SHADE_SHARE = 0.22; // the right part of the wax in shade
const WICK_W = 4;
const FLAME_BASE_W = 14;
const FLAME_BASE_H = 12;
// (width, height, bottom) of each Flame_Layer at 100 %: the outer is 36 × 90 units.
const LAYERS = [
  { w: 36, h: 90, colour: THEME.colours.flameOuter },
  { w: 24, h: 62, colour: THEME.colours.flameMiddle },
  { w: 12, h: 36, colour: THEME.colours.flameCore },
] as const;
const SMOKE_W = 3;
const EMBER_R = 5;
const COST_FONT_UNITS = 60;
const COST_GLOW_UNITS = 10;
const COST_FONT_MIN_UNITS = 12;
const WAX_OUTLINE_UNITS = 4;
const DISH_OUTLINE_UNITS = 4;
// The Art_Set candle (design.md "Candle_Body slices" and the Candle_Flame row of its table). The body
// picture is 256 × 391 SVG px; its rows split it into top (rim, drips, wick), middle (plain wax) and
// bottom (dish). The wick top is at row 2. The flame box is in Board units at scale 1.
const BODY_SVG_W = 256;
const BODY_TOP_ROWS = 148;
const BODY_MID_ROWS = 134;
const BODY_BOTTOM_ROWS = 109;
const BODY_W_UNITS = 150;
const BODY_WICK_ROWS = 2;
const BODY_UNITS_PER_ROW = BODY_W_UNITS / BODY_SVG_W;
const FLAME_PIC = { x: -29.3, y: -77.34, w: 59.77, h: 86.72 } as const;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

/** A teardrop standing on (0, 0), `w` wide and `h` tall, tip at (0, -h). */
function teardrop(ctx: Ctx2D, w: number, h: number): void {
  const hw = w / 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(hw * 1.1, 0, hw * 1.15, -h * 0.35, hw * 0.45, -h * 0.7);
  ctx.bezierCurveTo(hw * 0.2, -h * 0.85, 0, -h * 0.95, 0, -h);
  ctx.bezierCurveTo(0, -h * 0.95, -hw * 0.2, -h * 0.85, -hw * 0.45, -h * 0.7);
  ctx.bezierCurveTo(-hw * 1.15, -h * 0.35, -hw * 1.1, 0, 0, 0);
  ctx.closePath();
}

/** The Glow round the flame: a radial gradient that falls to nothing at its edge. */
function drawGlow(ctx: Ctx2D, cx: number, wickY: number, k: number, glow: number): void {
  const level = clamp01(glow);
  if (level <= 0) return;
  const cy = wickY - ((FLAME_CALM_H * CANDLE_FLAME_SCALE) / 2) * k;
  const r = CANDLE_GLOW_RADIUS * k;
  if (!(r > 0)) return;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, withAlpha(THEME.colours.glow, CANDLE_GLOW_PEAK * level));
  g.addColorStop(0.4, withAlpha(THEME.colours.glow, CANDLE_GLOW_PEAK * 0.4 * level));
  g.addColorStop(1, withAlpha(THEME.colours.glow, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/** One Flame_Layer with a gradient soft edge: `soft` (0 to 1) is the share of the radius that fades. */
function drawLayer(ctx: Ctx2D, w: number, h: number, colour: string, alpha: number, soft: number): void {
  const r = Math.max(w, h * 0.6) / 2;
  const cy = -h * 0.4;
  const g = ctx.createRadialGradient(0, cy, 0, 0, cy, r * 1.4);
  const solid = Math.max(0, 1 - soft);
  g.addColorStop(0, withAlpha(colour, alpha));
  g.addColorStop(Math.min(0.95, 0.7 * solid + 0.05), withAlpha(colour, alpha));
  g.addColorStop(1, withAlpha(colour, 0));
  ctx.fillStyle = g;
  teardrop(ctx, w, h);
  ctx.fill();
}

/**
 * The flame: the blue base, then the outer, middle and core layers, turned by the sway and lean
 * round the wick, scaled by the size and each layer's own squash. `flameLevel` is the brightness.
 * With the Art_Set (`art` not null) the Candle_Flame picture replaces the base and the layers: it
 * is turned the same way, scaled by the size and the outer layer's squash, and drawn at `flameLevel`.
 */
function drawFlame(ctx: Ctx2D, look: CandleLook, cx: number, wickY: number, k: number, art: SpiritBoardArt | null): void {
  const level = clamp01(look.flameLevel);
  if (level <= 0 || !(k > 0)) return;
  const f = look.flame;
  ctx.save();
  ctx.translate(cx, wickY);
  ctx.rotate(((f.sway + f.lean) * Math.PI) / 180);
  if (art !== null) {
    const outer = f.layers[0] ?? { sx: 1, sy: 1 };
    ctx.scale(k * f.size * outer.sx, k * f.size * outer.sy);
    ctx.globalAlpha = level;
    ctx.drawImage(art.candleFlame, FLAME_PIC.x, FLAME_PIC.y, FLAME_PIC.w, FLAME_PIC.h);
    ctx.restore();
    return;
  }
  ctx.scale(k * f.size * CANDLE_FLAME_SCALE, k * f.size * CANDLE_FLAME_SCALE);
  // the blue base
  const bg = ctx.createRadialGradient(0, -FLAME_BASE_H * 0.4, 0, 0, -FLAME_BASE_H * 0.4, FLAME_BASE_W * 0.7);
  bg.addColorStop(0, withAlpha(THEME.colours.flameBase, level));
  bg.addColorStop(1, withAlpha(THEME.colours.flameBase, 0));
  ctx.fillStyle = bg;
  teardrop(ctx, FLAME_BASE_W, FLAME_BASE_H * 1.6);
  ctx.fill();
  // the layers, back to front; the outer layer has the soft edge (the blur value, 0 to ~10)
  const soft = clamp01(0.35 + f.blur * 0.1);
  for (let n = 0; n < LAYERS.length; n++) {
    const L = LAYERS[n]!;
    const s = f.layers[n] ?? { sx: 1, sy: 1 };
    drawLayer(ctx, L.w * s.sx, L.h * s.sy, L.colour, level, n === 0 ? soft : 0.12);
  }
  ctx.restore();
}

/** The Smoke_Wisps: a faint wavy line rising from (cx, startY). `rise` is in Board units. */
function drawSmoke(ctx: Ctx2D, look: CandleLook, cx: number, startY: number, k: number, stub = false): void {
  for (const s of look.smoke) {
    const a = clamp01(s.alpha);
    if (a <= 0) continue;
    const top = startY - s.rise * k;
    // The Stub's wisps are blurred and curl sideways with their progress (a wisp's progress is 1 - alpha).
    const p = clamp01(1 - a);
    const dx = (s.wave + (stub ? LOST_SMOKE_CURL * Math.sin(2 * Math.PI * LOST_SMOKE_CURL_TURNS * p) * p : 0)) * k;
    ctx.save();
    if (stub) {
      ctx.shadowColor = THEME.colours.smoke;
      ctx.shadowBlur = LOST_SMOKE_BLUR * k * (LOST_SMOKE_BLUR_BASE + p);
    }
    ctx.globalAlpha = a * 0.5;
    ctx.strokeStyle = THEME.colours.smoke;
    ctx.lineWidth = (stub ? LOST_SMOKE_W : SMOKE_W) * k;
    ctx.beginPath();
    ctx.moveTo(cx, startY);
    if (stub) {
      // A wide wisp that curls along its whole length: the curl wave moves up as the wisp ages.
      for (let i = 1; i <= LOST_SMOKE_STEPS; i++) {
        const t = i / LOST_SMOKE_STEPS;
        const curl = LOST_SMOKE_CURL * Math.sin(2 * Math.PI * LOST_SMOKE_CURL_TURNS * (t + p)) * t;
        ctx.lineTo(cx + (s.wave * t + curl) * k, startY + (top - startY) * t);
      }
    } else {
      ctx.quadraticCurveTo(cx + dx * 2, (startY + top) / 2, cx + dx, top);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * The lit part of a candle, shared with the Lobby_Candle: Glow, Smoke_Wisps and flame, with the
 * wick top at (cx, wickY) and `k` CSS pixels per Board unit. Smoke leaves the flame tip while the
 * flame shows and the wick otherwise.
 */
export function drawFlameLook(ctx: Ctx2D, look: CandleLook, cx: number, wickY: number, k: number, art: SpiritBoardArt | null): void {
  drawGlow(ctx, cx, wickY, k, look.glow);
  const tip = look.flameLevel > 0 ? wickY - FLAME_CALM_H * CANDLE_FLAME_SCALE * k : wickY;
  drawSmoke(ctx, look, cx, tip, k);
  drawFlame(ctx, look, cx, wickY, k, art);
}

/** The dish, the wax with its drips and the wick of a candle in `box`. Returns nothing. */
function drawWax(ctx: Ctx2D, c: NonNullable<SceneFrame["candle"]>, k: number): void {
  const b = c.box;
  const bottom = b.y + b.h;
  const dishH = CANDLE_DISH_H * k;
  // the brass dish holder: a bowl wider at the rim than at the foot, with a lighter rim line
  const dx = b.x - CANDLE_DISH_OVERHANG * k;
  const dw = b.w + 2 * CANDLE_DISH_OVERHANG * k;
  const dy = bottom - dishH;
  const foot = dw * 0.12;
  ctx.fillStyle = THEME.colours.pumpkinDark;
  ctx.beginPath();
  ctx.moveTo(dx, dy);
  ctx.lineTo(dx + dw, dy);
  ctx.quadraticCurveTo(dx + dw - foot * 0.2, bottom, dx + dw - foot, bottom);
  ctx.lineTo(dx + foot, bottom);
  ctx.quadraticCurveTo(dx + foot * 0.2, bottom, dx, dy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = THEME.colours.ink;
  ctx.lineWidth = DISH_OUTLINE_UNITS * k;
  ctx.stroke();
  ctx.fillStyle = THEME.colours.pumpkin;
  ctx.fillRect(dx, dy, dw, Math.max(1, 3 * k));
  // the cream wax stands on the dish: rounded top, a slight bulge at the middle
  const waxH = Math.max(0, c.waxHeight);
  const top = bottom - dishH - waxH;
  const wb = top + waxH;
  const inset = CANDLE_BULGE * k;
  const round = Math.max(0, Math.min(CANDLE_TOP_ROUND * k, waxH / 2, b.w / 2 - inset));
  const mid = (top + round + wb) / 2;
  const left = b.x + inset;
  const right = b.x + b.w - inset;
  const bodyPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(left, wb);
    ctx.quadraticCurveTo(b.x - inset, mid, left, top + round);
    ctx.quadraticCurveTo(left, top, left + round, top);
    ctx.lineTo(right - round, top);
    ctx.quadraticCurveTo(right, top, right, top + round);
    ctx.quadraticCurveTo(b.x + b.w + inset, mid, right, wb);
    ctx.closePath();
  };
  ctx.fillStyle = THEME.colours.wax;
  bodyPath();
  ctx.fill();
  // the right part in shade
  const shadeW = b.w * WAX_SHADE_SHARE;
  const shade = ctx.createLinearGradient(b.x + b.w - shadeW - inset, 0, b.x + b.w, 0);
  shade.addColorStop(0, withAlpha(THEME.colours.waxShade, 0));
  shade.addColorStop(1, withAlpha(THEME.colours.waxShade, 1));
  ctx.fillStyle = shade;
  bodyPath();
  ctx.fill();
  // the wax outline, drawn over the shade so the edge stays ink
  ctx.strokeStyle = THEME.colours.ink;
  ctx.lineWidth = WAX_OUTLINE_UNITS * k;
  bodyPath();
  ctx.stroke();
  // the drips: rounded runs down the wax from its top edge, with a faint edge so they read
  for (let n = 0; n < CANDLE_DRIP_SHARES.length; n++) {
    const h = Math.min((CANDLE_DRIP_LENS[n] ?? 0) * k, waxH);
    const w = (CANDLE_DRIP_WIDTHS[n] ?? 0) * k;
    const x = b.x + b.w * (CANDLE_DRIP_SHARES[n] ?? 0);
    const y0 = top + round * 0.5;
    ctx.fillStyle = THEME.colours.wax;
    ctx.fillRect(x - w / 2, y0, w, Math.max(0, h - round * 0.5));
    ctx.beginPath();
    ctx.arc(x, top + h, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withAlpha(THEME.colours.waxShade, 1);
    ctx.fillRect(x + w / 2 - Math.max(1, k), y0, Math.max(1, k), Math.max(0, h - round * 0.5));
  }
  // the wick
  ctx.fillStyle = THEME.colours.crack;
  ctx.fillRect(b.x + b.w / 2 - (WICK_W * k) / 2, c.wickY, WICK_W * k, WICK_H * k);
}

/**
 * The Candle_Body picture in three slices (design.md "Candle_Body slices"): the top slice (rim,
 * drips, wick) under the wick top, the bottom slice (dish) on the candle base, and the plain wax
 * stretched between them. When the candle is shorter than the two end slices, the middle is
 * skipped and both end slices shrink in height so the wick top stays at `c.wickY`.
 */
function drawCandleBody(ctx: Ctx2D, body: CanvasImageSource, c: NonNullable<SceneFrame["candle"]>, k: number): void {
  const bottom = c.box.y + c.box.h;
  const top = c.wickY - BODY_WICK_ROWS * BODY_UNITS_PER_ROW * k;
  const total = bottom - top;
  let topH = BODY_TOP_ROWS * BODY_UNITS_PER_ROW * k;
  let botH = BODY_BOTTOM_ROWS * BODY_UNITS_PER_ROW * k;
  let midH = total - topH - botH;
  if (midH <= 0) {
    const f = total / (topH + botH);
    topH *= f;
    botH *= f;
    midH = 0;
  }
  const w = BODY_W_UNITS * k;
  const x = c.box.x + c.box.w / 2 - w / 2;
  ctx.drawImage(body, 0, 0, BODY_SVG_W, BODY_TOP_ROWS, x, top, w, topH);
  if (midH > 0) ctx.drawImage(body, 0, BODY_TOP_ROWS, BODY_SVG_W, BODY_MID_ROWS, x, top + topH, w, midH);
  ctx.drawImage(body, 0, BODY_TOP_ROWS + BODY_MID_ROWS, BODY_SVG_W, BODY_BOTTOM_ROWS, x, bottom - botH, w, botH);
}

/** The Wick_Ember: a glowing dot on the wick top, `level` in [0, 1]. */
function drawEmber(ctx: Ctx2D, cx: number, y: number, k: number, level: number): void {
  const a = clamp01(level);
  if (a <= 0 || !(k > 0)) return;
  // The glow breathes: its radius grows from rest up to EMBER_GLOW_R_MAX times that, its opacity from
  // EMBER_GLOW_MIN of the peak to the peak. The radius stays inside the 30 × 30 unit red box.
  const r = EMBER_R * k * EMBER_GLOW_REST * (1 + (EMBER_GLOW_R_MAX - 1) * a);
  const glowA = EMBER_GLOW_MIN + (1 - EMBER_GLOW_MIN) * a;
  const g = ctx.createRadialGradient(cx, y, 0, cx, y, r);
  g.addColorStop(0, withAlpha(THEME.colours.wickEmber, glowA));
  g.addColorStop(1, withAlpha(THEME.colours.wickEmber, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** The Cost_Text, right-aligned in its box, in danger red, centred on `y` (Requirement 10.9). */
function drawCostText(ctx: Ctx2D, text: string, box: Box, y: number, k: number): void {
  if (text === "" || !(k > 0)) return;
  const stack = screenFontStack();
  let size = COST_FONT_UNITS * k;
  const min = COST_FONT_MIN_UNITS * k;
  ctx.font = `700 ${size}px ${stack}`;
  const w = ctx.measureText(text).width; // measured each frame, so a font that just loaded is used
  const glow = COST_GLOW_UNITS * k;
  const fit = box.w - 2 * glow;
  if (w > fit && w > 0) {
    size = Math.max(min, (size * fit) / w);
    ctx.font = `700 ${size}px ${stack}`;
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = THEME.colours.danger;
  // a steady shadow: no function of time, so it adds no flash
  ctx.shadowColor = THEME.colours.room;
  ctx.shadowBlur = glow;
  ctx.fillText(text, box.x + box.w - glow, y);
}

/** Draws the Candle and the Cost_Text of this frame. Draws nothing for a part the frame lacks. With `art` the Candle_Body and the Candle_Flame are pictures; with `null` the code candle is drawn (the Fallback). */
export function drawCandle(ctx: Ctx2D, scene: SceneFrame, art: SpiritBoardArt | null): void {
  const c = scene.candle;
  const k = scene.layout.scale;
  if (c !== undefined && k > 0) {
    ctx.save();
    const cx = c.box.x + c.box.w / 2;
    if (art !== null) drawCandleBody(ctx, art.candleBody, c, k);
    else drawWax(ctx, c, k);
    if (c.lit) {
      drawFlameLook(ctx, c, cx, c.wickY, k, art);
    } else {
      // the Stub: Smoke_Wisps rise from the wick and the Wick_Ember pulses on it
      drawSmoke(ctx, c, cx, c.wickY, k, true);
      drawEmber(ctx, cx, c.wickY, k, c.ember ?? 0);
    }
    ctx.restore();
  }
  const t = scene.costText;
  if (t !== undefined && t !== null && k > 0) {
    // halfway between the wax top and the top of the flame at Drawn_Intensity 0
    const waxTop = c !== undefined ? c.wickY + WICK_H * k : t.box.y + t.box.h / 2;
    const y = c !== undefined ? waxTop - ((WICK_H + FLAME_CALM_H) / 2) * k : waxTop;
    ctx.save();
    drawCostText(ctx, t.text, t.box, y, k);
    ctx.restore();
  }
}
