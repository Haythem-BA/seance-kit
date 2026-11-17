// Scene_Layout (pure): where the Board, the Heart, the Candle, the Cost_Text and the Round_Screen
// texts sit in a window, and where the Lobby_Candle stands. It takes only the window size, never
// the Phase, so the parts keep their place and size from Playing into Won and Lost.
//
// Requirements: 5.3, 5.4, 5.5, 5.10, 5.11, 10.9.

import { BOARD_H, BOARD_W, POINTER_RANGE } from "../rules/board.ts";

/** A rectangle in CSS pixels, measured from the window's top-left corner. */
export type Box = { x: number; y: number; w: number; h: number };

export type SceneLayout = {
  win: { w: number; h: number };
  /** CSS pixels per Board unit (= per Scene_Unit). */
  scale: number;
  board: Box;
  heart: Box;
  candle: Box;
  costText: Box;
  cornerTitle: Box;
  cornerRoom: Box;
  status: Box;
  playAgain: Box;
  /** Font sizes of the Round_Screen texts, CSS pixels (task 18.8). */
  text: { corner: number; status: number; playAgain: number };
  /** Width of the Red_Edge_Pulse band along each window edge, CSS pixels. */
  redEdgeW: number;
};

// Layout sizes in Board units (not Motion_Values).
export const HEART_W = 150;
/**
 * The room kept free round the Board on every side: the Planchette's shadow margin. The Board sits
 * inside the window with at least this margin, and the Heart and the Cost_Text keep it clear too.
 */
export const REACH = 15;
// The Planchette body: 132 × 168 units, with the Glass_Window centre 54 below its top. Its shadow
// stays inside PLANCHETTE_SHADOW units round the body on every side.
export const PLANCHETTE_W = 132;
export const PLANCHETTE_H = 168;
export const PLANCHETTE_WINDOW_TOP = 54;
export const PLANCHETTE_SHADOW = 15;
/**
 * How far the Planchette box reaches past the Board's edge when the Glass_Window centre sits on the
 * Pointer_Range edge (Requirement 9.10), with the Board_Shake and the Pointer_Tremble (13 units)
 * plus one unit of room: the reach from the centre, less the distance from the range edge to the
 * Board edge, never below 0. Today: above 83 - 70 = 13, below 143 - 40 = 103, sideways 95 - 40 = 55.
 */
const PLANCHETTE_SPARE = 13 + 1;
export const PLANCHETTE_ABOVE = Math.max(
  0,
  PLANCHETTE_WINDOW_TOP + PLANCHETTE_SHADOW + PLANCHETTE_SPARE - POINTER_RANGE.y0,
); // 13
export const PLANCHETTE_BELOW = Math.max(
  0,
  PLANCHETTE_H - PLANCHETTE_WINDOW_TOP + PLANCHETTE_SHADOW + PLANCHETTE_SPARE - (BOARD_H - POINTER_RANGE.y1),
); // 103
export const PLANCHETTE_SIDE = Math.max(
  0,
  PLANCHETTE_W / 2 + PLANCHETTE_SHADOW + PLANCHETTE_SPARE - Math.min(POINTER_RANGE.x0, BOARD_W - POINTER_RANGE.x1),
); // 55
export const COST_W = 160;
export const CANDLE_W = 150;
export const CANDLE_H = 420;
export const FLAME_BOX_W = 200;
export const FLAME_BOX_H = 130;
export const RED_EDGE_UNITS = 16;
export const HEART_REST_W = 110;
export const HEART_REST_H = 100;
export const COST_TEXT_H = 80;
export const BOARD_LIGHT_REACH = 900; // from the flame; covers the Board's right side
/** The largest Dust_Mote radius. The flash model counts the Dust_Mote area in full. */
export const DUST_MOTE_R = 3;

// The Candle inside its box, from the bottom up: dish, wax, wick, then the flame box standing on
// the wick. At full wax these fill the box: 30 + 250 + 10 + 130 = 420.
export const CANDLE_DISH_H = 30;
export const WAX_FULL_H = 250;
export const WAX_STUB_H = 30;
export const WICK_H = 10;
/** The outer Flame_Layer's height at size 100 %, the flame height at Drawn_Intensity 0. */
export const FLAME_CALM_H = 90;

// The Lobby_Candle column on the right of the Lobby_Screen, in Board units.
export const LOBBY_COLUMN_W = 360;
export const LOBBY_BASE_UP = 80;

// Sizes in CSS pixels.
export const MARGIN = 16;
export const CORNER_TEXT_H = 22;
export const PLAY_AGAIN_H = 52;
export const PLAY_AGAIN_W = 220;
export const RED_EDGE_MAX_PX = 24;

