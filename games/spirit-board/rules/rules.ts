// The Rules of Spirit Board (pure). No DOM, no network, no timers: the time and
// the random values come in as arguments, and every function returns a new value.
import type { InputEvent } from "../../../kit/inputs/events.ts";
import type { Ms, PlayerId } from "../../../kit/sync/messages.ts";
import { POINTER_RANGE, POINTER_START, letterAt } from "./board.ts";
import { makeFakeClue, makeRealClue } from "./clues.ts";
import type { Clue } from "./clues.ts";
import {
  BEAT_EARLY_MS,
  BEAT_INTERVAL_MS,
  BEAT_LATE_MS,
  BURN_RATE,
  CANDLE_START_MS,
  DARK_LETTER_COUNT,
  DRIFT_CHANGE_MS,
  DRIFT_SPEED,
  FAKE_CLUE_CHANCE,
  FAKE_CLUE_DELAY_MS,
  LIGHT_TIME_MS,
  LOCK_HOLD_MS,
  MISS_COST_MS,
  OFF_BEAT_COST_MS,
  OFF_FLASH_COST_MS,
  POINTER_MAX_SPEED,
  SHAKE_WINDOW_MS,
  SIGNAL_GAP_MS,
  TILT_DEAD_ZONE,
  TILT_FULL_SPEED,
  WRONG_LOCK_COST_MS,
} from "../constants.ts";
import { NAME_LIST } from "./names.ts";
import { nextRandom, randomInt, randomRange, seedRng, shuffle } from "./random.ts";
import type { Rng } from "./random.ts";

export type Role = "guide" | "seer" | "medium" | "keeper";
export const ROLES: readonly Role[] = ["guide", "seer", "medium", "keeper"]; // also the Role_View order
export type Phase = "lobby" | "playing" | "won" | "lost";
export type SeatMode = "share" | "fill";
export type Seat = { id: PlayerId; slot: number };
export type Holders = Readonly<Record<Role, PlayerId | null>>; // null: unheld
export type GuideCount = 1 | 2 | 3; // the Guides_Setting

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
  tilt: readonly [number, number]; // the Tilt_Average of the Counted_Guides, or [0, 0]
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
  guides: readonly PlayerId[]; // Guide_Holders in deal order; guides[0] is holders.guide
  unlinked: readonly PlayerId[]; // Guides listed but not connected (subset of guides)
  tilts: Readonly<Record<PlayerId, readonly [number, number]>>; // latest Tilt_Value per Guide
};

