// The Game_Screen's frame state (pure). One `stepFrame` call per animation frame turns the previous
// frame state and this frame's input into the next state, a plain `SceneFrame` (what to draw), a
// `DomFrame` (what the DOM views show), the sounds to start and the sound levels. It reads no clock,
// random source, DOM or network: time and window size come in as arguments.
//
// This file holds steps 1, 2, 3, 6 and 7 of the design section "Frame loop on the Game_Screen":
// layout, Intensity, cycles, the base scene and the sound levels. `fxFrame` is called only to drain
// the reports (Cost_Text, pointer reset, sounds); the feedback effects join in later tasks.
//
// Requirements: 2.8, 3.7, 3.8, 3.12, 3.13, 3.15, 5.1, 5.6, 5.7, 7.1 to 7.3, 8.1, 8.7 to 8.11, 9.5,
// 10.1 to 10.4, 10.7, 10.9, 11.1, 13.3, 14.3 to 14.7, 15.1, 15.4, 15.5, 22.4.
import type { Ms } from "../../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../../kit/sync/screen-link.ts";
import { blend, advanceCycle, easeIntensity } from "../look/blend.ts";
import { BOARD_W, FIELDS, POINTER_START, letterAt } from "../rules/board.ts";
import { CANDLE_START_MS, LOCK_HOLD_MS, MAX_FRAME_MS, WRONG_FLASH_MS } from "../constants.ts";
import { intensityOf } from "../rules/intensity.ts";
import {
  crackPaths,
  dustMotes,
  flameShape,
  fogOffset,
  fogOpacity,
  glowLevel,
  loopLengths,
  pickJitter,
  blackoutPlan,
  smokeWisps,
  boardShake,
  crackGlowLevel,
  crackGlowPulse,
  emberLevel,
  flickerLevel,
  ghostRise,
  ghostHaloLevel,
  heartPulse,
  letterJitter,
  pointerTremble,
  redEdgeLevel,
  triggerFlicker,
  woodFaceLevel,
  wrongFlashLevel,
} from "../look/motion-paths.ts";
import type { Cycles, FlickerState, JitterLetter } from "../look/motion-paths.ts";
import {
  AMBIENCE_LEVEL_CALM,
  AMBIENCE_LEVEL_FRENZY,
  BOARD_LIGHT_OPACITY,
  CRACK_OPACITY_FRENZY,
  HEART_PEAK_GLOW_CALM_PCT,
  HEART_PEAK_GLOW_FRENZY_PCT,
  HEART_PEAK_SCALE_CALM,
  HEART_PEAK_SCALE_FRENZY,
  HEART_RESTING_GLOW,
  HEART_SOUND_LEVEL_CALM,
  HEART_SOUND_LEVEL_FRENZY,
  INTENSITY_EASE_MS,
  NIGHT_SHADE_MAX,
  NIGHT_STAR_FADE,
  WOOD_FACE_LOOP_MS,
} from "../look/motion.ts";
import { lobbyCandlePlace, sceneLayout, CANDLE_DISH_H, HEART_REST_H, HEART_REST_W, WAX_FULL_H, WAX_STUB_H, WICK_H } from "./scene-layout.ts";
import type { Box, SceneLayout } from "./scene-layout.ts";
import { seatRows } from "../host/seat-rows.ts";
import type { PhantomView, SeatRow } from "../host/seat-rows.ts";
import { LOST_TEXT, WON_TEXT_PREFIX, fxFrame, fxReport, initialFx, playAgainShown, showGuidesChoice, showSeatChoice, smoothToward } from "./screen-fx.ts";
import type { Fx } from "./screen-fx.ts";
import type { HostView } from "../host/round-host.ts";
import type { Phase, Report, RoundState, Vec } from "../rules/rules.ts";
import { screenFlashFrame } from "../look/flash-guard.ts";
import type { ScreenFlash, ScreenFlashKind, ScreenRedKind } from "../look/flash-guard.ts";
import { THEME } from "../theme.ts";

// ---- types ----

/** What the Screen_Shell tells the game (the design's `ShellInfo`). */
export type ShellInfo = {
  status: string; // the status line text, "" when none
  retry: boolean; // "Try again" applies
  room: { code: string; url: string; warnings: readonly string[] } | null;
  serverFull: boolean;
};

