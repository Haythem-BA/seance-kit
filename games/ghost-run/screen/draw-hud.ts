// Canvas drawing of the HUD and the obstacles of the Ghost Run Screen (Requirements 4.1 to 4.8,
// 5.1, 5.2, 8.1, 8.2, 8.4): the Gap_Tape with the Team_Marker and the Gate_Icon, the title, the gap
// text, the clock, the Gate and the Tombstone obstacles, and the Snag_Flash tint. Each draw function
// reads plain values, so a recording fake can check the calls. The only alpha that changes over
// time is the Flash_Level passed to drawSnagTint.
import type { RoundState } from "../rules/step.ts";
import { FONTS, PALETTE, SHROUD } from "../theme.ts";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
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
const SCENE_W = 960;
const SCENE_H = 540;

/** The Gap_Tape spans x 290 to 770 and y 28 to 52 (design constants table). */
const TAPE = { x: 290, y: 28, width: 480, height: 24, radius: 12, outline: 3 } as const;
/** Ruler ticks every 20 scene pixels, from the tape start to its end (25 ticks). */
const TICK = {
  spacing: 20,
  count: 25,
  longHeight: 14,
  shortHeight: 8,
  every: 5,
  width: 1.5,
  alpha: 0.4,
} as const;
const TEAM = { y: 40, radius: 9, outline: 3 } as const;
const GAP_TEXT = { x: 545, y: 76, alpha: 1 } as const;
const CLOCK = { x: 932, y: 50 } as const;
const TITLE = { x: 28, y: 50, letterSpacing: "0px" } as const;
const DOOR = { y: 444 } as const;
const OBSTACLE_Y = 444;
/** Picture boxes in scene units, drawn when the Art_Set is loaded (ghost-run-art spec, Decision 3). */
const GATE_ICON_PICTURE = { x: 760.89, y: 20.61, width: 32.21, height: 38.77 } as const;
const TOMBSTONE_PICTURE = { x: -40.88, y: -88, width: 81.75, height: 96.66 } as const;
const GATE_PICTURE = { x: -43.86, y: -108, width: 87.72, height: 108.94 } as const;

/** Three grass tufts of the Tombstone, each a closed triangle in scene units from the ground line. */
const TOMBSTONE_TUFTS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [-44, 0],
    [-39, -9],
    [-35, 0],
  ],
  [
    [-30, 0],
    [-26, -7],
    [-22, 0],
  ],
  [
    [30, 0],
    [34, -8],
    [39, 0],
  ],
];

/** What the HUD reads each frame. The drawn values are the smoothed ones (Requirement 2.6). */
export type HudScene = {
  /** The current Round_State, used for the texts and the obstacles. */
  readonly state: RoundState;
  /** The drawn gap in metres, for the Team_Marker and the hands. */
  readonly drawnGap: number;
  /** The drawn distance in metres, for the position of the gate. */
  readonly drawnDistance: number;
};