export type Report = {
  wrongLock: string | null; // the letter of a wrong Lock in this call
  offBeat: number; // Off_Beat_Taps judged in this call (0 or 1 for applyEvent; Extra_Taps not counted)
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
 * The Guide_Holders: `first` (the Player who holds the Guide Role in the Roles),
 * then the Human_Players in `order` until `want` are listed. No random draw.
 */
function guideList(first: PlayerId, order: readonly PlayerId[], want: number): PlayerId[] {
  const list: PlayerId[] = [first];
  for (const id of order) {
    if (list.length >= want) break;
    if (!list.includes(id)) list.push(id);
  }
  return list;
}

/**
 * Deal the 4 Roles and the Guide_Holders. Returns null when there are no humans or
 * when the number of Phantom ids is not `phantomsNeeded`.
 *
 * `guides` is the Guides_Setting. The Guide_Count is `Math.min(guides, humans)`.
 * Extra Guides go to the first Human_Players in the deal order that do not hold
 * the Guide Role yet. No random value is drawn for them, so a count of One draws
 * exactly as before. Phantoms are never listed.
 */
export function dealRoles(
  humans: readonly Seat[],
  phantoms: readonly PlayerId[],
  mode: SeatMode,
  rng: Rng,
  guides: GuideCount = 1,
): { holders: Holders; guides: PlayerId[]; rng: Rng } | null {
  const count = humans.length;
  if (count === 0) return null;
  if (phantoms.length !== phantomsNeeded(count, mode)) return null;

  const bySlot = humans.slice().sort((a, b) => a.slot - b.slot);
  const seated = bySlot.slice(0, 4).map((h) => h.id);

  if (count === 1) {
    const [human] = seated as [PlayerId];
    const [p0, p1] = phantoms as [PlayerId, PlayerId];
    return { holders: { guide: human, seer: human, medium: p0, keeper: p1 }, guides: [human], rng };
  }

  const order = shuffle(rng, seated);
  const ids = order.value as PlayerId[];
  const [h0, h1, h2, h3] = ids;
  let next = order.rng;
  const want = Math.min(guides, count);
  const done = (holders: Holders, after: Rng) => ({
    holders,
    guides: guideList(holders.guide as PlayerId, ids, want),
    rng: after,
  });

  if (count === 2) {
    if (mode === "share") {
      return done(
        { guide: h0 as PlayerId, seer: h0 as PlayerId, medium: h1 as PlayerId, keeper: h1 as PlayerId },
        next,
      );
    }
    const [p0, p1] = phantoms as [PlayerId, PlayerId];
    return done({ guide: h0 as PlayerId, seer: h1 as PlayerId, medium: p0, keeper: p1 }, next);
  }

  if (count === 3) {
    if (mode === "share") {
      // Medium and Keeper always stay together; no draw of a pair.
      return done(
        { medium: h0 as PlayerId, keeper: h0 as PlayerId, guide: h1 as PlayerId, seer: h2 as PlayerId },
        next,
      );
    }
    const pick = randomInt(next, 2);
    next = pick.rng;
    const [p0] = phantoms as [PlayerId];
    const holders: Holders =
      pick.value === 0
        ? { guide: h0 as PlayerId, seer: h1 as PlayerId, medium: h2 as PlayerId, keeper: p0 }
        : { guide: h0 as PlayerId, seer: h1 as PlayerId, keeper: h2 as PlayerId, medium: p0 };
    return done(holders, next);
  }

  // 4 to 8 humans: the 4 lowest Slots, one Role each in ROLES order.
  return done(
    { guide: h0 as PlayerId, seer: h1 as PlayerId, medium: h2 as PlayerId, keeper: h3 as PlayerId },
    next,
  );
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
  guides?: GuideCount; // the Guides_Setting; default One
}): { ok: true; state: RoundState } | { ok: false; why: "no-players" | "phantom-count" } {
  if (a.humans.length === 0) return { ok: false, why: "no-players" };
  const dealt = dealRoles(a.humans, a.phantoms, a.mode, seedRng(a.seed), a.guides ?? 1);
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
      guides: dealt.guides,
      unlinked: [],
      tilts: {},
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

/** The Tilt_Average of the Counted_Guides: componentwise mean, [0, 0] when there are none. */
export function averageTilt(counted: readonly (readonly [number, number])[]): [number, number] {
  if (counted.length === 0) return [0, 0];
  let x = 0;
  let y = 0;
  for (const [cx, cy] of counted) {
    x += cx;
    y += cy;
  }
  return [x / counted.length, y / counted.length];
}

/**
 * The Joint_Tilt of the Counted_Guides. [] gives [0, 0]; one tilt gives that
 * tilt. With two or more, any Guide at or inside the dead zone gives [0, 0].
 * Otherwise the direction is the Tilt_Average's and the size is
 * min(|average|, smallest |tilt|), so the weakest hand sets the speed and
 * opposite tilts cancel.
 */
export function jointTilt(counted: readonly (readonly [number, number])[]): [number, number] {
  if (counted.length === 0) return [0, 0];
  if (counted.length === 1) return [counted[0][0], counted[0][1]];
  const magnitude = (t: readonly [number, number]) => Math.hypot(t[0], t[1]);
  if (counted.some((t) => magnitude(t) <= TILT_DEAD_ZONE)) return [0, 0];
  const [ax, ay] = averageTilt(counted);
  const averageSize = Math.hypot(ax, ay);
  if (averageSize === 0) return [0, 0];
  const size = Math.min(averageSize, ...counted.map(magnitude));
  // "+ 0" turns a -0 into 0.
  return [(ax / averageSize) * size + 0, (ay / averageSize) * size + 0];
}

/** The latest tilt of each Counted_Guide (a Guide with no tilt yet counts as [0, 0]). */
function countedTilts(s: RoundState): (readonly [number, number])[] {
  const rest: readonly [number, number] = [0, 0];
  return s.guides
    .filter((id) => !s.unlinked.includes(id))
    .map((id) => s.tilts[id] ?? rest);
}

/** True when no Guide counts: every Guide in `guides` is unlinked, or there is none. */
export function guideAway(s: RoundState): boolean {
  return s.guides.every((id) => s.unlinked.includes(id));
}

/** The Joint_Tilt for the state `s`, or [0, 0] when `guideAway`. */
function tiltOf(s: RoundState): [number, number] {
  return guideAway(s) ? [0, 0] : jointTilt(countedTilts(s));
}

/**
 * Use a Tilt_Value from a Guide (a Player in `guides`). Anything else changes
 * nothing. The Guide's latest tilt is stored and `tilt` becomes the Joint_Tilt
 * of the Counted_Guides.
 */
export function applyTilt(s: RoundState, from: PlayerId, v: unknown): RoundState {
  if (s.phase !== "playing") return s;
  if (!s.guides.includes(from)) return s;
  if (!isTiltValue(v)) return s;
  const prev = s.tilts[from] ?? [0, 0];
  if (prev[0] === v[0] && prev[1] === v[1]) return s;
  const value: readonly [number, number] = [v[0], v[1]];
  const next = { ...s, tilts: { ...s.tilts, [from]: value } };
  return { ...next, tilt: tiltOf(next) };
}

/** Won before Lost: the Phase after a call that left the Round with this `spelled` and `candle`. */
function phaseAfter(s: RoundState, spelled: string, candle: Ms): RoundState["phase"] {
  return spelled === s.name ? "won" : candle <= 0 ? "lost" : "playing";
}

/**
 * One Round step: the step length, the Drift change, the move, the hold and
 * Lock, the burn, the Beats, the Shake_Window, the Fake_Clue and the end check.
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
  const x = clamp(s.pointer.x + (v.x + DRIFT_SPEED * Math.cos(drift.angle)) * dt, POINTER_RANGE.x0, POINTER_RANGE.x1);
  const y = clamp(s.pointer.y + (v.y + DRIFT_SPEED * Math.sin(drift.angle)) * dt, POINTER_RANGE.y0, POINTER_RANGE.y1);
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
  let candle = s.candle - cost - BURN_RATE * dt;

  // 6. Beats: one cue for the latest newly reached Beat, and every ended
  // Beat_Window judged (kept, or a Missed_Beat that costs MISS_COST_MS).
  const rel = now - s.startedAt;
  let beats = s.beats;
  let beat: number | null = null;
  let missed = 0;
  if (Number.isFinite(rel)) {
    const reached = Math.floor(rel / BEAT_INTERVAL_MS);
    const cued = reached >= 1 && reached > beats.cued ? reached : beats.cued;
    if (cued !== beats.cued) beat = cued;
    // The last Beat j with j * BEAT_INTERVAL_MS + BEAT_LATE_MS < rel.
    const lastEnded = Math.ceil((rel - BEAT_LATE_MS) / BEAT_INTERVAL_MS) - 1;
    let judged = beats.judged;
    let kept = beats.kept;
    if (lastEnded > judged) {
      const keptNow = kept.filter((j) => j <= lastEnded).length;
      missed = lastEnded - judged - keptNow;
      kept = kept.filter((j) => j > lastEnded);
      judged = lastEnded;
    }
    if (cued !== beats.cued || judged !== beats.judged) {
      beats = { ...beats, cued, judged, kept, missed: beats.missed + missed };
    }
  }
  candle -= MISS_COST_MS * missed;

  // 7. Shake_Window: close one that has passed its end (the end still belongs to
  // it), draw the next gap, and open a new one, with a Medium_Signal, when it is due.
  let shake = s.shake;
  let signal = false;
  if (shake.open !== null && now > shake.open.end) {
    const gap = randomRange(rng, SIGNAL_GAP_MS.min, SIGNAL_GAP_MS.max);
    rng = gap.rng;
    shake = { ...shake, open: null, nextAt: shake.open.end + gap.value };
  }
  if (shake.open === null && now >= shake.nextAt) {
    shake = { ...shake, open: { start: now, end: now + SHAKE_WINDOW_MS } };
    signal = true;
  }

  // 8. Fake_Clue: show the pending one once its time has come. It stays until the Clue_Set is replaced.
  if (clues.fake !== null && !clues.fakeShown && clues.fakeAt !== null && now >= clues.fakeAt) {
    clues = { ...clues, fakeShown: true };
    cluesChanged = true;
  }

  // 9. End: Won before Lost.
  const phase = phaseAfter(s, spelled, candle);

  if (
    rng === s.rng &&
    drift === s.drift &&
    pointer === s.pointer &&
    candle === s.candle &&
    phase === s.phase &&
    hold === s.hold &&
    beats === s.beats &&
    shake === s.shake &&
    nextBlocked === s.blocked &&
    spelled === s.spelled &&
    clues === s.clues
  ) {
    return { state: s, report: emptyReport() };
  }
  const report = emptyReport();
  report.wrongLock = wrongLock;
  report.cluesChanged = cluesChanged;
  report.beat = beat;
  report.missed = missed;
  report.signal = signal;
  if (phase !== "playing") report.ended = phase;
  return {
    state: { ...s, rng, drift, pointer, hold, blocked: nextBlocked, spelled, clues, candle, beats, shake, phase },
    report,
  };
}

/**
 * Use an input event from a Role_Holder, judged at the Screen time `now`. Only
 * a Tap_Event from the Keeper's holder and a Shake_Event from the Medium's
 * holder count here. Tap: On_Beat_Tap (the Beat is kept), Extra_Tap (a second
 * tap in a kept Beat_Window: nothing changes) or Off_Beat_Tap (outside every
 * Beat_Window: costs OFF_BEAT_COST_MS). Shake: inside the Shake_Window it lights
 * the Dark_Letters and closes the window; while lit with no window nothing
 * changes; otherwise it is an Off_Flash_Shake (costs OFF_FLASH_COST_MS).
 */
export function applyEvent(s: RoundState, from: PlayerId, ev: InputEvent, now: Ms): CallResult {
  const unchanged: CallResult = { state: s, report: emptyReport() };
  if (s.phase !== "playing") return unchanged;
  if (ev.k === "shake") return s.holders.medium === from ? applyShake(s, now) : unchanged;
  if (ev.k !== "tap" || s.holders.keeper !== from) return unchanged;

  // Beat k's window is [k * 1000 - 150, k * 1000 + 350] of the Round time. The
  // windows are 500 ms long every 1000 ms, so k is the only Beat that can hold `rel`.
  const rel = now - s.startedAt;
  const k = Math.floor((rel + BEAT_EARLY_MS) / BEAT_INTERVAL_MS);
  const inWindow =
    Number.isFinite(rel) && k >= 1 && rel <= k * BEAT_INTERVAL_MS + BEAT_LATE_MS && k > s.beats.judged;

  if (inWindow) {
    if (s.beats.kept.includes(k)) return unchanged; // Extra_Tap
    return {
      state: { ...s, beats: { ...s.beats, kept: [...s.beats.kept, k] } }, // On_Beat_Tap
      report: emptyReport(),
    };
  }

  // Off_Beat_Tap, then the end check (a cost can end the Round).
  const candle = s.candle - OFF_BEAT_COST_MS;
  const phase = phaseAfter(s, s.spelled, candle);
  const report = emptyReport();
  report.offBeat = 1;
  if (phase !== "playing") report.ended = phase;
  return {
    state: { ...s, candle, phase, beats: { ...s.beats, offBeat: s.beats.offBeat + 1 } },
    report,
  };
}

/** A Shake_Event from the Medium's holder, judged at the Screen time `now`. */
function applyShake(s: RoundState, now: Ms): CallResult {
  const open = s.shake.open;
  if (open !== null && now <= open.end) {
    const gap = randomRange(s.rng, SIGNAL_GAP_MS.min, SIGNAL_GAP_MS.max);
    return {
      state: {
        ...s,
        rng: gap.rng,
        litUntil: now + LIGHT_TIME_MS,
        shake: { ...s.shake, open: null, nextAt: now + gap.value },
      },
      report: emptyReport(),
    };
  }
  if (now < s.litUntil) return { state: s, report: emptyReport() };

  // Off_Flash_Shake, then the end check (a cost can end the Round).
  const candle = s.candle - OFF_FLASH_COST_MS;
  const phase = phaseAfter(s, s.spelled, candle);
  const report = emptyReport();
  report.offFlash = 1;
  if (phase !== "playing") report.ended = phase;
  return {
    state: { ...s, candle, phase, shake: { ...s.shake, offFlash: s.shake.offFlash + 1 } },
    report,
  };
}

/**
 * A Player list change while Playing. A Role whose holder is not in the list
 * becomes unheld (null) until the Round ends, except the Guide: when the Player
 * `holders.guide` points at leaves, the Guide moves to the first remaining entry
 * of `guides`, or becomes null when none is left. A Guide who leaves is removed
 * from `guides`, `unlinked` and `tilts`. A listed Guide who is not connected is
 * unlinked, and its Role stays. `tilt` is recomputed. A dropped holder keeps its Roles.
 */
export function playersChanged(s: RoundState, list: readonly { id: PlayerId; st: string }[]): RoundState {
  if (s.phase !== "playing") return s;
  const listed = new Map<PlayerId, string>();
  for (const p of list) listed.set(p.id, p.st);

  const guides = s.guides.filter((id) => listed.has(id));
  const unlinked = guides.filter((id) => listed.get(id) !== "connected");
  const tilts: Record<PlayerId, readonly [number, number]> = {};
  for (const id of guides) {
    const t = s.tilts[id];
    if (t !== undefined && !unlinked.includes(id)) tilts[id] = t; // an unlinked Guide's tilt is forgotten
  }

  let holders = s.holders;
  for (const role of ROLES) {
    const holder = holders[role];
    if (holder === null || listed.has(holder)) continue;
    holders = { ...holders, [role]: role === "guide" ? (guides[0] ?? null) : null };
  }

  const next: RoundState = { ...s, holders, guides, unlinked, tilts };
  const tilt = tiltOf(next);
  const tiltSame = tilt[0] === s.tilt[0] && tilt[1] === s.tilt[1];
  const tiltsChanged = Object.keys(tilts).length !== Object.keys(s.tilts).length;
  if (holders === s.holders && sameIds(guides, s.guides) && sameIds(unlinked, s.unlinked) && !tiltsChanged && tiltSame) {
    return s;
  }
  return { ...next, tilt: tiltSame ? s.tilt : tilt };
}

/** Two lists of Player_Ids with the same entries in the same order. */
function sameIds(a: readonly PlayerId[], b: readonly PlayerId[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** The Screen_Link lost its connection: no tilts are kept, and the Guide's tilt becomes [0, 0]. */
export function linkDown(s: RoundState): RoundState {
  if (s.phase !== "playing") return s;
  if (Object.keys(s.tilts).length === 0 && s.tilt[0] === 0 && s.tilt[1] === 0) return s;
  return { ...s, tilts: {}, tilt: [0, 0] };
}

/** The Roles a Player holds, in ROLES order. A Guide Role counts for every Guide in `guides`. */
export function rolesOf(s: RoundState, id: PlayerId): Role[] {
  return ROLES.filter((r) => (r === "guide" ? s.guides.includes(id) : s.holders[r] === id));
}

/** The current Clue_Set in order: the Real_Clue, with the Fake_Clue before or after it once shown. */
export function clueSet(s: RoundState): readonly ShownClue[] {
  const real: ShownClue = { text: s.clues.real.text, letters: s.clues.real.letters, fake: false };
  if (!s.clues.fakeShown || s.clues.fake === null) return [real];
  const fake: ShownClue = { text: s.clues.fake.text, letters: s.clues.fake.letters, fake: true };
  return s.clues.fakeFirst ? [fake, real] : [real, fake];
}

export type LetterNumber = { n: number; m: number };

/** The number of the letter being spelled (1-based) and the length of the Ghost_Name. */
export function letterNumber(s: RoundState): LetterNumber {
  return { n: s.spelled.length + 1, m: s.name.length };
}

/** The next letter to Lock, or null when the whole name is spelled. */
export function nextLetter(s: RoundState): string | null {
  return s.spelled.length < s.name.length ? s.name.charAt(s.spelled.length) : null;
}
