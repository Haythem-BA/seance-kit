// The Rules of Spirit Board (pure). No DOM, no network, no timers: the time and
// the random values come in as arguments, and every function returns a new value.
import type { Ms, PlayerId } from "../../kit/sync/messages.ts";
import { BOARD_H, BOARD_W, POINTER_START, letterAt } from "./board.ts";
import { makeFakeClue, makeRealClue } from "./clues.ts";
import type { Clue } from "./clues.ts";
import {
  BURN_RATE,
  CANDLE_START_MS,
  DARK_LETTER_COUNT,
  DRIFT_CHANGE_MS,
  DRIFT_SPEED,
  FAKE_CLUE_CHANCE,
  FAKE_CLUE_DELAY_MS,
  LOCK_HOLD_MS,
  POINTER_MAX_SPEED,
  SIGNAL_GAP_MS,
  TILT_DEAD_ZONE,
  TILT_FULL_SPEED,
  WRONG_LOCK_COST_MS,
} from "./constants.ts";
import { NAME_LIST } from "./names.ts";
import { nextRandom, randomInt, randomRange, seedRng, shuffle } from "./random.ts";
import type { Rng } from "./random.ts";

export type Role = "guide" | "seer" | "medium" | "keeper";
export const ROLES: readonly Role[] = ["guide", "seer", "medium", "keeper"]; // also the Role_View order
export type Phase = "lobby" | "playing" | "won" | "lost";
export type SeatMode = "share" | "fill";
export type Seat = { id: PlayerId; slot: number };
export type Holders = Readonly<Record<Role, PlayerId | null>>; // null: unheld

export type Vec = { x: number; y: number };
export type ShownClue = { text: string; letters: readonly string[]; fake: boolean };

export type RoundState = {
  phase: "playing" | "won" | "lost";
  startedAt: Ms; // Round start = deal time
  rng: Rng;
  name: string; // Ghost_Name
  spelled: string; // Spelled_Letters (a prefix of name)
  dark: readonly string[]; // Dark_Letters, sorted
  litUntil: Ms;
  pointer: Vec;
  tilt: readonly [number, number]; // the Guide's current tilt
  drift: { angle: number; nextAt: Ms };
  hold: { letter: string | null; ms: number };
  blocked: string | null; // last locked letter, until the Pointer leaves its field
  candle: Ms; // Candle_Time
  beats: {
    cued: number;
    judged: number;
    kept: readonly number[];
    missed: number;
    offBeat: number;
  };
  shake: { open: { start: Ms; end: Ms } | null; nextAt: Ms; offFlash: number };
  clues: {
    real: Clue;
    fake: Clue | null;
    fakeAt: Ms | null;
    fakeFirst: boolean;
    fakeShown: boolean;
    madeAt: Ms;
  };
  holders: Holders;
};

export type Report = {
  wrongLock: string | null; // the letter of a wrong Lock in this call
  offBeat: number; // Off_Beat_Taps judged in this call
  missed: number; // Missed_Beats counted in this call
  offFlash: number; // Off_Flash_Shakes in this call
  beat: number | null; // latest newly reached Beat: one Beat_Cue
  signal: boolean; // a Medium_Signal is due now
  cluesChanged: boolean;
  ended: "won" | "lost" | null;
};
export type CallResult = { state: RoundState; report: Report };

