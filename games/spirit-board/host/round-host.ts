// The Round_Host (pure): connects the Rules to a Screen_Link. The link, the clock,
// the scheduler and the random source come in from the caller, so a test can run a
// whole Round in Node with a test clock. It holds no socket, timer or DOM code.
import { signalCommand } from "../../../kit/inputs/commands.ts";
import { parseEvent } from "../../../kit/inputs/events.ts";
import type { Phantom } from "../../../kit/phantoms/phantom.ts";
import type { Cancel, Json, Ms, PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenLink, ScreenStatus } from "../../../kit/sync/screen-link.ts";
import { CANDLE_START_MS, HOST_TICK_MS, MAX_STEP_MS, NOTICE_GAP_MS, PHANTOM_JOIN_LIMIT_MS } from "../constants.ts";
import { intensityOf, toTwentieths } from "../rules/intensity.ts";
import { createBotDriver } from "./phantom-bot.ts";
import { phantomNamer } from "./phantom-names.ts";
import {
  applyEvent,
  applyTilt,
  clueSet,
  letterNumber,
  linkDown,
  phantomsNeeded,
  playersChanged,
  rolesOf,
  startRound,
  step,
} from "../rules/rules.ts";
import type { GuideCount, Phase, Report, RoundState, Seat, SeatMode } from "../rules/rules.ts";
import type { PhantomView } from "./seat-rows.ts";
import { cluesMsg, intensityMsg, isStateRequest, rolesMsg, wrongMsg } from "../rules/wire.ts";
import type { HostMsg } from "../rules/wire.ts";

export type HostLink = Pick<
  ScreenLink,
  | "onInput"
  | "onEvent"
  | "onPlayers"
  | "onStatus"
  | "players"
  | "room"
  | "status"
  | "sendPrivate"
  | "broadcast"
  | "lock"
  | "unlock"
  | "kick"
>;

export type PhantomSeat = Pick<Phantom, "join" | "close" | "id" | "privates" | "shake" | "tap">;

export type RoundHostDeps = {
  link: HostLink;
  now: () => Ms;
  every: (ms: Ms, fn: () => void) => Cancel; // the kit Scheduler shape
  random: () => number; // [0, 1)
  newPhantom: () => PhantomSeat;
};

export type HostView = {
  phase: Phase;
  waiting: boolean; // Phantoms of a Start press are joining
  joinFailed: boolean; // the Phantom join failure message, until the next Start press
  state: RoundState | null; // null in Lobby
};

export type RoundHost = {
  start(mode: SeatMode, guides?: GuideCount): "started" | "waiting" | "ignored";
  playAgain(): void;
  humans(): readonly PlayerEntry[]; // connected Players that are not own Phantoms
  phantoms(): PhantomView; // live: own Phantoms that joined; gone: every id this page kicked
  readonly view: HostView;
  onReport(fn: (r: Report, at: Ms) => void): Cancel;
  dispose(): void;
};

/** The last Intensity_Notice sent (in twentieths) and when. */
export type NoticeState = { sent: number | null; at: Ms };

/** Send when the value differs from the last one sent and NOTICE_GAP_MS has passed since it. */
export function noticeStep(n: NoticeState, value: number, now: Ms): { n: NoticeState; send: number | null } {
  if (value !== n.sent && now - n.at >= NOTICE_GAP_MS) return { n: { sent: value, at: now }, send: value };
  return { n, send: null };
}

function intensityTwentieths(s: RoundState): number {
  return toTwentieths(
    intensityOf({
      phase: s.phase,
      spelled: s.spelled.length,
      nameLength: s.name.length,
      candle: s.candle,
      candleStart: CANDLE_START_MS,
    }),
  );
}