// Round_Screen text sizes (task 18.8): Board units from the first-pass scale, with a floor in CSS pixels.
export const CORNER_FONT_UNITS = 32;
export const CORNER_FONT_MIN_PX = 22;
export const TEXT_LINE_H = 1.3;
export const PLAY_AGAIN_H_UNITS = 80;
export const PLAY_AGAIN_W_UNITS = 360;
export const PLAY_AGAIN_FONT_UNITS = 30;
export const PLAY_AGAIN_FONT_MIN_PX = 18;
export const STATUS_FONT_UNITS = 18;
export const STATUS_FONT_MIN_PX = 12;

/**
 * Room kept right of the Candle box for the flame box, which is centred on the wick and wider than
 * the Candle box (Requirement 5.3). On the left the flame box may overlap the Cost_Text column.
 */
export const FLAME_ROOM = (FLAME_BOX_W - CANDLE_W) / 2; // 25

/**
 * The group is centred across the window, not the Board's centre. Its left half runs from the
 * Board's centre to the Heart's left edge (half the Board, reach, Heart).
 */
export const LEFT_HALF_W = BOARD_W / 2 + REACH + HEART_W; // 665
/**
 * Its right half runs from the Board's centre to the right end of the flame box (half the Board,
 * reach, Cost_Text column, Candle, flame room). The group is LEFT_HALF_W + RIGHT_HALF_W = 1515 wide.
 */
export const RIGHT_HALF_W = BOARD_W / 2 + REACH + COST_W + CANDLE_W + FLAME_ROOM; // 850
/** The Board with its reach above and below. */
export const GROUP_H = BOARD_H + 2 * REACH; // 630

/** A window size that is not finite or is below 1 counts as 1 (Requirement 5.11). */
function size(v: number): number {
  return Number.isFinite(v) && v >= 1 ? v : 1;
}

function box(x: number, y: number, w: number, h: number): Box {
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) };
}

/**
 * The largest scale at which the group fits between the side margins and between the top and bottom
 * rows (`top` and `bottom` are the space the rows take, margins included), with the Planchette box
 * at the Board's edge clear of the Red_Edge band. Also gives the space height and its centre.
 */
function scaleFor(W: number, H: number, top: number, bottom: number): { scale: number; availH: number; cy: number } {
  const availW = Math.max(0, W - 2 * MARGIN);
  const availH = Math.max(0, H - top - bottom);
  const cy = top + availH / 2;
  // The Board's centre lies this many units left of the window's centre.
  const shift = (RIGHT_HALF_W - LEFT_HALF_W) / 2; // 92.5
  const sideReach = BOARD_W / 2 + PLANCHETTE_SIDE + RED_EDGE_UNITS;
  const scale = Math.max(
    0,
    Math.min(
      availW / (LEFT_HALF_W + RIGHT_HALF_W),
      availH / GROUP_H,
      cy / (BOARD_H / 2 + PLANCHETTE_ABOVE + RED_EDGE_UNITS),
      (H - cy) / (BOARD_H / 2 + PLANCHETTE_BELOW + RED_EDGE_UNITS),
      W / 2 / (sideReach + shift),
      W / 2 / (sideReach - shift),
    ),
  );
  return { scale, availH, cy };
}

/**
 * The Scene_Layout for a window of `w` × `h` CSS pixels: the largest scale at which the group fits
 * between the margins and between the top row (Corner_Title, Corner_Room) and the bottom row
 * ("Play again", Round_Status_Line). The whole group (Heart, Board, Candle) is centred across the
 * window, so the Board's centre lies (RIGHT_HALF_W - LEFT_HALF_W) / 2 = 92.5 units left of the
 * window's centre. The group is centred down in the space between those rows.
 */
