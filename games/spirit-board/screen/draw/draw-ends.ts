// Canvas drawing of the end looks: the Ghost_Figure and the Won text of Won, "The candle died" of
// Lost, and the jump scare face (Requirements 13.2, 13.3, 14.1, 14.6). It draws only what the
// `SceneFrame` holds, reads colours and font names from `THEME`, and reads no clock, state or
// random source. The Ghost_Name in the blanks is drawn with the blanks row, not here.
import { JUMP_SCARE_MS } from "../../constants.ts";
import type { Ctx2D } from "./draw-candle.ts";
import { screenFontStack } from "../../look/look.ts";
import {
  GHOST_BLUR,
  GHOST_EYE_SOFT,
  GHOST_GLOW_BLUR,
  GHOST_EDGE_ALPHA,
  GHOST_EYE_STRETCH,
  GHOST_HALO_NAME_GAP,
  GHOST_HALO_PEAK,
  GHOST_HALO_REACH,
  LOST_TEXT_SHADOW_BLUR,
  LOST_TEXT_SHADOW_DY,
  SCARE_HEAD_RATIO,
  SCARE_PIN_R,
  SCARE_RISE_MS,
  SCARE_SCALE_END,
  SCARE_SCALE_PEAK,
  SCARE_SCALE_START,
  SCARE_SHAKE_LOOP_MS,
  SCARE_SHAKE_PX,
  SCARE_VIGNETTE_INNER,
  WON_TEXT_GLOW_BLUR,
} from "../../look/motion.ts";
import type { SceneFrame, TextLook } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";
import type { SpiritBoardArt } from "../art.ts";

/** The part of a 2D canvas context the jump scare uses. */
export type ScareCtx = Pick<
  Ctx2D,
  | "fillStyle"
  | "save"
  | "restore"
  | "setTransform"
  | "translate"
  | "scale"
  | "fillRect"
  | "beginPath"
  | "arc"
  | "fill"
  | "createRadialGradient"
  | "drawImage"
>;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

/** The Ghost_Figure design units: its path, eyes and cheeks are drawn in a 150 × 340 box. */
const GHOST_PATH_W = 150;
const GHOST_PATH_H = 340;
const EYE_RX = 12; // eye radius across, in design units
const EYE_Y = 68;
const EYE_XS = [51, 99] as const;
const DOT_R = 4; // the small ghostWhite highlight in each eye
const DOT_DX = 4;
const DOT_DY = -5;
const MOUTH_W = 6; // smile stroke width
const CHEEK_R = 11;
const CHEEK_Y = 94;
const CHEEK_XS = [28, 122] as const;
const CHEEK_ALPHA = 0.55;
// the ghost picture's box, in units of the Ghost_Figure box scaled by k (design.md, Ghost_Figure)
const GHOST_ART_Y = 86.67;
const GHOST_ART_W = 150;
const GHOST_ART_H = 166.67;

/**
 * The Ghost_Figure: a tall soft sheet in `box`, moved up by `offset` and drawn at `opacity`, with a cold
 * glow, a big cold halo behind it, round dark eyes with a small highlight, a smile arc and two cheeks. The
 * sheet ends in one smooth tail that curves to a point. The halo stops above the Ghost_Name row, so it covers no text.
 */
