// Canvas drawing of the play background of the Ghost Run Screen (Requirements 2.1 to 2.4): the felt
// sky, stars, moon, far and near hills, the ground with its pads and ground line, and the ghost
// shadows. It reads only the ground scroll position and the ghost count, so the same inputs always
// give the same picture. Scene units are 960 x 540; the caller sets the canvas transform.
import { MAX_GHOSTS } from "../constants.ts";
import { FAR_FACTOR, NEAR_FACTOR, STAR_FACTOR } from "../look/motion.ts";
import { PALETTE, SCENE } from "../theme.ts";
import type { Ctx2D } from "./ctx2d.ts";
import { ghostX } from "./frame.ts";

/** What the background reads each frame. */
export type BackdropScene = {
  /** Ground scroll in scene pixels, integrated by `scrollStep`. */
  readonly groundPx: number;
  /** Number of ghosts in the round. Shadows are drawn for each one. */
  readonly ghostCount: number;
};

const TAU = Math.PI * 2;
const W = SCENE.width;
const H = SCENE.height;
const GROUND_Y = SCENE.groundY;

const STAR_COUNT = 12;
const STAR_SKY_HEIGHT = 260;
const STAR_ARM = 3;

const MOON = { x: 872, y: 150, radius: 46, ringRadius: 34, holeRadius: 3.9, holeOffset: 9.2 } as const;

const FAR_HILL_TOP = "M0,372 Q160,292 330,352 T640,342 T960,322";
const FAR_HILL_FILL = `${FAR_HILL_TOP} L960,540 L0,540Z`;
const FAR_HILL_DASH_DROP = 12;
const NEAR_HILL_TOP = "M0,428 Q200,378 420,418 T960,396";
const NEAR_HILL_FILL = `${NEAR_HILL_TOP} L960,540 L0,540Z`;

const PAD = { period: 240, width: 140, y: 462, height: 78 } as const;
const GROUND_LINE_Y = 452;
const SHADOW = { y: 446, rx: 32, ry: 5 } as const;

/** Wraps `value` into [0, period). Negative values wrap too. */
function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/**
 * Makes the 7 x 7 felt tile in an offscreen canvas. It is made once per screen and reused for
 * every frame. Without a 2D context (for example in a test DOM) the tile stays blank.
 */
export function makeFeltTile(doc: Document): HTMLCanvasElement {
  const tile = doc.createElement("canvas");
  tile.width = 7;
  tile.height = 7;
  const ctx = tile.getContext("2d");
  if (ctx !== null) {
    dot(ctx, 1.5, 1.5, 0.8, "#ffffff", 0.06);
    dot(ctx, 5, 5, 0.8, "#000000", 0.08);
  }
  return tile;
}