export function sceneLayout(w: number, h: number): SceneLayout {
  const W = size(w);
  const H = size(h);

  // Two passes, no loop. First pass: the scale with the rows at their minimum sizes gives k0.
  // The text sizes and the rows come from k0; the second pass gives the final scale (at most k0).
  const k0 = scaleFor(W, H, MARGIN + CORNER_TEXT_H, MARGIN + PLAY_AGAIN_H + MARGIN).scale;
  const corner = Math.max(CORNER_FONT_MIN_PX, CORNER_FONT_UNITS * k0);
  const cornerH = corner * TEXT_LINE_H;
  const playH = Math.max(PLAY_AGAIN_H, PLAY_AGAIN_H_UNITS * k0);
  const playW = Math.max(PLAY_AGAIN_W, PLAY_AGAIN_W_UNITS * k0);
  const text = {
    corner,
    status: Math.min(corner, Math.max(STATUS_FONT_MIN_PX, STATUS_FONT_UNITS * k0)),
    playAgain: Math.max(PLAY_AGAIN_FONT_MIN_PX, PLAY_AGAIN_FONT_UNITS * k0),
  };

  // Top row: the corner texts. Bottom row: "Play again" centred, the status line bottom-left.
  const cornerW = (W - 3 * MARGIN) / 2;
  const cornerTitle = box(MARGIN, MARGIN, cornerW, cornerH);
  const cornerRoom = box(W - MARGIN - Math.max(0, cornerW), MARGIN, cornerW, cornerH);
  const playAgain = box((W - playW) / 2, H - MARGIN - playH, playW, playH);
  const status = box(MARGIN, H - MARGIN - playH, playAgain.x - 2 * MARGIN, playH);

  // The space for the group: between the side margins, below the top row and above the bottom row.
  const top = MARGIN + cornerH;
  const bottom = MARGIN + playH + MARGIN;
  const { scale, availH, cy } = scaleFor(W, H, top, bottom);
  // The group is centred across the window and down in the space between the rows.
  const y0 = top + (availH - GROUP_H * scale) / 2;
  const board = box(W / 2 - ((RIGHT_HALF_W - LEFT_HALF_W) / 2 + BOARD_W / 2) * scale, y0 + REACH * scale, BOARD_W * scale, BOARD_H * scale);
  const boardBottom = board.y + board.h;
  const heart = box(
    board.x - (REACH + HEART_W) * scale,
    board.y + ((BOARD_H - HEART_W) / 2) * scale,
    HEART_W * scale,
    HEART_W * scale,
  );
  const candleX = board.x + (BOARD_W + REACH + COST_W) * scale;
  const candle = box(candleX, boardBottom - CANDLE_H * scale, CANDLE_W * scale, CANDLE_H * scale);
  // The Cost_Text column: its text is centred halfway between the wax top and the Calm flame top,
  // which lies (WICK_H + FLAME_CALM_H) / 2 above the wax top. The column runs from that centre at
  // full wax down to that centre at the Stub, half a text height above and below.
  const toCentre = (WICK_H + FLAME_CALM_H) / 2;
  const fullCentre = CANDLE_H - CANDLE_DISH_H - WAX_FULL_H - toCentre; // from the Candle box top
  const stubCentre = CANDLE_H - CANDLE_DISH_H - WAX_STUB_H - toCentre;
  const costText = box(
    candleX - COST_W * scale,
    candle.y + (fullCentre - COST_TEXT_H / 2) * scale,
    COST_W * scale,
    (stubCentre - fullCentre + COST_TEXT_H) * scale,
  );

  return {
    win: { w: W, h: H },
    scale,
    board,
    heart,
    candle,
    costText,
    cornerTitle,
    cornerRoom,
    status,
    playAgain,
    text,
    redEdgeW: Math.min(RED_EDGE_UNITS * scale, RED_EDGE_MAX_PX),
  };
}

/**
 * The Planchette box: the body grown by `PLANCHETTE_SHADOW` on every side, in CSS pixels, upright,
 * for a Glass_Window centre at (`cx`, `cy`) CSS pixels and `scale` CSS pixels per Board unit. The
 * Planchette and its shadow lie inside it.
 */
export function planchetteBox(cx: number, cy: number, scale: number): Box {
  return box(
    cx - (PLANCHETTE_W / 2 + PLANCHETTE_SHADOW) * scale,
    cy - (PLANCHETTE_WINDOW_TOP + PLANCHETTE_SHADOW) * scale,
    (PLANCHETTE_W + 2 * PLANCHETTE_SHADOW) * scale,
    (PLANCHETTE_H + 2 * PLANCHETTE_SHADOW) * scale,
  );
}

/**
 * Where the Lobby_Candle stands: its base point (the middle of the dish bottom), the Scene_Layout
 * scale, and the width of the right-hand Lobby column it stands in, all in CSS pixels.
 */
export function lobbyCandlePlace(w: number, h: number): { base: { x: number; y: number }; scale: number; column: number } {
  const { win, scale } = sceneLayout(w, h);
  const column = Math.max(0, Math.min(LOBBY_COLUMN_W * scale, win.w / 3));
  return {
    base: { x: win.w - MARGIN - column / 2, y: win.h - MARGIN - LOBBY_BASE_UP * scale },
    scale,
    column,
  };
}