function drawGhostFigure(ctx: Ctx2D, scene: SceneFrame, g: NonNullable<SceneFrame["ghost"]>, art: SpiritBoardArt | null): void {
  const a = clamp01(g.opacity);
  const { x, w, h } = g.box;
  const y = g.box.y - (Number.isFinite(g.offset) ? g.offset : 0);
  if (!(a > 0) || !(w > 0) || !(h > 0)) return;
  const k = scene.layout.scale > 0 ? scene.layout.scale : 1;
  const bottom = y + h;
  const sx = w / GHOST_PATH_W;
  const sy = h / GHOST_PATH_H;
  const P = (px: number, py: number): [number, number] => [x + px * sx, y + py * sy];
  ctx.save();
  // The halo: a radial gradient centred on the sheet, cut off above the Ghost_Name row.
  const names = scene.ghostName?.underlines ?? [];
  const size = (scene.letters?.[0]?.size ?? 0) || GHOST_HALO_REACH * k; // no letters: keep a gap the size of the reach
  const rowTop = names.length > 0 ? Math.min(...names.map((u) => u.y)) - size * GHOST_HALO_NAME_GAP : y + h;
  const halo = GHOST_HALO_PEAK * clamp01(g.halo);
  const reach = Math.max(w, h) / 2 + GHOST_HALO_REACH * k;
  const cx = x + w / 2;
  // The centre moves up where needed so the gradient reaches 0 at rowTop: no hard edge at the cut.
  const cy = Math.min(y + h / 2, rowTop - reach);
  const top = Math.max(0, cy - reach);
  if (halo > 0 && rowTop > top) {
    const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
    hg.addColorStop(0, withAlpha(THEME.colours.ghostHalo, halo));
    hg.addColorStop(1, withAlpha(THEME.colours.ghostHalo, 0));
    ctx.fillStyle = hg;
    ctx.fillRect(cx - reach, top, reach * 2, rowTop - top);
  }
  ctx.globalAlpha = a;
  if (art !== null) {
    // the picture in its box: the code sheet, eyes, smile and cheeks are not drawn
    ctx.drawImage(art.ghost, x, y + GHOST_ART_Y * k, GHOST_ART_W * k, GHOST_ART_H * k);
    ctx.restore();
    return;
  }
  const fade = ctx.createLinearGradient(0, y, 0, bottom);
  fade.addColorStop(0, withAlpha(g.colour, 1));
  fade.addColorStop(0.7, withAlpha(g.colour, 0.8));
  fade.addColorStop(1, withAlpha(g.colour, 0));
  const sheet = (): void => {
    const [x0, y0] = P(0, 150);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(...P(0, 30), ...P(30, 0), ...P(75, 0)); // left side and dome
    ctx.bezierCurveTo(...P(120, 0), ...P(150, 30), ...P(150, 150)); // dome and right side
    ctx.bezierCurveTo(...P(150, 215), ...P(138, 262), ...P(112, 300)); // right side to the tail
    ctx.bezierCurveTo(...P(100, 318), ...P(92, 330), ...P(96, 340)); // the tail tip
    ctx.bezierCurveTo(...P(70, 318), ...P(44, 286), ...P(22, 240)); // left side of the tail
    ctx.bezierCurveTo(...P(8, 210), ...P(0, 182), ...P(0, 150)); // left side
    ctx.closePath();
  };
  // The sheet with its cold glow, then a soft edge.
  ctx.shadowColor = THEME.colours.ghostGlow;
  ctx.shadowBlur = GHOST_GLOW_BLUR * k;
  ctx.fillStyle = fade;
  sheet();
  ctx.fill();
  ctx.shadowColor = g.colour;
  ctx.shadowBlur = GHOST_BLUR * k;
  ctx.strokeStyle = withAlpha(g.colour, GHOST_EDGE_ALPHA);
  ctx.lineWidth = GHOST_BLUR * k;
  sheet();
  ctx.stroke();
  // Dark eyes with a small highlight, and a smile arc; then two cheeks with no soft edge.
  ctx.shadowColor = THEME.colours.ghostEye;
  ctx.shadowBlur = GHOST_EYE_SOFT * k;
  ctx.fillStyle = THEME.colours.ghostEye;
  for (const ex of EYE_XS) {
    const [cx, cy] = P(ex, EYE_Y);
    const rx = EYE_RX * sx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, rx * GHOST_EYE_STRETCH);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.shadowBlur = 0;
    ctx.fillStyle = THEME.colours.ghostWhite;
    const [dx, dy] = P(ex + DOT_DX, EYE_Y + DOT_DY);
    ctx.beginPath();
    ctx.arc(dx, dy, DOT_R * sx, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = THEME.colours.ghostEye;
    ctx.shadowBlur = GHOST_EYE_SOFT * k;
  }
  ctx.strokeStyle = THEME.colours.ghostEye;
  ctx.lineWidth = MOUTH_W * sx;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(...P(58, 98));
  ctx.quadraticCurveTo(...P(75, 118), ...P(92, 98));
  ctx.stroke();
  ctx.lineCap = "butt";
  // the cheeks: soft pink, no soft edge
  ctx.shadowBlur = 0;
  ctx.fillStyle = withAlpha(THEME.colours.ghostBlush, CHEEK_ALPHA);
  for (const cxk of CHEEK_XS) {
    const [cx, cy] = P(cxk, CHEEK_Y);
    ctx.beginPath();
    ctx.arc(cx, cy, CHEEK_R * sx, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** One line of text centred on (x, y); the size shrinks to fit `maxW` when the line is wider. */
function drawLine(
  ctx: Ctx2D,
  t: TextLook,
  weight: number,
  maxW: number,
  shadow?: { colour: string; blur: number; dy: number },
): void {
  if (t.text === "" || !(t.size > 0)) return;
  const stack = screenFontStack();
  let size = t.size;
  ctx.font = `${weight} ${size}px ${stack}`;
  const w = ctx.measureText(t.text).width; // measured each frame, so a font that just loaded is used
  if (w > maxW && maxW > 0 && w > 0) {
    size = (size * maxW) / w;
    ctx.font = `${weight} ${size}px ${stack}`;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = t.colour;
  if (shadow !== undefined) {
    // set once per call, no function of time
    ctx.shadowColor = shadow.colour;
    ctx.shadowBlur = shadow.blur;
    ctx.shadowOffsetY = shadow.dy;
  }
  ctx.fillText(t.text, t.x, t.y);
}

/** Draws the end looks of this frame. Draws nothing for a part the frame lacks. With `art` the Ghost_Figure is the picture; the Won and Lost text stay as they are. */
export function drawEnds(ctx: Ctx2D, scene: SceneFrame, art: SpiritBoardArt | null): void {
  const maxW = scene.layout.win.w * 0.9;
  ctx.save();
  const k = scene.layout.scale > 0 ? scene.layout.scale : 1;
  if (scene.ghost !== undefined) drawGhostFigure(ctx, scene, scene.ghost, art);
  if (scene.wonText !== undefined) {
    ctx.save();
    drawLine(ctx, scene.wonText, WON_TEXT_WEIGHT, maxW, { colour: THEME.colours.wonTextGlow, blur: WON_TEXT_GLOW_BLUR * k, dy: 0 });
    ctx.restore();
  }
  if (scene.lostText !== undefined) {
    ctx.save();
    drawLine(ctx, scene.lostText, LOST_TEXT_WEIGHT, maxW, {
      colour: THEME.colours.lostTextShadow,
      blur: LOST_TEXT_SHADOW_BLUR * k,
      dy: LOST_TEXT_SHADOW_DY * k,
    });
    ctx.restore();
  }
  ctx.restore();
}

const WON_TEXT_WEIGHT = 600; // Screen_Font, no italic
const LOST_TEXT_WEIGHT = 700; // Screen_Font

const SCARE_IMAGE_W = 1376; // used when the image reports no size
const SCARE_IMAGE_H = 768;

/** The lurch scale `sinceMs` after the scare starts: a fast ease-out rise, then a slow creep. */
function scareScale(sinceMs: number): number {
  const t = Number.isFinite(sinceMs) ? Math.max(0, sinceMs) : 0;
  if (t < SCARE_RISE_MS) {
    const u = 1 - t / SCARE_RISE_MS;
    return SCARE_SCALE_START + (SCARE_SCALE_PEAK - SCARE_SCALE_START) * (1 - u * u);
  }
  const creep = clamp01((t - SCARE_RISE_MS) / (JUMP_SCARE_MS - SCARE_RISE_MS));
  return SCARE_SCALE_PEAK + (SCARE_SCALE_END - SCARE_SCALE_PEAK) * creep;
}

/** A filled ellipse centred on (cx, cy) with radii rx and ry. */
function ellipse(ctx: ScareCtx, cx: number, cy: number, rx: number, ry: number, fill: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The simple dark code face, centred on (cx, cy) and `bh` tall at most. */
function drawFallbackFace(ctx: ScareCtx, cx: number, cy: number, bh: number): void {
  const hh = bh * 0.45;
  const hw = hh / SCARE_HEAD_RATIO;
  const bg = THEME.colours.scareBg;
  ellipse(ctx, cx, cy, hw, hh, THEME.colours.scareFace);
  // The head fades radially into black.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(hw, hh);
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0.3, withAlpha(bg, 0));
  fade.addColorStop(1, withAlpha(bg, 1));
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ellipse(ctx, cx, cy - hh * 0.4, hw * 0.7, hh * 0.05, THEME.colours.scareHighlight); // brow
  ellipse(ctx, cx, cy + hh * 0.05, hw * 0.08, hh * 0.2, THEME.colours.scareHighlight); // nose
  for (const sx of [-1, 1]) {
    const ex = cx + sx * hw * 0.42;
    const ey = cy - hh * 0.2;
    ellipse(ctx, ex, ey, hw * 0.25, hh * 0.1, THEME.colours.scareDark); // socket
    ellipse(ctx, ex + hw * 0.05, ey - hw * 0.03, hw * SCARE_PIN_R, hw * SCARE_PIN_R, THEME.colours.scareEye); // pinprick
  }
  ellipse(ctx, cx, cy + hh * 0.55, hw * 0.25, hh * 0.22, THEME.colours.scareDark); // long mouth
}

/**
 * The jump scare on a canvas of `width` × `height` CSS pixels (device pixels = CSS × `dpr`), `sinceMs` after it started.
 * The whole canvas is filled with `scareBg`, then `image` (or a simple dark face when it is null) is drawn
 * fitted, centred and lurching, under a radial vignette squashed to its box. It draws no text and reads no clock or state.
 */
export function drawScare(
  ctx: ScareCtx,
  width: number,
  height: number,
  dpr = 1,
  sinceMs = 0,
  image: HTMLImageElement | null = null,
): void {
  const d = dpr > 0 ? dpr : 1;
  ctx.save();
  ctx.setTransform(d, 0, 0, d, 0, 0); // `width` and `height` are CSS pixels
  ctx.fillStyle = THEME.colours.scareBg;
  ctx.fillRect(0, 0, width, height);
  if (width > 0 && height > 0) {
    const t = Number.isFinite(sinceMs) ? Math.max(0, sinceMs) : 0;
    const iw = image !== null && image.naturalWidth > 0 ? image.naturalWidth : SCARE_IMAGE_W;
    const ih = image !== null && image.naturalHeight > 0 ? image.naturalHeight : SCARE_IMAGE_H;
    const fit = Math.min(width / iw, height / ih) * scareScale(t);
    const bw = iw * fit;
    const bh = ih * fit;
    const phase = (2 * Math.PI * t) / SCARE_SHAKE_LOOP_MS;
    const cx = width / 2 + SCARE_SHAKE_PX * Math.sin(phase);
    const cy = height / 2 + SCARE_SHAKE_PX * Math.sin(phase * 2);
    if (image !== null) ctx.drawImage(image, cx - bw / 2, cy - bh / 2, bw, bh);
    else drawFallbackFace(ctx, cx, cy, bh);
    // The vignette, squashed to the image's box: clear inside, opaque `scareBg` at the edge.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(bw / 2, bh / 2);
    const v = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    v.addColorStop(SCARE_VIGNETTE_INNER, withAlpha(THEME.colours.scareBg, 0));
    v.addColorStop(1, withAlpha(THEME.colours.scareBg, 1));
    ctx.fillStyle = v;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  ctx.restore();
}
