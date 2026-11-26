// Canvas drawing of the Board (Requirements 1.6, 5.7, 8.1 to 8.6, 8.11, 8.12, 12.4, 22.6), inside the
// Board_Shake transform: the wood panel with its cached grain, the double brass border, Cracks,
// Wood_Face, hold mark, wrong flash, the letters (each with its Letter_Jitter offset and a cached
// glow), YES and NO, the moon ornament, the divider with its diamond, the blanks, the Spelled_Letters
// and the Ghost_Name letters of Won and Lost. No frame, plate or outline is drawn round any Letter_Field.
// It draws only what the `SceneFrame` holds, reads colours and font names from `THEME`, and reads no
// clock, state or random source. The grain and the glow images are made once per layout and per font
// load in offscreen canvases and copied with `drawImage`.
import { BOARD_H, BOARD_W } from "../../rules/board.ts";
import type { Ctx2D } from "./draw-candle.ts";
import { screenFontStack } from "../../look/look.ts";
import { CRACK_GLOW_BLUR, CRACK_LINE_SHARE, CRACK_LINE_W } from "../../look/motion.ts";
import type { LetterLook, SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";
import type { SpiritBoardArt } from "../art.ts";

/** The 2D context the Board drawing uses: the shared subset plus `clip`. */
export type BoardCtx = Ctx2D & Pick<CanvasRenderingContext2D, "clip">;

/** What changes the cached images: the device pixel ratio and a counter that rises when a font loads. */
export type BoardDrawOptions = { dpr?: number; fontEpoch?: number };

// ---- shapes in Board units (scale 1) ----
const PANEL_RADIUS = 32;
const PANEL_SHADOW_DY = 12; // the panel's drop shadow sits this far below the wood
const PANEL_EDGE_W = 5; // the dark edge round the wood
const BORDER_OUTER_INSET = 16;
const BORDER_OUTER_W = 6;
const BORDER_GLOW_BLUR = 12;
const BORDER_GLOW_ALPHA = 0;
const GRAIN_PITCH = 110;
const GRAIN_WANDER = 14;
const GRAIN_MIN_ALPHA = 0.3;
const GRAIN_ALPHA_SPAN = 0.25;
const GRAIN_MIN_W = 3;
const LIGHT_X = 0.82; // centre of the lighter wood, as a share of the width (the Candle side)
const LIGHT_Y = 0.62; // and of the height
const LIGHT_REACH = 0.75; // its radius, as a share of the width
const VIGNETTE_INNER = 0.45; // share of the half-diagonal that stays clear of the dark edge
const HASH_MUL = 2654435761;
const HASH_RANGE = 4294967296;
const LETTER_GLOW_BLUR = 0.3; // share of the font size
const LETTER_GLOW_SPAN = 2; // glow image side, in font sizes
const HOLD_ALPHA = 0.6;
const YES_NO_SHARE = 0.7; // YES and NO font size, as a share of the letter size
const CRACK_W = 2;
const CRACK_GLOW_W = 6;
const BLANK_W = 5;
const SPELLED_LIFT = 6; // gap between a Spelled_Letter and its underline
const MOON_X = 500;
const MOON_Y = 520;
const MOON_R = 24;
const STAR_R = 2.5;
const STARS = [
  { x: 34, y: -14 },
  { x: 48, y: 12 },
] as const;
const MOON_LINE_FROM = 75;
const MOON_LINE_TO = 200;
const ORNAMENT_LINE_W = 3;
const DIVIDER_Y = 300;
const DIVIDER_HALF = 200;
const DIVIDER_GAP = 14;
const DIVIDER_DIAMOND = 8;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

/** A repeatable pseudo-random number in [0, 1) from an index. */
function hash01(i: number): number {
  return ((Math.imul(i + 1, HASH_MUL) >>> 0) % HASH_RANGE) / HASH_RANGE;
}

// ---- offscreen images ----

type Surface = { width: number; height: number; getContext(id: "2d"): unknown };

function makeSurface(w: number, h: number): Surface | null {
  if (!(w > 0) || !(h > 0)) return null;
  const pw = Math.ceil(w);
  const ph = Math.ceil(h);
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(pw, ph);
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = pw;
    c.height = ph;
    return c;
  }
  return null;
}