export type ScenePart =
  | "room" | "fog" | "dust" | "stars" | "lobby-art" | "lobby-candle" | "board" | "letters" | "planchette" | "heart"
  | "candle" | "cost-text" | "cracks" | "wood-face" | "red-edge" | "blackout" | "ghost"
  | "won-text" | "ghost-name" | "lost-text" | "wick-ember" | "lost-smoke" | "scare";

export type FrameInput = {
  now: Ms;
  win: { w: number; h: number };
  view: HostView;
  reports: readonly Report[];
  shell: ShellInfo;
  phantoms: PhantomView;
  players: readonly PlayerEntry[]; // the Players of the Screen_Link, for the Seat_Rows
  humans: number;
};

/** The per-Round picks, made on the first frame of a new `startedAt` and dropped in the Lobby. */
export type RoundLook = {
  startedAt: Ms;
  seed: number;
  jitter: readonly JitterLetter[];
  cracks: readonly (readonly Vec[])[];
  blackoutK: number; // index of the next planned Blackout
  nextBlackout: { at: Ms; len: number; depth: number };
  blackout: { start: Ms; len: number; depth: number } | null; // the dip that shows
};

export type FrameState = {
  at: Ms | null; // previous frame time
  win: { w: number; h: number } | null; // the window size the layout was made for (as given)
  layout: SceneLayout | null;
  lobbyPlace: ReturnType<typeof lobbyCandlePlace> | null;
  drawnI: number; // Drawn_Intensity
  cycles: Cycles;
  pointer: Vec; // drawn Pointer
  fx: Fx;
  flicker: FlickerState | null;
  flash: ScreenFlash;
  heart: { beatAt: Ms; peakScale: number; peakGlowPct: number } | null;
  round: RoundLook | null;
  ends: { wonAt: Ms | null; scareFrom: Ms | null };
  lobbyDirty: boolean;
};

type FlameLook = ReturnType<typeof flameShape>;

export type CandleLook = {
  flame: FlameLook;
  flameLevel: number; // 1 = full brightness
  glow: number; // Glow level, 0 to 1
  boardLight: number; // Board_Light opacity
  smoke: readonly { rise: number; alpha: number; wave: number }[];
};

/** A line of text centred on (x, y), in CSS pixels, with the Theme colour it is drawn in. */
export type TextLook = { text: string; x: number; y: number; size: number; colour: string };

/** One field of letters: centre in CSS pixels, font size in CSS pixels. */
export type LetterLook = {
  id: string; x: number; y: number; size: number; colour: string; dull: boolean;
  jitter?: { dx: number; dy: number; rot: number }; // Letter_Jitter (CSS px, degrees); only the picked letters
};

/** An offset in CSS pixels and a turn in degrees. */
export type Shake = { dx: number; dy: number; rot: number };