/** The Gate_Icon at the top right of the Gap_Tape, which replaces the Pocket icon (Requirement 4.3). */
function drawGateIcon(ctx: Ctx2D, art: GhostRunArt | null): void {
  if (art !== null) {
    ctx.drawImage(
      art.gateIcon,
      GATE_ICON_PICTURE.x,
      GATE_ICON_PICTURE.y,
      GATE_ICON_PICTURE.width,
      GATE_ICON_PICTURE.height,
    );
    return;
  }

  ctx.save();
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(762, 57);
  ctx.lineTo(762, 38);
  ctx.arc(777, 38, 15, Math.PI, 0, false);
  ctx.lineTo(792, 57);
  ctx.closePath();
  ctx.fillStyle = PALETTE.stone;
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(769, 57);
  ctx.lineTo(769, 40);
  ctx.arc(777, 40, 8, Math.PI, 0, false);
  ctx.lineTo(785, 57);
  ctx.closePath();
  ctx.fillStyle = PALETTE.gateLight;
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * The Gap_Tape: the moon rounded bar, the ruler ticks, the dark fill up to the Team_Marker, the
 * 3-unit outline, the mini Shroud, the Team_Marker and the Gate_Icon (Requirements 4.1 to 4.3).
 */
function drawGapTape(ctx: Ctx2D, drawnGap: number, art: GhostRunArt | null): void {
  const markerX = tapeMarkerX(drawnGap);

  ctx.save();
  ctx.fillStyle = PALETTE.moon;
  ctx.beginPath();
  ctx.roundRect(TAPE.x, TAPE.y, TAPE.width, TAPE.height, TAPE.radius);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(TAPE.x, TAPE.y, TAPE.width, TAPE.height, TAPE.radius);
  ctx.clip();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = TICK.width;
  ctx.globalAlpha = TICK.alpha;
  for (let i = 0; i < TICK.count; i += 1) {
    const x = TAPE.x + i * TICK.spacing;
    const height = i % TICK.every === 0 ? TICK.longHeight : TICK.shortHeight;
    ctx.beginPath();
    ctx.moveTo(x, TAPE.y + TAPE.height);
    ctx.lineTo(x, TAPE.y + TAPE.height - height);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = SHROUD.body;
  ctx.fillRect(TAPE.x, TAPE.y, markerX - TAPE.x, TAPE.height);
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(TAPE.x, TAPE.y, TAPE.width, TAPE.height, TAPE.radius);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = TAPE.outline;
  ctx.stroke();
  ctx.restore();

  drawMiniShroud(ctx, art);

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

  drawGateIcon(ctx, art);
}

/** The title "Ghost Run" at the top left (Requirement 4.4). */
function drawTitle(ctx: Ctx2D): void {
  ctx.save();
  ctx.fillStyle = PALETTE.linen;
  ctx.font = `600 28px ${FONTS.titleStack}`;
  ctx.letterSpacing = TITLE.letterSpacing;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("Ghost Run", TITLE.x, TITLE.y);
  ctx.restore();
}

/** The gap text under the tape, with the gate distance once the Door is placed (Requirements 4.4, 4.5). */
function drawGapText(ctx: Ctx2D, s: RoundState): void {
  ctx.save();
  ctx.fillStyle = PALETTE.linen;
  ctx.globalAlpha = GAP_TEXT.alpha;
  ctx.font = `500 15px ${FONTS.textStack}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(gapLabel(s.gap, s.distance, s.doorDistance), GAP_TEXT.x, GAP_TEXT.y);
  ctx.restore();
}

/** The time left at the top right, as `m:ss`, in moon (Requirement 4.4). */
function drawClock(ctx: Ctx2D, s: RoundState): void {
  ctx.save();
  ctx.fillStyle = PALETTE.moon;
  ctx.font = `700 30px ${FONTS.titleStack}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(clockText(s.time), CLOCK.x, CLOCK.y);
  ctx.restore();
}

/**
 * The Gate, drawn only once the gate distance is known (Requirement 4.6). Its x is capped at the
 * right edge of the scene, so it slides in from there. The origin is the centre x at ground level,
 * and the Gate has no scale.
 */
function drawGate(
  ctx: Ctx2D,
  doorDistance: number,
  drawnDistance: number,
  art: GhostRunArt | null,
): void {
  const doorX = FRONT_X + (doorDistance - drawnDistance) * PX_PER_M;
  const x = Math.min(doorX, SCENE_W);

  ctx.save();
  ctx.translate(x, DOOR.y);

  ctx.fillStyle = PALETTE.gateLight;
  ctx.globalAlpha = 0.08;
  ctx.beginPath();
  ctx.arc(0, -52, 92, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.1;
  ctx.beginPath();
  ctx.arc(0, -52, 72, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (art !== null) {
    ctx.drawImage(art.gate, GATE_PICTURE.x, GATE_PICTURE.y, GATE_PICTURE.width, GATE_PICTURE.height);
    ctx.restore();
    return;
  }

  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-44, 0);
  ctx.lineTo(-44, -64);
  ctx.arc(0, -64, 44, Math.PI, 0, false);
  ctx.lineTo(44, 0);
  ctx.closePath();
  ctx.fillStyle = PALETTE.stone;
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-29, 0);
  ctx.lineTo(-29, -62);
  ctx.arc(0, -62, 29, Math.PI, 0, false);
  ctx.lineTo(29, 0);
  ctx.closePath();
  ctx.fillStyle = PALETTE.gateLight;
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -62, 29, Math.PI, 0, false);
  ctx.strokeStyle = PALETTE.moon;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-50, 0);
  ctx.lineTo(50, 0);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the HUD over the scene: the Gap_Tape, the title, the gap text, the clock and the Gate
 * (Requirements 4.1 to 4.6). The HUD texts come from the Round_State, and the marker and gate
 * position come from the drawn values.
 */
export function drawHud(ctx: Ctx2D, scene: HudScene, art: GhostRunArt | null): void {
  drawGapTape(ctx, scene.drawnGap, art);
  drawTitle(ctx);
  drawGapText(ctx, scene.state);
  drawClock(ctx, scene.state);
  const { state } = scene;
  if (state.doorVisible && state.doorDistance !== null) {
    drawGate(ctx, state.doorDistance, scene.drawnDistance, art);
  }
}

/** One Tombstone at scene x, on the ground line (Requirement 4.7). Its origin is the centre x at ground level. */
function drawTombstone(ctx: Ctx2D, x: number, art: GhostRunArt | null): void {
  const tombPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.lineTo(-36, -52);
    ctx.arc(0, -52, 36, Math.PI, 0, false);
    ctx.lineTo(36, 0);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(x, OBSTACLE_Y);
  if (art !== null) {
    ctx.drawImage(
      art.tombstone,
      TOMBSTONE_PICTURE.x,
      TOMBSTONE_PICTURE.y,
      TOMBSTONE_PICTURE.width,
      TOMBSTONE_PICTURE.height,
    );
    ctx.restore();
    return;
  }
  ctx.lineJoin = "round";

  tombPath();
  ctx.fillStyle = PALETTE.stone;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, -52, 36, -1.169, 0, false);
  ctx.lineTo(36, 0);
  ctx.lineTo(20, 0);
  ctx.lineTo(20, -52);
  ctx.arc(-18.73, -62, 40, 0.253, -0.613, true);
  ctx.closePath();
  ctx.fillStyle = PALETTE.stoneShade;
  ctx.fill();

  tombPath();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-46, 0);
  ctx.lineTo(46, 0);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.stroke();

  for (const [p0, p1, p2] of TOMBSTONE_TUFTS) {
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.closePath();
    ctx.fillStyle = PALETTE.grassLight;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws every obstacle whose x is in the draw range, as a Tombstone (Requirements 4.7, 4.8). The
 * obstacle x comes from the Round_State time, so it is not smoothed.
 */
export function drawObstacles(
  ctx: Ctx2D,
  s: RoundState,
  art: GhostRunArt | null,
): void {
  for (const obstacle of s.course) {
    const x = obstacleX(obstacle.t0, s.time);
    if (!obstacleVisible(x)) continue;
    drawTombstone(ctx, x, art);
  }
}

/**
 * The Snag_Flash tint: the whole scene filled with `snagTint` at the Flash_Level alpha
 * (Requirements 8.1, 8.2). A level of 0 draws a transparent fill, so the picture does not change.
 */
export function drawSnagTint(ctx: Ctx2D, flashLevel: number): void {
  ctx.save();
  ctx.globalAlpha = flashLevel;
  ctx.fillStyle = PALETTE.snagTint;
  ctx.fillRect(0, 0, SCENE_W, SCENE_H);
  ctx.restore();
}
