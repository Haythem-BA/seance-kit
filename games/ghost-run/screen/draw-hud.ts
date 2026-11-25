// Canvas drawing of the HUD and the obstacles of the Ghost Run Screen (Requirements 4.3 to 4.12,
// 5.1, 5.2, 8.1, 8.2): the Gap_Tape with the Team_Marker, the Pocket icon, the title, the gap text,
// the clock, the door spool, the pin cushion obstacles and the Snag_Flash tint. Each draw function
// reads plain values, so a recording fake can check the calls. The only alpha that changes over
// time is the Flash_Level passed to drawSnagTint.
import type { RoundState } from "../rules/step.ts";
import { FONTS, PALETTE, SHROUD } from "../theme.ts";
import type { Ctx2D } from "./ctx2d.ts";
import {
  FRONT_X,
  PX_PER_M,
  clockText,
  gapLabel,
  obstacleVisible,
  obstacleX,
  tapeMarkerX,
} from "./frame.ts";
import { drawMiniShroud } from "./draw-shroud.ts";

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const SCENE_W = 960;
const SCENE_H = 540;

/** The Gap_Tape spans x 290 to 770 and y 28 to 52 (design constants table). */
const TAPE = { x: 290, y: 28, width: 480, height: 24, radius: 3 } as const;
/** Ruler ticks every 20 scene pixels, from the tape start to its end (25 ticks). */
const TICK = { spacing: 20, count: 25, longHeight: 14, shortHeight: 8, every: 5, width: 1.5 } as const;
const TEAM = { y: 40, radius: 9, outline: 2 } as const;
const GAP_TEXT = { x: 545, y: 76, alpha: 0.9 } as const;
const CLOCK = { x: 932, y: 50 } as const;
const TITLE = { x: 28, y: 50, letterSpacing: "1px" } as const;
const DOOR = { y: 444, scale: 1.7, bodyTop: -50, bodyWidth: 44, bodyHeight: 42 } as const;
const OBSTACLE_Y = 444;

/** What the HUD reads each frame. The drawn values are the smoothed ones (Requirement 2.6). */
export type HudScene = {
  /** The current Round_State, used for the texts and the obstacles. */
  readonly state: RoundState;
  /** The drawn gap in metres, for the Team_Marker and the hands. */
  readonly drawnGap: number;
  /** The drawn distance in metres, for the position of the door. */
  readonly drawnDistance: number;
};

/** The Pocket icon outline (Requirement 4.7). It is drawn filled, then with a dashed linen edge. */
function pocketPath(ctx: Ctx2D): void {
  ctx.beginPath();
  ctx.moveTo(762, 24);
  ctx.lineTo(792, 24);
  ctx.lineTo(792, 44);
  ctx.quadraticCurveTo(792, 56, 777, 57);
  ctx.quadraticCurveTo(762, 56, 762, 44);
  ctx.closePath();
}

/**
 * The Gap_Tape: the mustard rounded bar, the ruler ticks, the dark fill up to the Team_Marker, the
 * mini Shroud, the Team_Marker and the Pocket icon (Requirements 4.3 to 4.7).
 */
