// The Round_Host (pure): connects the Rules to a Screen_Link. The link, the clock,
// the scheduler and the random source come in from the caller, so a test can run a
// whole Round in Node with a test clock. It holds no socket, timer or DOM code.
import { signalCommand } from "../../kit/inputs/commands.ts";
import { parseEvent } from "../../kit/inputs/events.ts";
import type { Cancel, Json, Ms, PlayerId } from "../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenLink, ScreenStatus } from "../../kit/sync/screen-link.ts";
import { HOST_TICK_MS, MAX_STEP_MS } from "./constants.ts";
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
} from "./rules.ts";
import type { Phase, Report, RoundState, Seat, SeatMode } from "./rules.ts";
import { cluesMsg, isStateRequest, rolesMsg } from "./wire.ts";
import type { HostMsg } from "./wire.ts";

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

export type RoundHostDeps = {
  link: HostLink;
  now: () => Ms;
  every: (ms: Ms, fn: () => void) => Cancel; // the kit Scheduler shape
  random: () => number; // [0, 1)
};

export type HostView = {
  phase: Phase;
  waiting: boolean; // Phantoms of a Start press are joining
  joinFailed: boolean; // the Phantom join failure message, until the next Start press
  state: RoundState | null; // null in Lobby
};

export type RoundHost = {
  start(mode: SeatMode): "started" | "waiting" | "ignored";
  playAgain(): void;
  humans(): readonly PlayerEntry[]; // connected Players that are not own Phantoms
  readonly view: HostView;
  onReport(fn: (r: Report, at: Ms) => void): Cancel;
  dispose(): void;
};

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

  /** The Seer's part of a roles message: the Clue_Set and the Letter_Number of the same Round_State. */
  function seerPart(s: RoundState): { clues: ReturnType<typeof clueSet>; ln: ReturnType<typeof letterNumber> } {
    return { clues: clueSet(s), ln: letterNumber(s) };
  }

  /** Connected Players (every Player is a human until Phantom seats exist). */
  function humans(): readonly PlayerEntry[] {
    return link.players.filter((p) => p.st === "connected");
  }

  // Results of the send calls are ignored on purpose: a "not sent" is never retried.
  function sendTo(to: PlayerId | null, msg: HostMsg | Json): void {
    if (to === null) return;
    link.sendPrivate(to, msg as Json);
  }

  function deal(mode: SeatMode): "started" | "ignored" {
    const seats: Seat[] = humans().map((p) => ({ id: p.id, slot: p.slot }));
    if (seats.length === 0) return "ignored";
    if (phantomsNeeded(seats.length, mode) > 0) return "ignored"; // Phantom seats come with a later task

    const now = deps.now();
    const seed = Math.floor(deps.random() * 2 ** 32);
    const started = startRound({ humans: seats, phantoms: [], mode, seed, now });
    if (!started.ok) return "ignored";

    link.lock();
    let s = started.state;
    state = s;
    lastStep = now;

    // One message per Role_Holder (in ROLES order of first appearance), then one per Watcher.
    const holders: PlayerId[] = [];
    for (const id of [s.holders.guide, s.holders.seer, s.holders.medium, s.holders.keeper]) {
      if (id !== null && !holders.includes(id)) holders.push(id);
    }
    for (const id of holders) {
      sendTo(id, rolesMsg(rolesOf(s, id), s.holders.seer === id ? seerPart(s) : undefined));
    }
    for (const p of link.players) {
      if (p.st === "connected" && !holders.includes(p.id)) sendTo(p.id, { k: "watch" });
    }

    // A snapshot human may have left since the press.
    s = playersChanged(s, link.players);
    state = s;
    return "started";
  }

  /** Send what a merged report asks for. An ended report sends only the end broadcast. */
  function route(r: Report, s: RoundState): void {
    if (r.ended !== null) {
      link.broadcast({ k: "phase", ph: r.ended, name: s.name });
      return;
    }
    if (r.beat !== null) sendTo(s.holders.keeper, { k: "beat" });
    if (r.signal) sendTo(s.holders.medium, signalCommand());
    if (r.cluesChanged) sendTo(s.holders.seer, cluesMsg(clueSet(s), letterNumber(s)));
  }

  function tick(): void {
    if (disposed || state === null || state.phase !== "playing") return;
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
      else sendTo(to, rolesMsg(roles, state.holders.seer === to ? seerPart(state) : undefined));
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
    start(mode) {
      if (disposed || state !== null) return "ignored";
      if (link.status !== "ready" || link.room === null) return "ignored";
      return deal(mode);
    },
    playAgain() {
      if (disposed || state === null || state.phase === "playing") return;
      state = null;
      link.unlock();
      link.broadcast({ k: "phase", ph: "lobby" });
    },
    humans,
    get view(): HostView {
      return { phase: state === null ? "lobby" : state.phase, waiting: false, joinFailed: false, state };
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
      for (const cancel of cancels) cancel();
      reportListeners.clear();
    },
  };
}