const imageOf = (s: Surface): CanvasImageSource => s as unknown as CanvasImageSource;

type Cache = { layoutKey: string; grain: Map<string, Surface | null>; glow: Map<string, Surface | null> };
const cache: Cache = { layoutKey: "", grain: new Map(), glow: new Map() };

/** Drops every cached image when the layout, pixel ratio or font load changed. */
function syncCache(key: string): void {
  if (cache.layoutKey === key) return;
  cache.layoutKey = key;
  cache.grain.clear();
  cache.glow.clear();
}

// ---- panel ----

function roundedPath(ctx: BoardCtx, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.lineTo(x + w - q, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + q);
  ctx.lineTo(x + w, y + h - q);
  ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  ctx.lineTo(x + q, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - q);
  ctx.lineTo(x, y + q);
  ctx.quadraticCurveTo(x, y, x + q, y);
  ctx.closePath();
}

/** The wood and its fine vertical grain, painted with the panel's top-left corner at (0, 0). */
function paintWood(ctx: BoardCtx, w: number, h: number, colour: string, k: number): void {
  ctx.save();
  roundedPath(ctx, 0, 0, w, h, PANEL_RADIUS * k);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.clip();
  // The cold Lost Board has no warm grain and no candle light (the agreed Lost look).
  const warm = colour !== THEME.colours.woodLost;
  const pitch = GRAIN_PITCH * k;
  const n = warm ? Math.ceil(w / pitch) : 0;
  ctx.strokeStyle = THEME.colours.woodGrainLine;
  for (let i = 0; i < n; i++) {
    const x = (i + hash01(i)) * pitch;
    const wander = (hash01(i + n) - 0.5) * 2 * GRAIN_WANDER * k;
    ctx.globalAlpha = GRAIN_MIN_ALPHA + hash01(i + 2 * n) * GRAIN_ALPHA_SPAN;
    ctx.lineWidth = (GRAIN_MIN_W + hash01(i + 3 * n)) * k;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + wander, h / 2, x, h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Lighter wood on the side nearest the Candle.
  const light = ctx.createRadialGradient(w * LIGHT_X, h * LIGHT_Y, 0, w * LIGHT_X, h * LIGHT_Y, w * LIGHT_REACH);
  light.addColorStop(0, THEME.colours.woodLight);
  light.addColorStop(1, withAlpha(THEME.colours.woodLight, 0));
  ctx.fillStyle = light;
  if (warm) ctx.fillRect(0, 0, w, h);
  // Darker edges (vignette).
  const half = Math.hypot(w, h) / 2;
  const edge = ctx.createRadialGradient(w / 2, h / 2, half * VIGNETTE_INNER, w / 2, h / 2, half);
  edge.addColorStop(0, withAlpha(THEME.colours.woodEdge, 0));
  edge.addColorStop(1, THEME.colours.woodEdge);
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawPanel(ctx: BoardCtx, scene: SceneFrame, board: NonNullable<SceneFrame["board"]>, dpr: number, art: SpiritBoardArt | null): void {
  const { x, y, w, h } = board.box;
  const k = scene.layout.scale;
  const key = `${board.colour}|${w}|${h}`;
  // The drop shadow: one rounded rect of the panel size, moved down, drawn before the wood.
  ctx.save();
  roundedPath(ctx, x, y + PANEL_SHADOW_DY * k, w, h, PANEL_RADIUS * k);
  ctx.fillStyle = THEME.colours.shadow;
  ctx.fill();
  ctx.restore();
  if (art !== null) {
    // The Art_Set is loaded: the picture covers the whole Board box, in Board units from its origin.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.drawImage(art.board, 0, 0, BOARD_W, BOARD_H);
    ctx.restore();
  } else {
    let img = cache.grain.get(key);
    if (img === undefined) {
      img = makeSurface(w * dpr, h * dpr);
      const c = img?.getContext("2d") as BoardCtx | null | undefined;
      if (img !== null && c !== null && c !== undefined) {
        c.scale(dpr, dpr);
        paintWood(c, w, h, board.colour, k);
      } else img = null;
      cache.grain.set(key, img);
    }
    if (img !== null) ctx.drawImage(imageOf(img), x, y, w, h);
    else {
      ctx.save();
      ctx.translate(x, y);
      paintWood(ctx, w, h, board.colour, k);
      ctx.restore();
    }
  }
  // The dark edge round the wood: ink, or the Lost room colour on the Lost Board.
  ctx.save();
  ctx.strokeStyle = board.colour === THEME.colours.woodLost ? THEME.colours.roomLost : THEME.colours.ink;
  ctx.lineWidth = PANEL_EDGE_W * k;
  roundedPath(ctx, x, y, w, h, PANEL_RADIUS * k);
  ctx.stroke();
  ctx.restore();
  // The brass border is code only: with the Art_Set the picture has its own border.
  if (art !== null) return;
  // The brass border with a glow (the glow is off: BORDER_GLOW_ALPHA is 0).
  ctx.save();
  ctx.strokeStyle = board.ornament;
  ctx.shadowColor = withAlpha(board.ornament, BORDER_GLOW_ALPHA);
  ctx.shadowBlur = BORDER_GLOW_BLUR * k;
  ctx.lineWidth = BORDER_OUTER_W * k;
  const o = BORDER_OUTER_INSET * k;
  roundedPath(ctx, x + o, y + o, w - 2 * o, h - 2 * o, PANEL_RADIUS * k);
  ctx.stroke();
  ctx.restore();
}

// ---- wear and feedback ----

function drawCracks(ctx: BoardCtx, scene: SceneFrame, cr: NonNullable<SceneFrame["cracks"]>): void {
  const b = scene.layout.board;
  const k = scene.layout.scale;
  const trace = (): void => {
    ctx.beginPath();
    for (const path of cr.paths) {
      path.forEach((p, i) => {
        if (i === 0) ctx.moveTo(b.x + p.x * k, b.y + p.y * k);
        else ctx.lineTo(b.x + p.x * k, b.y + p.y * k);
      });
    }
  };
  ctx.save();
  // The dark line first, for shape; then a wide soft glow; then the thin bright line on top.
  // Both glow passes use `crackGlow` at the frame's glow opacity, which never passes the cap.
  ctx.globalAlpha = clamp01(cr.opacity);
  ctx.strokeStyle = THEME.colours.crack;
  ctx.lineWidth = CRACK_W * k;
  trace();
  ctx.stroke();
  if (cr.glow > 0) {
    ctx.globalAlpha = clamp01(cr.glow);
    ctx.strokeStyle = THEME.colours.crackGlow;
    ctx.shadowColor = THEME.colours.crackGlow;
    ctx.shadowBlur = CRACK_GLOW_BLUR * k;
    ctx.lineWidth = CRACK_GLOW_W * 2 * k;
    trace();
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  // The thin bright line is steady (it follows the Crack opacity, not the Beat), so it adds no
  // brightness change; it keeps the Cracks visible on video between the glow pulses.
  ctx.globalAlpha = clamp01(cr.opacity) * CRACK_LINE_SHARE;
  ctx.strokeStyle = THEME.colours.crackGlow;
  ctx.lineWidth = CRACK_LINE_W * k;
  trace();
  ctx.stroke();
  ctx.restore();
}

function drawBox(ctx: BoardCtx, box: { x: number; y: number; w: number; h: number }, colour: string, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.fillStyle = colour;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.restore();
}

// ---- text ----

function glowImage(ctx: BoardCtx, text: string, size: number, dpr: number): void {
  const side = size * LETTER_GLOW_SPAN;
  const key = `${text}|${Math.round(size * 100)}`;
  let img = cache.glow.get(key);
  if (img === undefined) {
    img = makeSurface(side * dpr, side * dpr);
    const c = img?.getContext("2d") as BoardCtx | null | undefined;
    if (img !== null && c !== null && c !== undefined) {
      c.scale(dpr, dpr);
      c.font = `600 ${size}px ${screenFontStack()}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = THEME.colours.letterGlow;
      c.shadowColor = THEME.colours.letterGlow;
      c.shadowBlur = size * LETTER_GLOW_BLUR;
      c.fillText(text, side / 2, side / 2);
    } else img = null;
    cache.glow.set(key, img);
  }
  if (img !== null) ctx.drawImage(imageOf(img), -side / 2, -side / 2, side, side);
}

/** One glyph centred on (x, y), with the cached glow behind it when `glow` is set. */
function drawGlyph(
  ctx: BoardCtx,
  text: string,
  at: { x: number; y: number; size: number; colour: string },
  glow: boolean,
  dpr: number,
  jitter?: { dx: number; dy: number; rot: number },
): void {
  ctx.save();
  ctx.translate(at.x + (jitter?.dx ?? 0), at.y + (jitter?.dy ?? 0));
  if (jitter !== undefined) ctx.rotate((jitter.rot * Math.PI) / 180);
  if (glow) glowImage(ctx, text, at.size, dpr);
  ctx.font = `600 ${at.size}px ${screenFontStack()}`; // set each frame, so a font that just loaded is used
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = at.colour;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawLetter(ctx: BoardCtx, l: LetterLook, dpr: number): void {
  if (l.id === "YES" || l.id === "NO") {
    const text = l.id === "YES" ? "Yes" : "No";
    drawGlyph(ctx, text, { ...l, size: l.size * YES_NO_SHARE }, false, dpr);
    return;
  }
  const lit = !l.dull && l.colour === THEME.colours.boardGold;
  drawGlyph(ctx, l.id, l, lit, dpr, l.jitter);
}

function underline(ctx: BoardCtx, u: { x: number; y: number; w: number }, k: number): void {
  ctx.lineWidth = BLANK_W * k;
  ctx.beginPath();
  ctx.moveTo(u.x - u.w / 2, u.y);
  ctx.lineTo(u.x + u.w / 2, u.y);
  ctx.stroke();
}

// ---- ornaments ----

function drawMoon(ctx: BoardCtx, x: number, y: number, k: number, colour: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  const r = MOON_R * k;
  ctx.beginPath(); // a crescent opening to the right
  ctx.moveTo(0, -r);
  ctx.bezierCurveTo(-1.3 * r, -r, -1.3 * r, r, 0, r);
  ctx.bezierCurveTo(-0.5 * r, 0.7 * r, -0.5 * r, -0.7 * r, 0, -r);
  ctx.closePath();
  ctx.fill();
  for (const s of STARS) {
    ctx.beginPath();
    ctx.arc(s.x * k, s.y * k, STAR_R * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = ORNAMENT_LINE_W * k;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * MOON_LINE_FROM * k, 0);
    ctx.lineTo(side * MOON_LINE_TO * k, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDivider(ctx: BoardCtx, x: number, y: number, k: number, colour: string): void {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = ORNAMENT_LINE_W * k;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * DIVIDER_GAP * k, y);
    ctx.lineTo(x + side * DIVIDER_HALF * k, y);
    ctx.stroke();
  }
  const d = DIVIDER_DIAMOND * k;
  ctx.beginPath();
  ctx.moveTo(x, y - d);
  ctx.lineTo(x + d, y);
  ctx.lineTo(x, y + d);
  ctx.lineTo(x - d, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---- the whole Board ----

/**
 * Draws the Board parts of this frame, back to front. Draws nothing when the frame has no Board. With `art`
 * (the Art_Set) the picture replaces the wood, brass border, divider and moon; with `null` the code art is drawn.
 */
export function drawBoard(ctx: BoardCtx, scene: SceneFrame, opts: BoardDrawOptions = {}, art: SpiritBoardArt | null): void {
  const board = scene.board;
  if (board === undefined) return;
  const dpr = opts.dpr !== undefined && opts.dpr > 0 ? opts.dpr : 1;
  const k = scene.layout.scale;
  syncCache(`${board.box.w}x${board.box.h}|${dpr}|${opts.fontEpoch ?? 0}`);

  ctx.save();
  // Board_Shake: a shift and a turn round the Board centre.
  const sh = scene.boardShake;
  if (sh !== undefined) {
    const cx = board.box.x + (BOARD_W / 2) * k;
    const cy = board.box.y + (BOARD_H / 2) * k;
    ctx.translate(cx + sh.dx, cy + sh.dy);
    ctx.rotate((sh.rot * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  drawPanel(ctx, scene, board, dpr, art);
  if (board.shade !== undefined) {
    // Lost: a cold dark shade over the wood, before the letters.
    ctx.save();
    roundedPath(ctx, board.box.x, board.box.y, board.box.w, board.box.h, PANEL_RADIUS * k);
    ctx.fillStyle = board.shade;
    ctx.fill();
    ctx.restore();
  }
  if (scene.cracks !== undefined) drawCracks(ctx, scene, scene.cracks);
  if (scene.woodFace !== undefined) drawBox(ctx, board.box, THEME.colours.woodFace, scene.woodFace.opacity);
  const hm = scene.holdMark;
  if (hm !== undefined && hm !== null && hm.fill > 0) {
    const h = hm.box.h * clamp01(hm.fill);
    drawBox(ctx, { x: hm.box.x, y: hm.box.y + hm.box.h - h, w: hm.box.w, h }, THEME.colours.ember, HOLD_ALPHA);
  }
  if (scene.wrongFlash !== undefined && scene.wrongFlash !== null) drawBox(ctx, scene.wrongFlash.box, THEME.colours.danger, 1);

  // Letters, YES and NO sit straight on the wood: no frame, plate or outline round any field.
  for (const l of scene.letters ?? []) drawLetter(ctx, l, dpr);

  const bx = board.box.x;
  const by = board.box.y;
  if (art === null) {
    // The moon and the divider are code only: the Board picture has its own.
    drawMoon(ctx, bx + MOON_X * k, by + MOON_Y * k, k, board.ornament);
    drawDivider(ctx, bx + (BOARD_W / 2) * k, by + DIVIDER_Y * k, k, board.ornament);
  }

  if (scene.blanks !== undefined) {
    ctx.save();
    ctx.strokeStyle = THEME.colours.boardRim;
    for (const u of scene.blanks.underlines) underline(ctx, u, k);
    ctx.restore();
    const size = (scene.letters?.[0]?.size ?? 0) || 0;
    for (const s of scene.blanks.spelled) {
      drawGlyph(ctx, s.text, { x: s.x, y: s.y - SPELLED_LIFT * k - size / 2, size, colour: THEME.colours.ghostWhite }, true, dpr);
    }
  }
  const gn = scene.ghostName;
  if (gn !== undefined) {
    ctx.save();
    ctx.strokeStyle = gn.colour;
    for (const u of gn.underlines) underline(ctx, u, k);
    ctx.restore();
    const size = (scene.letters?.[0]?.size ?? 0) || 0;
    for (const s of gn.letters) {
      drawGlyph(ctx, s.text, { x: s.x, y: s.y - SPELLED_LIFT * k - size / 2, size, colour: gn.colour }, gn.glow, dpr);
    }
  }
  ctx.restore();
}