function drawGapTape(ctx: Ctx2D, drawnGap: number): void {
  const markerX = tapeMarkerX(drawnGap);

  ctx.save();
  ctx.fillStyle = PALETTE.mustard;
  ctx.beginPath();
  ctx.roundRect(TAPE.x, TAPE.y, TAPE.width, TAPE.height, TAPE.radius);
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = TICK.width;
  for (let i = 0; i < TICK.count; i += 1) {
    const x = TAPE.x + i * TICK.spacing;
    const height = i % TICK.every === 0 ? TICK.longHeight : TICK.shortHeight;
    ctx.beginPath();
    ctx.moveTo(x, TAPE.y + TAPE.height);
    ctx.lineTo(x, TAPE.y + TAPE.height - height);
    ctx.stroke();
  }

  ctx.fillStyle = SHROUD.body;
  ctx.fillRect(TAPE.x, TAPE.y, markerX - TAPE.x, TAPE.height);
  ctx.restore();

  drawMiniShroud(ctx);

  ctx.save();
  ctx.fillStyle = PALETTE.linen;
  ctx.beginPath();
  ctx.arc(markerX, TEAM.y, TEAM.radius, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = TEAM.outline;
  ctx.beginPath();
  ctx.arc(markerX, TEAM.y, TEAM.radius, 0, TAU);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = PALETTE.hill;
  pocketPath(ctx);
  ctx.fill();
  ctx.strokeStyle = PALETTE.linen;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  pocketPath(ctx);
  ctx.stroke();
  ctx.restore();
}

/** The title "GHOST RUN" at the top left (Requirement 4.8). */
function drawTitle(ctx: Ctx2D): void {
  ctx.save();
  ctx.fillStyle = PALETTE.linen;
  ctx.font = `30px ${FONTS.titleStack}`;
  ctx.letterSpacing = TITLE.letterSpacing;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("GHOST RUN", TITLE.x, TITLE.y);
  ctx.restore();
}

/** The gap text under the tape, with the pocket distance once the door is placed (Requirement 4.9). */
function drawGapText(ctx: Ctx2D, s: RoundState): void {
  ctx.save();
  ctx.fillStyle = PALETTE.linen;
  ctx.globalAlpha = GAP_TEXT.alpha;
  ctx.font = `600 14px ${FONTS.textStack}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(gapLabel(s.gap, s.distance, s.doorDistance), GAP_TEXT.x, GAP_TEXT.y);
  ctx.restore();
}

/** The time left at the top right, as `m:ss` (Requirement 4.10). */
function drawClock(ctx: Ctx2D, s: RoundState): void {
  ctx.save();
  ctx.fillStyle = PALETTE.linen;
  ctx.font = `30px ${FONTS.titleStack}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(clockText(s.time), CLOCK.x, CLOCK.y);
  ctx.restore();
}

/**
 * The door spool, drawn only once the pocket distance is known (Requirement 4.12). Its x is
 * capped at the right edge of the scene, so it slides in from there.
 */
function drawDoor(ctx: Ctx2D, doorDistance: number, drawnDistance: number): void {
  const doorX = FRONT_X + (doorDistance - drawnDistance) * PX_PER_M;
  const x = Math.min(doorX, SCENE_W);
  const { bodyTop, bodyWidth, bodyHeight } = DOOR;
  const left = -bodyWidth / 2;

  ctx.save();
  ctx.translate(x, DOOR.y);
  ctx.scale(DOOR.scale, DOOR.scale);
  ctx.fillStyle = "#A995E0";
  ctx.fillRect(left, bodyTop, bodyWidth, bodyHeight);
  ctx.strokeStyle = "#6F5BB5";
  ctx.lineWidth = 1.2;
  for (const lineY of [bodyTop + 12, bodyTop + 26]) {
    ctx.beginPath();
    ctx.moveTo(left, lineY);
    ctx.lineTo(left + bodyWidth, lineY);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.linen;
  ctx.beginPath();
  ctx.roundRect(-30, -59, 60, 10, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-30, -10, 60, 10, 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the HUD over the scene: the Gap_Tape, the title, the gap text, the clock and the door
 * spool (Requirements 4.3 to 4.12). The HUD texts come from the Round_State, and the marker and
 * door position come from the drawn values.
 */
export function drawHud(ctx: Ctx2D, scene: HudScene): void {
  drawGapTape(ctx, scene.drawnGap);
  drawTitle(ctx);
  drawGapText(ctx, scene.state);
  drawClock(ctx, scene.state);
  const { state } = scene;
  if (state.doorVisible && state.doorDistance !== null) {
    drawDoor(ctx, state.doorDistance, scene.drawnDistance);
  }
}

/** One pin cushion at scene x, following the brief (Requirement 5.1). */
function drawPin(ctx: Ctx2D, x: number): void {
  ctx.save();
  ctx.translate(x, OBSTACLE_Y);

  ctx.fillStyle = "#E6D5B2";
  ctx.beginPath();
  ctx.moveTo(-48, 0);
  ctx.quadraticCurveTo(-54, -58, 0, -60);
  ctx.quadraticCurveTo(54, -58, 48, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.lineTo(0, -10);
  ctx.moveTo(-22, -52);
  ctx.quadraticCurveTo(-30, -30, -30, -10);
  ctx.moveTo(22, -52);
  ctx.quadraticCurveTo(30, -30, 30, -10);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#B7A47C";
  ctx.beginPath();
  ctx.roundRect(-52, -10, 104, 12, 3);
  ctx.fill();

  // Five pins: the angle from vertical in degrees and the length in scene pixels (design Decision 6).
  const pins: readonly (readonly [number, number])[] = [
    [-50, 62],
    [-25, 74],
    [0, 86],
    [25, 74],
    [50, 62],
  ];
  for (const [angle, length] of pins) {
    const a = angle * DEG;
    const endX = length * Math.sin(a);
    const endY = -10 - length * Math.cos(a);
    ctx.strokeStyle = "#DCE1EE";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(endX, endY, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(endX, endY, 10, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws every obstacle whose x is in the draw range (Requirements 5.1, 5.2). The obstacle x comes
 * from the Round_State time, so it is not smoothed.
 */
export function drawObstacles(ctx: Ctx2D, s: RoundState): void {
  for (const obstacle of s.course) {
    const x = obstacleX(obstacle.t0, s.time);
    if (!obstacleVisible(x)) continue;
    drawPin(ctx, x);
  }
}

/**
 * The Snag_Flash tint: the whole scene filled with the palette red at the Flash_Level alpha
 * (Requirements 8.1, 8.2). A level of 0 draws a transparent fill, so the picture does not change.
 */
export function drawSnagTint(ctx: Ctx2D, flashLevel: number): void {
  ctx.save();
  ctx.globalAlpha = flashLevel;
  ctx.fillStyle = PALETTE.snagTint;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  ctx.restore();
}