/** A plain object, one optional field per part that shows in this frame. Positions are CSS pixels. */
export type SceneFrame = {
  parts: ReadonlySet<ScenePart>;
  layout: SceneLayout;
  drawnI: number;
  room?: { colour: string };
  fog?: { offset: number; opacity: number };
  dust?: readonly { x: number; y: number; alpha: number }[];
  // Room_Stars (Playing and Won): `opacity` multiplies each star's alpha; it falls as the Night_Shade grows.
  stars?: { opacity: number };
  // Night_Shade (Playing and Won): the opacity of the shade over the whole window, from Drawn_Intensity.
  nightShade?: number;
  lobbyArt?: true; // the Lobby_Art: drawn behind the Lobby_Candle and the Fog (Lobby only)
  lobbyCandle?: CandleLook & { base: { x: number; y: number }; scale: number };
  board?: { box: Box; colour: string; ornament: string; shade?: string }; // `ornament`: moon and divider colour
  letters?: readonly LetterLook[];
  blanks?: {
    underlines: readonly { x: number; y: number; w: number }[];
    spelled: readonly { x: number; y: number; text: string; index: number }[];
  };
  holdMark?: { letter: string; fill: number; box: Box } | null;
  planchette?: { cx: number; cy: number; tremble: { dx: number; dy: number }; opacity: number };
  heart?: { box: Box; scale: number; glow: number; colour: string };
  candle?: CandleLook & {
    box: Box; waxHeight: number; wickY: number; lit: boolean;
    ember?: number; // Wick_Ember brightness, only while the Candle_Time is 0 or less
  };
  costText?: { text: string; box: Box } | null;
  // Board_Shake: applies to the Board group (board, letters, blanks, hold mark, wrong flash, Cracks,
  // Wood_Face, Planchette). The Heart, the Candle and the Red_Edge_Pulse do not move with it.
  boardShake?: Shake;
  wrongFlash?: { letter: string; box: Box } | null;
  cracks?: { paths: readonly (readonly Vec[])[]; opacity: number; glow: number };
  woodFace?: { opacity: number };
  redEdge?: { opacity: number; width: number };
  blackout?: { opacity: number };
  // Won: the Ghost_Figure at rest in `box`, moved up by `offset` and drawn at `opacity`.
  ghost?: { box: Box; offset: number; opacity: number; colour: string; halo: number };
  wonText?: TextLook;
  // The Ghost_Name in the blanks of Won and Lost: every letter, one per blank.
  ghostName?: {
    underlines: readonly { x: number; y: number; w: number }[];
    letters: readonly { x: number; y: number; text: string; index: number }[];
    colour: string;
    glow: boolean;
  };
  lostText?: TextLook;
};

export type DomFrame = {
  layoutChanged: boolean;
  layout: SceneLayout;
  lobby: {
    rows: readonly SeatRow[];
    shell: ShellInfo;
    showSeatChoice: boolean;
    showGuidesChoice: boolean;
    humans: number; // connected Human_Players; the Guides choices above this count are disabled
    startEnabled: boolean;
    joinFailed: boolean;
    column: number;
  } | null;
  round: { status: string; roomCode: string | null; playAgain: boolean } | null;
};

export type FrameOut = {
  state: FrameState;
  scene: SceneFrame;
  dom: DomFrame;
  sounds: readonly ("heart" | "wrong" | "scare")[];
  levels: { ambience: number; heart: number };
};

// ---- parts of each Phase ----

const LOBBY_PARTS: ReadonlySet<ScenePart> = new Set<ScenePart>(["room", "fog", "dust", "lobby-art"]);
const PLAYING_PARTS: ReadonlySet<ScenePart> = new Set<ScenePart>([
  "room", "fog", "dust", "stars", "board", "letters", "planchette", "heart", "candle", "cost-text", "cracks",
  "wood-face", "red-edge", "blackout",
]);
const WON_PARTS: ReadonlySet<ScenePart> = new Set<ScenePart>([
  "room", "fog", "dust", "stars", "board", "letters", "heart", "candle", "cracks", "wood-face",
  "ghost", "won-text", "ghost-name",
]);
const SCARE_PARTS: ReadonlySet<ScenePart> = new Set<ScenePart>(["scare"]);
const LOST_PARTS: ReadonlySet<ScenePart> = new Set<ScenePart>([
  "room", "fog", "dust", "board", "letters", "heart", "candle", "wick-ember", "lost-smoke",
  "ghost-name", "lost-text",
]);

/** The one table of which parts show in each Phase (Requirements 5.1, 13.3, 14.1, 14.3 to 14.7, 15.1). */
export function scenePartsFor(phase: Phase, scareOn: boolean): ReadonlySet<ScenePart> {
  switch (phase) {
    case "lobby":
      return LOBBY_PARTS;
    case "playing":
      return PLAYING_PARTS;
    case "won":
      return WON_PARTS;
    case "lost":
      return scareOn ? SCARE_PARTS : LOST_PARTS;
  }
}

// ---- helpers (moved here from the old board drawing) ----

/** Share of the Candle left, from 0 (fully burned) to 1. Anything not a positive number counts as 0. */
export function candleFraction(candle: number): number {
  if (!Number.isFinite(candle) || candle <= 0) return 0;
  return Math.min(1, candle / CANDLE_START_MS);
}