function blankReport(): Report {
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

/** Add the report of one sub-step to the merged report of the tick. */
function mergeInto(into: Report, r: Report): void {
  if (r.beat !== null) into.beat = r.beat;
  if (r.signal) into.signal = true;
  if (r.cluesChanged) into.cluesChanged = true;
  into.missed += r.missed;
  into.offBeat += r.offBeat;
  into.offFlash += r.offFlash;
  if (r.wrongLock !== null) into.wrongLock = r.wrongLock;
  if (r.ended !== null) into.ended = r.ended;
}

function isEmptyReport(r: Report): boolean {
  return (
    r.wrongLock === null &&
    r.offBeat === 0 &&
    r.missed === 0 &&
    r.offFlash === 0 &&
    r.beat === null &&
    !r.signal &&
    !r.cluesChanged &&
    r.ended === null
  );
}

export function createRoundHost(deps: RoundHostDeps): RoundHost {
  const { link } = deps;
  const reportListeners = new Set<(r: Report, at: Ms) => void>();
  let state: RoundState | null = null; // null: the Phase is Lobby
  let lastStep: Ms = 0;
  let disposed = false;
  let notice: NoticeState = { sent: null, at: 0 };
  let joinFailed = false;
  // Player_Ids of every Phantom this page created. Ids are never reused, so this tells
  // own Phantoms from humans for the life of the page.
  const ownIds = new Set<PlayerId>();
  // Every Player_Id this page kicked. Ids are never reused, so it only grows.
  const goneIds = new Set<PlayerId>();
  // The Phantoms of a Start press that are still joining (Waiting), or null.
  let waiting: { pressedAt: Ms; mode: SeatMode; guides: GuideCount; snapshot: Seat[]; seats: PhantomSeat[] } | null = null;
  // The Phantoms of the current Round and their bot drivers.
  let roundSeats: PhantomSeat[] = [];
  let drivers: { poll(now: Ms): void }[] = [];

  /** The Seer's part of a roles message: the Clue_Set and the Letter_Number of the same Round_State. */
  function seerPart(s: RoundState): { clues: ReturnType<typeof clueSet>; ln: ReturnType<typeof letterNumber> } {
    return { clues: clueSet(s), ln: letterNumber(s) };
  }

  /** Remember the ids of the Phantoms that have joined so far. */
  function noteOwnIds(): void {
    for (const seat of [...(waiting?.seats ?? []), ...roundSeats]) {
      if (seat.id !== null) ownIds.add(seat.id);
    }
  }

  /** Connected Players that are not own Phantoms. */
  function humans(): readonly PlayerEntry[] {
    noteOwnIds();
    return link.players.filter((p) => p.st === "connected" && !ownIds.has(p.id));
  }

  /** Kick the Phantoms that have an id (connected or dropped), then close all of them. */
  function releasePhantoms(seats: readonly PhantomSeat[]): void {
    noteOwnIds();
    for (const seat of seats) {
      if (seat.id !== null) {
        link.kick(seat.id);
        goneIds.add(seat.id);
      }
    }
    for (const seat of seats) seat.close();
  }

  // Results of the send calls are ignored on purpose: a "not sent" is never retried.
  function sendTo(to: PlayerId | null, msg: HostMsg | Json): void {
    if (to === null) return;
    link.sendPrivate(to, msg as Json);
  }

  /** Deal for the humans of a Start press and the Phantoms (if any) that joined for it. */
  function deal(
    mode: SeatMode,
    guides: GuideCount,
    snapshot: readonly Seat[],
    phantoms: readonly PhantomSeat[],
  ): "started" | "ignored" {
    noteOwnIds();
    const phantomIds: PlayerId[] = [];
    for (const ph of phantoms) {
      if (ph.id !== null) phantomIds.push(ph.id);
    }

    const now = deps.now();
    const seed = Math.floor(deps.random() * 2 ** 32);
    const started = startRound({ humans: snapshot, phantoms: phantomIds, mode, seed, now, guides });
    if (!started.ok) return "ignored";

    link.lock();
    let s = started.state;
    state = s;
    lastStep = now;

    // One message per Role_Holder or Guide (ROLES order of first appearance, then the
    // extra Guides in deal order), then one per Watcher. Every Guide gets the Intensity_Notice.
    const holders: PlayerId[] = [];
    for (const id of [s.holders.guide, s.holders.seer, s.holders.medium, s.holders.keeper, ...s.guides]) {
      if (id !== null && !holders.includes(id)) holders.push(id);
    }
    for (const id of holders) {
      sendTo(id, rolesMsg(rolesOf(s, id), s.holders.seer === id ? seerPart(s) : undefined));
      if (s.guides.includes(id)) {
        const sent = intensityTwentieths(s);
        sendTo(id, intensityMsg(sent));
        notice = { sent, at: now };
      }
    }
    for (const p of link.players) {
      if (p.st === "connected" && !holders.includes(p.id)) sendTo(p.id, { k: "watch" });
    }

    // One bot driver per own Phantom of this Round.
    roundSeats = [...phantoms];
    drivers = phantoms.map((ph) => createBotDriver(ph, deps.random));

    // A snapshot human may have left since the press.
    s = playersChanged(s, link.players);
    state = s;
    return "started";
  }

  /** The Phantoms did not all join in time: back to Lobby with a message. */
  function failJoin(w: NonNullable<typeof waiting>): void {
    releasePhantoms(w.seats);
    waiting = null;
    joinFailed = true;
  }

  function phantomConnected(seat: PhantomSeat): boolean {
    const id = seat.id;
    return id !== null && link.players.some((p) => p.id === id && p.st === "connected");
  }

  /** While Waiting: deal once every Phantom is connected, or give up after the join limit. */
  function tickWaiting(w: NonNullable<typeof waiting>): void {
    noteOwnIds();
    if (w.seats.every(phantomConnected)) {
      waiting = null;
      if (deal(w.mode, w.guides, w.snapshot, w.seats) === "ignored") failJoin(w);
      return;
    }
    const at = deps.now();
    if (Number.isFinite(at) && at - w.pressedAt >= PHANTOM_JOIN_LIMIT_MS) failJoin(w);
  }

  /** Send what a merged report asks for. An ended report sends only the end broadcast. */
  function route(r: Report, s: RoundState): void {
    if (r.ended !== null) {
      link.broadcast({ k: "phase", ph: r.ended, name: s.name });
      return;
    }
    if (r.wrongLock !== null) link.broadcast(wrongMsg());
    if (r.beat !== null) sendTo(s.holders.keeper, { k: "beat" });
    if (r.signal) sendTo(s.holders.medium, signalCommand());
    if (r.cluesChanged) sendTo(s.holders.seer, cluesMsg(clueSet(s), letterNumber(s)));
  }

  function tick(): void {
    if (disposed) return;
    if (waiting !== null) {
      tickWaiting(waiting);
      return;
    }
    if (state === null || state.phase !== "playing") return;
    const at = deps.now();
    if (!Number.isFinite(at)) return;

    // Run the Rules from lastStep up to `at` in sub-steps of at most MAX_STEP_MS.
    let s = state;
    const merged = blankReport();
    let t = lastStep;
    while (t < at && s.phase === "playing") {
      const next = at - t <= MAX_STEP_MS ? at : t + MAX_STEP_MS;
      const result = step(s, next, next - t);
      s = result.state;
      mergeInto(merged, result.report);
      t = next;
    }
    state = s;
    lastStep = at;
    emit(merged, s, at);
    if (s.phase === "playing") {
      const r = noticeStep(notice, intensityTwentieths(s), at);
      notice = r.n;
      if (r.send !== null) for (const id of s.guides) sendTo(id, intensityMsg(r.send));
    }
    for (const d of drivers) d.poll(at);
  }

  /** Act on a report and pass a non-empty one to the listeners. */
  function emit(r: Report, s: RoundState, at: Ms): void {
    route(r, s);
    if (!isEmptyReport(r)) {
      for (const fn of [...reportListeners]) fn(r, at);
    }
  }

  /** The one private reply to a State_Request, by Phase and by what the Player holds. */
  function replyState(to: PlayerId): void {
    if (state === null) {
      sendTo(to, { k: "phase", ph: "lobby" });
    } else if (state.phase === "playing") {
      const roles = rolesOf(state, to);
      if (roles.length === 0) sendTo(to, { k: "watch" });
      else {
        const i = state.guides.includes(to) ? intensityTwentieths(state) : undefined;
        sendTo(to, rolesMsg(roles, state.holders.seer === to ? seerPart(state) : undefined, i));
      }
    } else {
      sendTo(to, { k: "phase", ph: state.phase, name: state.name });
    }
  }

  function onInput(from: PlayerId, v: readonly number[]): void {
    if (disposed || state === null || state.phase !== "playing") return;
    state = applyTilt(state, from, v);
  }

  function onEvent(from: PlayerId, p: Json): void {
    if (disposed) return;
    if (isStateRequest(p)) {
      replyState(from);
      return;
    }
    if (state === null || state.phase !== "playing") return;
    const ev = parseEvent(p);
    if (!ev.ok) return;
    const at = deps.now();
    if (!Number.isFinite(at)) return;
    const result = applyEvent(state, from, ev.value, at);
    state = result.state;
    emit(result.report, result.state, at);
  }

  function onPlayers(list: readonly PlayerEntry[]): void {
    if (disposed || state === null || state.phase !== "playing") return;
    state = playersChanged(state, list);
  }

  function onStatus(status: ScreenStatus): void {
    if (disposed) return;
    if (state === null) {
      if (status === "ready") {
        link.unlock();
        link.broadcast({ k: "phase", ph: "lobby" });
      }
    } else if (state.phase === "playing" && status !== "ready") {
      state = linkDown(state); // the tick keeps stepping: the Candle keeps burning
    }
  }

  const cancels: Cancel[] = [
    link.onInput(onInput),
    link.onEvent(onEvent),
    link.onPlayers(onPlayers),
    link.onStatus(onStatus),
  ];
  const cancelTick = deps.every(HOST_TICK_MS, tick);

  // The link emits its status only on changes. A host created after the link became
  // "ready" would never see it, so treat a "ready" link as a status event now.
  if (link.status === "ready") onStatus("ready");

  return {
    start(mode, guides = 1) {
      if (disposed || state !== null || waiting !== null) return "ignored";
      if (link.status !== "ready" || link.room === null) return "ignored";
      const snapshot: Seat[] = humans().map((p) => ({ id: p.id, slot: p.slot }));
      if (snapshot.length === 0) return "ignored";
      // Guide_Count: the Guides_Setting, capped at the Human_Players in this snapshot.
      const guideCount = Math.min(guides, snapshot.length) as GuideCount;
      const need = phantomsNeeded(snapshot.length, mode);
      if (need === 0) {
        joinFailed = false;
        return deal(mode, guideCount, snapshot, []);
      }
      joinFailed = false;
      const seats: PhantomSeat[] = [];
      const names = phantomNamer(
        link.players,
        need,
        Array.from({ length: need }, () => deps.random()),
      );
      for (const name of names) {
        const seat = deps.newPhantom();
        seats.push(seat);
        try {
          seat.join(link.room.code, name);
        } catch {
          // A join that fails counts as not joined; the wait still runs the full limit.
        }
      }
      waiting = { pressedAt: deps.now(), mode, guides: guideCount, snapshot, seats };
      return "waiting";
    },
    playAgain() {
      if (disposed || state === null || state.phase === "playing") return;
      releasePhantoms(roundSeats);
      roundSeats = [];
      drivers = [];
      state = null;
      link.unlock();
      link.broadcast({ k: "phase", ph: "lobby" });
    },
    humans,
    phantoms() {
      const live = new Set<PlayerId>();
      for (const seat of [...(waiting?.seats ?? []), ...roundSeats]) {
        if (seat.id !== null && !goneIds.has(seat.id)) live.add(seat.id);
      }
      return { live, gone: new Set(goneIds) };
    },
    get view(): HostView {
      return { phase: state === null ? "lobby" : state.phase, waiting: waiting !== null, joinFailed, state };
    },
    onReport(fn) {
      reportListeners.add(fn);
      return () => {
        reportListeners.delete(fn);
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelTick();
      for (const seat of [...(waiting?.seats ?? []), ...roundSeats]) seat.close();
      waiting = null;
      roundSeats = [];
      drivers = [];
      for (const cancel of cancels) cancel();
      reportListeners.clear();
    },
  };
}