function dot(ctx: Ctx2D, x: number, y: number, radius: number, colour: string, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Fills a rectangle with the felt pattern. A missing pattern leaves the area unchanged. */
function feltFill(ctx: Ctx2D, felt: CanvasImageSource, x: number, y: number, w: number, h: number): void {
  const pattern = ctx.createPattern(felt, "repeat");
  if (pattern === null) return;
  ctx.save();
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Twelve linen "x" stitches in the sky. They scroll at STAR_FACTOR of the ground speed. */
function drawStars(ctx: Ctx2D, groundPx: number): void {
  const shift = STAR_FACTOR * groundPx;
  ctx.save();
  ctx.strokeStyle = PALETTE.linen;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const x = wrap(i * 131 + 40 - shift, W);
    const y = (i * 67 + 30) % STAR_SKY_HEIGHT;
    ctx.beginPath();
    ctx.moveTo(x - STAR_ARM, y - STAR_ARM);
    ctx.lineTo(x + STAR_ARM, y + STAR_ARM);
    ctx.moveTo(x + STAR_ARM, y - STAR_ARM);
    ctx.lineTo(x - STAR_ARM, y + STAR_ARM);
    ctx.stroke();
  }
  ctx.restore();
}

/** The button moon: a linen disc, a shade ring and four holes. It does not scroll. */
function drawMoon(ctx: Ctx2D): void {
  ctx.save();
  ctx.fillStyle = PALETTE.linen;
  ctx.beginPath();
  ctx.arc(MOON.x, MOON.y, MOON.radius, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = PALETTE.linenShade;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(MOON.x, MOON.y, MOON.ringRadius, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = PALETTE.denim;
  for (const dx of [-MOON.holeOffset, MOON.holeOffset]) {
    for (const dy of [-MOON.holeOffset, MOON.holeOffset]) {
      ctx.beginPath();
      ctx.arc(MOON.x + dx, MOON.y + dy, MOON.holeRadius, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * A hill band that tiles over the 960 px scene. It is drawn at `offset` and at `offset - 960`, so
 * the whole scene width is covered for any offset. The far hill also gets a dashed linen line
 * below its top edge.
 */
function drawHill(
  ctx: Ctx2D,
  fillPath: string,
  topPath: string | null,
  colour: string,
  offset: number,
): void {
  for (const x of [offset, offset - W]) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.fillStyle = colour;
    ctx.fill(new Path2D(fillPath));
    if (topPath !== null) {
      ctx.save();
      ctx.translate(0, FAR_HILL_DASH_DROP);
      ctx.strokeStyle = PALETTE.linen;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 7]);
      ctx.stroke(new Path2D(topPath));
      ctx.restore();
    }
    ctx.restore();
  }
}

/** The ground: a plum band with felt, the scrolling pads, and the dashed ground line. */
function drawGround(ctx: Ctx2D, felt: CanvasImageSource, groundPx: number): void {
  ctx.save();
  ctx.fillStyle = PALETTE.plum;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  feltFill(ctx, felt, 0, GROUND_Y, W, H - GROUND_Y);

  const shift = wrap(groundPx, PAD.period);
  for (let k = -1; k <= 4; k += 1) {
    const x = k * PAD.period - shift;
    ctx.fillStyle = PALETTE.groundPad;
    ctx.fillRect(x, PAD.y, PAD.width, PAD.height);
    ctx.strokeStyle = PALETTE.linen;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(x, PAD.y, PAD.width, PAD.height);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = PALETTE.linen;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.moveTo(0, GROUND_LINE_Y);
  ctx.lineTo(W, GROUND_LINE_Y);
  ctx.stroke();
  ctx.restore();
}

/** One dark shadow ellipse under each ghost. The shadows stay on the ground when a ghost jumps. */
function drawShadows(ctx: Ctx2D, ghostCount: number): void {
  const count = Math.min(Math.max(0, ghostCount), MAX_GHOSTS);
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
  for (let k = 0; k < count; k += 1) {
    ctx.beginPath();
    ctx.ellipse(ghostX(k), SHADOW.y, SHADOW.rx, SHADOW.ry, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws the play background in this order: felt sky, stars, moon, far hill, near hill, ground with
 * pads and ground line, and ghost shadows. The stars scroll at STAR_FACTOR, the far hill at
 * FAR_FACTOR and the near hill at NEAR_FACTOR of the ground position. Each hill moves to the left
 * as the ground scrolls, so the sign of the offsets is negative.
 */
export function drawBackdrop(ctx: Ctx2D, felt: CanvasImageSource, scene: BackdropScene): void {
  const { groundPx, ghostCount } = scene;
  ctx.save();

  ctx.fillStyle = PALETTE.denim;
  ctx.fillRect(0, 0, W, GROUND_Y);
  feltFill(ctx, felt, 0, 0, W, GROUND_Y);

  drawStars(ctx, groundPx);
  drawMoon(ctx);
  drawHill(ctx, FAR_HILL_FILL, FAR_HILL_TOP, PALETTE.hill, wrap(-FAR_FACTOR * groundPx, W));
  drawHill(ctx, NEAR_HILL_FILL, null, PALETTE.farHill, wrap(-NEAR_FACTOR * groundPx, W));
  drawGround(ctx, felt, groundPx);
  drawShadows(ctx, ghostCount);

  ctx.restore();
}