const LETTERS: readonly string[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function emptyReport(): Report {
  return {
    wrongLock: null,
    offBeat: 0,
    missed: 0,
    offFlash: 0,
    beat: null,
    signal: false,
    cluesChanged: false,
    ended: null,
  };
}

/** How many Phantoms the deal needs for this many Human_Players and Seat_Mode. */
export function phantomsNeeded(humans: number, mode: SeatMode): 0 | 1 | 2 {
  if (humans === 1) return 2;
  if (humans === 2) return mode === "fill" ? 2 : 0;
  if (humans === 3) return mode === "fill" ? 1 : 0;
  return 0;
}

/**
 * Deal the 4 Roles. Returns null when there are no humans or when the number of
 * Phantom ids is not `phantomsNeeded`.
 */
export function dealRoles(
  humans: readonly Seat[],
  phantoms: readonly PlayerId[],
  mode: SeatMode,
  rng: Rng,
): { holders: Holders; rng: Rng } | null {
  const count = humans.length;
  if (count === 0) return null;
  if (phantoms.length !== phantomsNeeded(count, mode)) return null;

  const bySlot = humans.slice().sort((a, b) => a.slot - b.slot);
  const seated = bySlot.slice(0, 4).map((h) => h.id);

  if (count === 1) {
    const [human] = seated as [PlayerId];
    const [p0, p1] = phantoms as [PlayerId, PlayerId];
    return { holders: { guide: human, seer: human, medium: p0, keeper: p1 }, rng };
  }

  const order = shuffle(rng, seated);
  const [h0, h1, h2, h3] = order.value as PlayerId[];
  let next = order.rng;

  if (count === 2) {
    if (mode === "share") {
      return {
        holders: { guide: h0 as PlayerId, keeper: h0 as PlayerId, seer: h1 as PlayerId, medium: h1 as PlayerId },
        rng: next,
      };
    }
    const [p0, p1] = phantoms as [PlayerId, PlayerId];
    return {
      holders: { guide: h0 as PlayerId, seer: h1 as PlayerId, medium: p0, keeper: p1 },
      rng: next,
    };
  }

  if (count === 3) {
    const pick = randomInt(next, 2);
    next = pick.rng;
    if (mode === "share") {
      // pick 0: Guide and Keeper stay whole; pick 1: Seer and Medium stay whole.
      const holders: Holders =
        pick.value === 0
          ? { guide: h0 as PlayerId, keeper: h0 as PlayerId, seer: h1 as PlayerId, medium: h2 as PlayerId }
          : { seer: h0 as PlayerId, medium: h0 as PlayerId, guide: h1 as PlayerId, keeper: h2 as PlayerId };
      return { holders, rng: next };
    }
    const [p0] = phantoms as [PlayerId];
    const holders: Holders =
      pick.value === 0
        ? { guide: h0 as PlayerId, seer: h1 as PlayerId, medium: h2 as PlayerId, keeper: p0 }
        : { guide: h0 as PlayerId, seer: h1 as PlayerId, keeper: h2 as PlayerId, medium: p0 };
    return { holders, rng: next };
  }

  // 4 to 8 humans: the 4 lowest Slots, one Role each in ROLES order.
  return {
    holders: { guide: h0 as PlayerId, seer: h1 as PlayerId, medium: h2 as PlayerId, keeper: h3 as PlayerId },
    rng: next,
  };
}

/** The first Clue_Set of a Real_Clue for `letter`, and maybe a pending Fake_Clue. */
function makeClues(letter: string, now: Ms, rng: Rng): { clues: RoundState["clues"]; rng: Rng } {
  const real = makeRealClue(letter, rng);
  const chance = nextRandom(real.rng);
  if (chance.value >= FAKE_CLUE_CHANCE) {
    return {
      clues: { real: real.clue, fake: null, fakeAt: null, fakeFirst: false, fakeShown: false, madeAt: now },
      rng: chance.rng,
    };
  }
  const fake = makeFakeClue(letter, real.clue, chance.rng);
  const delay = randomRange(fake.rng, FAKE_CLUE_DELAY_MS.min, FAKE_CLUE_DELAY_MS.max);
  const order = nextRandom(delay.rng);
  return {
    clues: {
      real: real.clue,
      fake: fake.clue,
      fakeAt: now + delay.value,
      fakeFirst: order.value < 0.5,
      fakeShown: false,
      madeAt: now,
    },
    rng: order.rng,
  };
}

/** Start a Round: deal, draw the Ghost_Name, the Dark_Letters and the first times and Clue_Set. */
export function startRound(a: {
  humans: readonly Seat[];
  phantoms: readonly PlayerId[];
  mode: SeatMode;
  seed: number;
  now: Ms;
}): { ok: true; state: RoundState } | { ok: false; why: "no-players" | "phantom-count" } {
  if (a.humans.length === 0) return { ok: false, why: "no-players" };
  const dealt = dealRoles(a.humans, a.phantoms, a.mode, seedRng(a.seed));
  if (dealt === null) return { ok: false, why: "phantom-count" };

  const nameDraw = randomInt(dealt.rng, NAME_LIST.length);
  const name = NAME_LIST[nameDraw.value] as string;

  // Dark_Letters: one letter of the name, then DARK_LETTER_COUNT - 1 of the other 25.
  const inName = randomInt(nameDraw.rng, name.length);
  const first = name.charAt(inName.value);
  const others = shuffle(
    inName.rng,
    LETTERS.filter((l) => l !== first),
  );
  const dark = [first, ...others.value.slice(0, DARK_LETTER_COUNT - 1)].sort();

  const angle = randomRange(others.rng, 0, 2 * Math.PI);
  const gap = randomRange(angle.rng, SIGNAL_GAP_MS.min, SIGNAL_GAP_MS.max);
  const made = makeClues(name.charAt(0), a.now, gap.rng);

  return {
    ok: true,
    state: {
      phase: "playing",
      startedAt: a.now,
      rng: made.rng,
      name,
      spelled: "",
      dark,
      litUntil: a.now,
      pointer: { x: POINTER_START.x, y: POINTER_START.y },
      tilt: [0, 0],
      drift: { angle: angle.value, nextAt: a.now + DRIFT_CHANGE_MS },
      hold: { letter: null, ms: 0 },
      blocked: null,
      candle: CANDLE_START_MS,
      beats: { cued: 0, judged: 0, kept: [], missed: 0, offBeat: 0 },
      shake: { open: null, nextAt: a.now + gap.value, offFlash: 0 },
      clues: made.clues,
      holders: dealt.holders,
    },
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * The Pointer velocity (Board units per ms) for a Guide tilt `[x, y]`: 0 up to
 * the dead zone, rising linearly to POINTER_MAX_SPEED at the full-speed angle,
 * in the direction of the tilt (y > 0 goes down).
 */
export function guideVelocity(tilt: readonly [number, number]): Vec {
  const [x, y] = tilt;
  const size = Math.hypot(x, y);
  if (!Number.isFinite(size) || size <= TILT_DEAD_ZONE) return { x: 0, y: 0 };
  const speed =
    size >= TILT_FULL_SPEED
      ? POINTER_MAX_SPEED
      : (POINTER_MAX_SPEED * (size - TILT_DEAD_ZONE)) / (TILT_FULL_SPEED - TILT_DEAD_ZONE);
  // "+ 0" turns a -0 into 0.
  return { x: (x / size) * speed + 0, y: (y / size) * speed + 0 };
}

function isTiltValue(v: unknown): v is [number, number] {
  return (
    Array.isArray(v) &&
    v.length === 2 &&
    v.every((n) => typeof n === "number" && Number.isInteger(n) && n >= -90 && n <= 90)
  );
}

/** Use a Tilt_Value from the Guide's Role_Holder. Anything else changes nothing. */
export function applyTilt(s: RoundState, from: PlayerId, v: unknown): RoundState {
  if (s.phase !== "playing") return s;
  if (s.holders.guide !== from) return s;
  if (!isTiltValue(v)) return s;
  if (s.tilt[0] === v[0] && s.tilt[1] === v[1]) return s;
  return { ...s, tilt: [v[0], v[1]] };
}

/**
 * One Round step: the step length, the Drift change, the move, the hold and
 * Lock, the burn, the Fake_Clue and the end check. Beats and Shake_Windows are
 * not part of this yet.
 */
export function step(s: RoundState, now: Ms, stepMs: number): CallResult {
  if (s.phase !== "playing") return { state: s, report: emptyReport() };

  // 1. The step length: below 0 or not finite counts as 0.
  const dt = Number.isFinite(stepMs) && stepMs > 0 ? stepMs : 0;

  // 2. Drift: a new direction when its time has come.
  let rng = s.rng;
  let drift = s.drift;
  if (now >= drift.nextAt) {
    const angle = randomRange(rng, 0, 2 * Math.PI);
    rng = angle.rng;
    drift = { angle: angle.value, nextAt: now + DRIFT_CHANGE_MS };
  }

  // 3. Move by the Guide's tilt plus the Drift, and stay on the Board.
  const v = guideVelocity(s.tilt);
  const x = clamp(s.pointer.x + (v.x + DRIFT_SPEED * Math.cos(drift.angle)) * dt, 0, BOARD_W);
  const y = clamp(s.pointer.y + (v.y + DRIFT_SPEED * Math.sin(drift.angle)) * dt, 0, BOARD_H);
  const pointer = x === s.pointer.x && y === s.pointer.y ? s.pointer : { x, y };

  // 4. Hold and Lock, judged at the end of the step. `blocked` stays only while
  // the Pointer is still in the field of the last Locked letter.
  const field = letterAt(pointer);
  const blocked = s.blocked !== null && s.blocked === field ? s.blocked : null;
  let hold = s.hold;
  let spelled = s.spelled;
  let clues = s.clues;
  let nextBlocked = blocked;
  let cost = 0;
  let wrongLock: string | null = null;
  let cluesChanged = false;
  const lockable =
    field !== null && field !== blocked && (!s.dark.includes(field) || now < s.litUntil);
  if (lockable) {
    const ms = (s.hold.letter === field ? s.hold.ms : 0) + dt;
    if (ms >= LOCK_HOLD_MS) {
      nextBlocked = field;
      hold = { letter: null, ms: 0 };
      if (field === nextLetter(s)) {
        spelled = s.spelled + field;
        if (spelled.length < s.name.length) {
          const made = makeClues(s.name.charAt(spelled.length), now, rng);
          clues = made.clues;
          rng = made.rng;
          cluesChanged = true;
        }
      } else {
        cost = WRONG_LOCK_COST_MS;
        wrongLock = field;
      }
    } else if (hold.letter !== field || hold.ms !== ms) {
      hold = { letter: field, ms };
    }
  } else if (hold.letter !== null || hold.ms !== 0) {
    hold = { letter: null, ms: 0 };
  }

  // 5. Burn (and the cost of a wrong Lock).
  const candle = s.candle - cost - BURN_RATE * dt;

  // 8. Fake_Clue: show the pending one once its time has come. It stays until the Clue_Set is replaced.
  if (clues.fake !== null && !clues.fakeShown && clues.fakeAt !== null && now >= clues.fakeAt) {
    clues = { ...clues, fakeShown: true };
    cluesChanged = true;
  }

  // 9. End: Won before Lost.
  const phase: RoundState["phase"] = spelled === s.name ? "won" : candle <= 0 ? "lost" : "playing";

  if (
    rng === s.rng &&
    drift === s.drift &&
    pointer === s.pointer &&
    candle === s.candle &&
    phase === s.phase &&
    hold === s.hold &&
    nextBlocked === s.blocked &&
    spelled === s.spelled &&
    clues === s.clues
  ) {
    return { state: s, report: emptyReport() };
  }
  const report = emptyReport();
  report.wrongLock = wrongLock;
  report.cluesChanged = cluesChanged;
  if (phase !== "playing") report.ended = phase;
  return {
    state: { ...s, rng, drift, pointer, hold, blocked: nextBlocked, spelled, clues, candle, phase },
    report,
  };
}

/** The Roles a Player holds, in ROLES order. */
export function rolesOf(s: RoundState, id: PlayerId): Role[] {
  return ROLES.filter((r) => s.holders[r] === id);
}

/** The current Clue_Set in order: the Real_Clue, with the Fake_Clue before or after it once shown. */
export function clueSet(s: RoundState): readonly ShownClue[] {
  const real: ShownClue = { text: s.clues.real.text, letters: s.clues.real.letters, fake: false };
  if (!s.clues.fakeShown || s.clues.fake === null) return [real];
  const fake: ShownClue = { text: s.clues.fake.text, letters: s.clues.fake.letters, fake: true };
  return s.clues.fakeFirst ? [fake, real] : [real, fake];
}

/** The next letter to Lock, or null when the whole name is spelled. */
export function nextLetter(s: RoundState): string | null {
  return s.spelled.length < s.name.length ? s.name.charAt(s.spelled.length) : null;
}