/** A Lockable_Letter: not a Dark_Letter, or a Dark_Letter while lit. */
export function isLockable(s: RoundState, letter: string, now: Ms): boolean {
  return !s.dark.includes(letter) || now < s.litUntil;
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

// ---- state ----

const ZERO_CYCLES: Cycles = { flameOuter: 0, flameMiddle: 0, flameCore: 0, sway: 0, lean: 0, glow: 0, fog: 0, fogLoop: 0 };

export function initialFrameState(): FrameState {
  return {
    at: null,
    win: null,
    layout: null,
    lobbyPlace: null,
    drawnI: 0,
    cycles: ZERO_CYCLES,
    pointer: { x: POINTER_START.x, y: POINTER_START.y },
    fx: initialFx(),
    flicker: null,
    flash: { starts: [], redStarts: [] },
    heart: null,
    round: null,
    ends: { wonAt: null, scareFrom: null },
    lobbyDirty: false,
  };
}

// Layout numbers of the parts that are not fields, in Board units.
const LETTER_FONT_UNITS = 50;
const BLANK_Y = 410; // baseline of the blanks, between row 2 and YES / NO
const BLANK_W = 60;
const BLANK_PITCH = 90;
// The Ghost_Figure at rest: tall (height over twice its width), centred across the Board, its
// bottom above the Ghost_Name row. It only moves up from here (Requirements 13.2, 13.4).
const GHOST_W = 150;
const GHOST_H = 340;
const GHOST_BOTTOM = 360;
const WON_TEXT_Y = 480; // below the Ghost_Name row, between YES and NO
const WON_TEXT_SIZE = 36;
const LOST_TEXT_Y = 160; // over the letter rows
const LOST_TEXT_SIZE = 80;

function advanceAll(c: Cycles, i: number, dt: number): Cycles {
  const len = loopLengths(i, c.fogLoop);
  const fog = advanceCycle(c.fog, dt, len.fog);
  return {
    flameOuter: advanceCycle(c.flameOuter, dt, len.flameOuter),
    flameMiddle: advanceCycle(c.flameMiddle, dt, len.flameMiddle),
    flameCore: advanceCycle(c.flameCore, dt, len.flameCore),
    sway: advanceCycle(c.sway, dt, len.sway),
    lean: advanceCycle(c.lean, dt, len.lean),
    glow: advanceCycle(c.glow, dt, len.glow),
    fog,
    fogLoop: fog < c.fog ? c.fogLoop + 1 : c.fogLoop,
  };
}

function newRoundLook(startedAt: Ms): RoundLook {
  const seed = Number.isFinite(startedAt) ? Math.trunc(startedAt) : 0;
  return {
    startedAt,
    seed,
    jitter: pickJitter(seed),
    cracks: crackPaths(seed),
    blackoutK: 0,
    nextBlackout: blackoutPlan(seed, startedAt, 0),
    blackout: null,
  };
}

function candleLook(c: Cycles, i: number, round: Ms): CandleLook {
  const glow = glowLevel(c, i);
  return {
    flame: flameShape(c, i, 1),
    flameLevel: 1,
    glow,
    boardLight: BOARD_LIGHT_OPACITY * glow,
    smoke: smokeWisps(round, false),
  };
}

/** The letters, YES and NO at their field centres (Requirement 5.7). */
function lettersOf(layout: SceneLayout, s: RoundState, now: Ms): LetterLook[] {
  const k = layout.scale;
  return FIELDS.map((f) => {
    const r = f.rect;
    // Won and Lost draw every letter the same way, Dark_Letters included (13.3, 14.4).
    const ends = s.phase === "won" || s.phase === "lost";
    const dull = !ends && f.row !== null && s.dark.includes(f.id) && !(now < s.litUntil);
    return {
      id: f.id,
      x: layout.board.x + ((r.x0 + r.x1) / 2) * k,
      y: layout.board.y + ((r.y0 + r.y1) / 2) * k,
      size: LETTER_FONT_UNITS * k,
      colour: ends
        ? s.phase === "won" ? THEME.colours.wonLetter : THEME.colours.lostLetter
        : dull ? THEME.colours.darkLetter : THEME.colours.boardGold,
      dull,
    };
  });
}

function blanksOf(layout: SceneLayout, s: RoundState): NonNullable<SceneFrame["blanks"]> {
  const k = layout.scale;
  const n = s.name.length;
  const x0 = BOARD_W / 2 - ((n - 1) * BLANK_PITCH) / 2;
  const underlines: { x: number; y: number; w: number }[] = [];
  const spelled: { x: number; y: number; text: string; index: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = layout.board.x + (x0 + i * BLANK_PITCH) * k;
    const y = layout.board.y + BLANK_Y * k;
    underlines.push({ x, y, w: BLANK_W * k });
    if (i < s.spelled.length) spelled.push({ x, y, text: s.spelled.charAt(i), index: i });
  }
  return { underlines, spelled };
}

function holdBox(layout: SceneLayout, letter: string): Box | null {
  const f = FIELDS.find((x) => x.id === letter);
  if (f === undefined) return null;
  const k = layout.scale;
  return {
    x: layout.board.x + f.rect.x0 * k,
    y: layout.board.y + f.rect.y0 * k,
    w: (f.rect.x1 - f.rect.x0) * k,
    h: (f.rect.y1 - f.rect.y0) * k,
  };
}

/** One animation frame. */
export function stepFrame(prev: FrameState, input: FrameInput): FrameOut {
  const { now, view } = input;
  const state = view.state;

  // 1. Layout: only when the window size changed.
  const sizeChanged = prev.layout === null || prev.win === null || prev.win.w !== input.win.w || prev.win.h !== input.win.h;
  const layout = sizeChanged || prev.layout === null ? sceneLayout(input.win.w, input.win.h) : prev.layout;
  const lobbyPlace = sizeChanged || prev.lobbyPlace === null ? lobbyCandlePlace(input.win.w, input.win.h) : prev.lobbyPlace;

  // Drain the reports (Cost_Text, pointer reset, sounds).
  let fx = prev.fx;
  for (const r of input.reports) fx = fxReport(fx, r);
  const f = fxFrame(fx, now, state);

  // Per-Round picks: made on the first frame of a new `startedAt`, dropped in the Lobby.
  const newRound = state !== null && prev.round?.startedAt !== state.startedAt;
  const round = state === null ? null : newRound ? newRoundLook(state.startedAt) : prev.round;

  // 2. Intensity. One target and one Drawn_Intensity per frame; the capped frame time.
  const dt = prev.at === null ? Number.NaN : Math.min(now - prev.at, MAX_FRAME_MS);
  const target =
    state === null
      ? 0
      : intensityOf({
          phase: state.phase,
          spelled: state.spelled.length,
          nameLength: state.name.length,
          candle: state.candle,
          candleStart: CANDLE_START_MS,
        });
  const drawnI = newRound ? target : easeIntensity(prev.drawnI, target, dt, INTENSITY_EASE_MS);

  // 3. Cycles.
  const cycles = advanceAll(prev.cycles, drawnI, dt);

  // The drawn Pointer moves part of the way to the Rules' Pointer; a new Round starts on it.
  // In Lost the Planchette stays at its last drawn place (Requirement 9.8).
  let pointer = prev.pointer;
  if (state !== null && (newRound || state.phase !== "lost")) {
    pointer = newRound ? { x: state.pointer.x, y: state.pointer.y } : smoothToward(prev.pointer, state.pointer);
  }

  const phase: Phase = state === null ? view.phase : state.phase;
  const scareOn = phase === "lost" && now < f.fx.scareUntil;
  const playingNow = state !== null && phase === "playing";

  // End animations run from the first frame of their Phase and are dropped in every other Phase,
  // so none survives into the Lobby or a later Round (Requirements 15.2, 15.4, 15.6).
  const ends: FrameState["ends"] =
    state === null
      ? { wonAt: null, scareFrom: null }
      : phase === "won"
        ? { wonAt: prev.ends.wonAt ?? now, scareFrom: null }
        : phase === "lost"
          ? { wonAt: null, scareFrom: prev.ends.scareFrom ?? now }
          : { wonAt: null, scareFrom: null };
  const wonT = ends.wonAt === null ? 0 : now - ends.wonAt;
  const lostT = ends.scareFrom === null ? 0 : now - Math.max(ends.scareFrom, f.fx.scareUntil);
  const live = phase === "playing" || phase === "won"; // the Intensity effects of Requirement 12.1

  // 4. Feedback: the Candle_Flicker and the Heart_Pulse start in this frame with no guard between.
  const flicker = f.flicker ? triggerFlicker(newRound ? null : prev.flicker, now) : newRound ? null : prev.flicker;
  let heart = newRound || !playingNow ? null : prev.heart;
  if (playingNow && f.beat !== null) {
    heart = {
      beatAt: now,
      peakScale: blend(HEART_PEAK_SCALE_CALM, HEART_PEAK_SCALE_FRENZY, drawnI),
      peakGlowPct: blend(HEART_PEAK_GLOW_CALM_PCT, HEART_PEAK_GLOW_FRENZY_PCT, drawnI),
    };
  }
  const costStarted = f.fx.costText !== null && f.fx.costText !== fx.costText;
  const wrongStarted = f.sounds.includes("wrong");
  const scareStarted = f.sounds.includes("scare");

  // 5. Flash_Guard: this frame's counted starts, and each due Blackout.
  const beatStarted = heart !== null && heart.beatAt === now;
  const kinds: ScreenFlashKind[] = [];
  const red: ScreenRedKind[] = [];
  if (scareStarted) {
    kinds.push("scare");
    red.push("scare");
  }
  if (wrongStarted) {
    kinds.push("wrong-flash");
    red.push("wrong-flash");
  }
  if (f.flicker) kinds.push("candle-flicker");
  if (costStarted) red.push("cost-text");
  if (beatStarted) {
    kinds.push("heart-glow");
    red.push("heart", "heart-glow");
    if (drawnI > 0) {
      kinds.push("red-edge", "crack-glow");
      red.push("red-edge", "crack-glow");
    }
  }
  let look = round;
  const planDue = look !== null && playingNow && now >= look.nextBlackout.at;
  const guarded = screenFlashFrame(
    prev.flash,
    now,
    { kinds, red, blackoutDue: planDue && drawnI > 0, playing: playingNow },
    layout,
  );
  if (look !== null && planDue) {
    // The due dip starts or is skipped; the next one keeps its own planned time (Requirement 4.8).
    const plan = look.nextBlackout;
    const kNext = look.blackoutK + 1;
    look = {
      ...look,
      blackoutK: kNext,
      nextBlackout: blackoutPlan(look.seed, look.startedAt, kNext),
      blackout: guarded.blackout ? { start: now, len: plan.len, depth: plan.depth } : look.blackout,
    };
  }
  const parts = scenePartsFor(phase, scareOn);

  // 6. Scene.
  const scene: SceneFrame = { parts, layout, drawnI };
  const k = layout.scale;
  if (parts.has("room")) scene.room = { colour: phase === "lost" ? THEME.colours.roomLost : THEME.colours.room };
  if (parts.has("fog")) scene.fog = { offset: fogOffset(cycles), opacity: fogOpacity(drawnI) };
  if (parts.has("dust")) {
    const k = layout.scale;
    // The motes cross the whole window height, from the bottom edge to the top edge.
    scene.dust = dustMotes(now, k > 0 ? layout.win.h / k : undefined).map((m) => ({ x: m.x * layout.win.w, y: layout.win.h - m.y * k, alpha: m.alpha }));
  }
  // Room_Stars and Night_Shade: the shade grows with Drawn_Intensity, and the stars fade under it.
  if (parts.has("stars")) {
    scene.stars = { opacity: 1 - NIGHT_STAR_FADE * drawnI };
    if (drawnI > 0) scene.nightShade = NIGHT_SHADE_MAX * drawnI;
  }
  if (parts.has("lobby-art")) scene.lobbyArt = true;
  if (parts.has("lobby-candle")) {
    scene.lobbyCandle = { ...candleLook(cycles, drawnI, now), base: lobbyPlace.base, scale: lobbyPlace.scale };
  }
  if (state !== null && parts.has("board")) {
    scene.board = {
      box: layout.board,
      colour: phase === "lost" ? THEME.colours.woodLost : THEME.colours.wood,
      ornament: phase === "lost" ? THEME.colours.lostLetter : THEME.colours.boardRim,
      ...(phase === "lost" ? { shade: THEME.colours.lostShade } : {}),
    };
    if (live) {
      const shake = boardShake(now, drawnI);
      scene.boardShake = { dx: shake.dx * k, dy: shake.dy * k, rot: shake.rot };
    }
    if (parts.has("letters")) {
      scene.letters = lettersOf(layout, state, now);
      if (look !== null && live) {
        const picked = new Map(look.jitter.map((j) => [j.letter, j]));
        scene.letters = scene.letters.map((l) => {
          const j = picked.get(l.id);
          if (j === undefined) return l;
          const o = letterJitter(now, drawnI, j);
          return { ...l, jitter: { dx: o.dx * k, dy: o.dy * k, rot: o.rot } };
        });
      }
      if (phase === "playing") {
        scene.blanks = blanksOf(layout, state);
        const mark = holdMark(state, now);
        const box = mark === null ? null : holdBox(layout, mark.letter);
        scene.holdMark = mark === null || box === null ? null : { ...mark, box };
      }
    }
    if (parts.has("planchette")) {
      // Shown in Playing only; Won and Lost leave it out of the parts (Look check fixes, item 6).
      const tr = live ? pointerTremble(now, drawnI) : { dx: 0, dy: 0 };
      scene.planchette = {
        cx: layout.board.x + pointer.x * layout.scale,
        cy: layout.board.y + pointer.y * layout.scale,
        tremble: { dx: tr.dx * k, dy: tr.dy * k },
        opacity: 1,
      };
    }
    if (parts.has("heart")) {
      const rest = { w: HEART_REST_W * layout.scale, h: HEART_REST_H * layout.scale };
      const hb = layout.heart;
      scene.heart = {
        box: { x: hb.x + (hb.w - rest.w) / 2, y: hb.y + (hb.h - rest.h) / 2, w: rest.w, h: rest.h },
        scale: 1,
        glow: phase === "lost" ? 0 : HEART_RESTING_GLOW,
        colour: phase === "lost" ? THEME.colours.heartDull : THEME.colours.heart,
      };
      if (heart !== null) {
        const p = heartPulse(now - heart.beatAt, heart.peakScale, heart.peakGlowPct);
        scene.heart = { ...scene.heart, scale: p.scale, glow: p.glow };
      }
    }
    if (parts.has("candle")) {
      const frac = candleFraction(state.candle);
      const waxUnits = frac > 0 ? Math.max(WAX_STUB_H, WAX_FULL_H * frac) : WAX_STUB_H;
      const cb = layout.candle;
      const wickY = cb.y + cb.h - (CANDLE_DISH_H + waxUnits + WICK_H) * k;
      const lit = frac > 0;
      const look0 = candleLook(cycles, drawnI, now - state.startedAt);
      scene.candle = lit
        ? { ...look0, flameLevel: flicker === null ? 1 : flickerLevel(flicker, now), box: cb, waxHeight: waxUnits * k, wickY, lit }
        : {
            // The Stub: no flame, Glow or Board_Light; the Wick_Ember pulses and Lost wisps rise (10.7, 10.8).
            ...look0,
            flameLevel: 0,
            glow: 0,
            boardLight: 0,
            smoke: smokeWisps(phase === "lost" ? lostT : now - state.startedAt, true),
            ember: emberLevel(phase === "lost" ? lostT : now - state.startedAt),
            box: cb,
            waxHeight: waxUnits * k,
            wickY,
            lit,
          };
    }
    if (phase === "won") {
      const g = ghostRise(wonT);
      const gw = GHOST_W * k;
      const gh = GHOST_H * k;
      scene.ghost = {
        box: { x: layout.board.x + (BOARD_W / 2) * k - gw / 2, y: layout.board.y + (GHOST_BOTTOM - GHOST_H) * k, w: gw, h: gh },
        offset: g.offset * k,
        opacity: g.opacity,
        colour: THEME.colours.ghost,
        halo: ghostHaloLevel(wonT),
      };
      scene.wonText = {
        text: WON_TEXT_PREFIX + state.name,
        x: layout.board.x + (BOARD_W / 2) * k,
        y: layout.board.y + WON_TEXT_Y * k,
        size: WON_TEXT_SIZE * k,
        colour: THEME.colours.wonText,
      };
    }
    if (phase === "won" || phase === "lost") {
      const b = blanksOf(layout, state);
      const full = state.name;
      scene.ghostName = {
        underlines: b.underlines,
        letters: b.underlines.map((u, index) => ({ x: u.x, y: u.y, text: full.charAt(index), index })),
        colour: phase === "won" ? THEME.colours.ghostWhite : THEME.colours.lostName,
        glow: phase === "won",
      };
    }
    if (parts.has("lost-text")) {
      scene.lostText = {
        text: LOST_TEXT,
        x: layout.board.x + (BOARD_W / 2) * k,
        y: layout.board.y + LOST_TEXT_Y * k,
        size: LOST_TEXT_SIZE * k,
        colour: THEME.colours.lostText,
      };
    }
    if (parts.has("cost-text")) {
      const c = f.fx.costText;
      scene.costText = c !== null && now < c.until ? { text: c.text, box: layout.costText } : null;
    }
    const beats = heart === null ? [] : [heart.beatAt];
    const wrong = f.fx.wrong;
    if (wrong !== null && phase === "playing" && wrongFlashLevel(now - (wrong.until - WRONG_FLASH_MS)) > 0) {
      const box = holdBox(layout, wrong.letter);
      if (box !== null) scene.wrongFlash = { letter: wrong.letter, box };
    }
    if (parts.has("cracks") && look !== null && drawnI > 0) {
      scene.cracks = { paths: look.cracks, opacity: blend(0, CRACK_OPACITY_FRENZY, drawnI), glow: crackGlowLevel(now, beats, drawnI) * crackGlowPulse(now) };
    }
    if (parts.has("wood-face")) {
      const level = woodFaceLevel(now / WOOD_FACE_LOOP_MS) * drawnI;
      if (level > 0) scene.woodFace = { opacity: level };
    }
    if (parts.has("red-edge")) {
      const level = redEdgeLevel(now, beats, drawnI);
      if (level > 0) scene.redEdge = { opacity: level, width: layout.redEdgeW };
    }
    if (parts.has("blackout") && look !== null && look.blackout !== null && now < look.blackout.start + look.blackout.len) {
      const level = look.blackout.depth * drawnI;
      if (level > 0) scene.blackout = { opacity: level };
    }
  }

  // DOM view.
  const inLobby = view.phase === "lobby";
  const dom: DomFrame = {
    layoutChanged: sizeChanged,
    layout,
    lobby: inLobby
      ? {
          rows: seatRows(input.players, input.phantoms),
          shell: input.shell,
          showSeatChoice: showSeatChoice(input.humans),
          showGuidesChoice: showGuidesChoice(input.humans),
          humans: input.humans,
          startEnabled: input.humans > 0 && !view.waiting,
          joinFailed: view.joinFailed,
          column: lobbyPlace.column,
        }
      : null,
    round: inLobby
      ? null
      : {
          status: phase === "playing" ? roundStatus(input.shell) : "", // hidden in Won and Lost (5.8)
          roomCode: input.shell.room === null ? null : input.shell.room.code,
          playAgain: state !== null && playAgainShown(state.phase, f.fx, now),
        },
  };

  // 7. Sound levels, at this frame's one Drawn_Intensity.
  const levels = {
    ambience: scareOn ? 0 : blend(AMBIENCE_LEVEL_CALM, AMBIENCE_LEVEL_FRENZY, drawnI),
    heart: blend(HEART_SOUND_LEVEL_CALM, HEART_SOUND_LEVEL_FRENZY, drawnI),
  };

  const next: FrameState = {
    ...prev,
    at: now,
    win: { w: input.win.w, h: input.win.h },
    layout,
    lobbyPlace,
    drawnI,
    cycles,
    pointer,
    fx: f.fx,
    flicker,
    flash: guarded.g,
    heart,
    round: look,
    ends,
  };
  return { state: next, scene, dom, sounds: f.sounds, levels };
}

/** The Round_Status_Line: the warnings and the status text joined with " · " (Requirement 5.8). */
function roundStatus(shell: ShellInfo): string {
  const warnings = shell.room === null ? [] : shell.room.warnings;
  return [...warnings, ...(shell.status === "" ? [] : [shell.status])].join(" \u00b7 ");
}
