// The Canvas_Host (screen side) for Haunted Canvas. It opens the Picture_Vote, counts the votes,
// runs the timer and switches to the paint phase. The link, clock, scheduler and random source
// come in through deps, so a test can run a vote in Node. It holds no socket, timer or page code.

import { voteCloseCommand, voteOpenCommand } from "../../../kit/inputs/commands.ts";
import { parseEvent } from "../../../kit/inputs/events.ts";
import type { Cancel, Ms, PlayerId } from "../../../kit/sync/messages.ts";
import type { ScreenLink } from "../../../kit/sync/screen-link.ts";
import { HOST_TICK_MS, VOTE_MS } from "../constants.ts";
import { parseBrushInput } from "../rules/brush.ts";
import type { Brush } from "../rules/brush.ts";
import { leftMessage, paintMessage } from "../rules/messages.ts";
import { PICTURES } from "../rules/pictures.ts";
import { allVoted, pickPicture, secondsLeft } from "../rules/vote.ts";

export type HostLink = Pick<
  ScreenLink,
  "onInput" | "onEvent" | "onPlayers" | "players" | "sendPrivate" | "broadcast"
>;

export type CanvasHostDeps = {
  link: HostLink;
  now: () => Ms;
  every: (ms: Ms, fn: () => void) => Cancel; // the kit Scheduler shape, called with HOST_TICK_MS
  random: () => number; // [0, 1)
};

export type HostPlayer = {
  id: PlayerId;
  name: string;
  slot: number;
  brush: Brush | null;
  vote: number | null;
};

export type CanvasView = {
  phase: "vote" | "paint";
  voteId: number;
  secondsLeft: number | null; // null until the first counted vote
  pic: number | null; // the Picture index, set in "paint"
  players: readonly HostPlayer[]; // connected only, slot order
  clears: number; // goes up on each Clear all and each New picture
};

export type CanvasHost = {
  readonly view: CanvasView;
  onChange(fn: () => void): Cancel; // phase, vote, timer, player list, down/colour/size changes
  brush(id: PlayerId): Brush | null; // latest Brush; read by the screen each frame
  newPicture(): void;
  clearAll(): void;
  dispose(): void;
};

export function createCanvasHost(deps: CanvasHostDeps): CanvasHost {
  const { link } = deps;
  const names = PICTURES.map((p) => p.name);
  const changeListeners = new Set<() => void>();
  let phase: "vote" | "paint" = "vote";
  let voteId = 1;
  let votes = new Map<PlayerId, number>(); // one counted vote per player; a later vote replaces it
  let endsAt: Ms | null = null; // set by the first counted vote
  let lastLeft: number | null = null; // the last `left` value broadcast
  let pic: number | null = null;
  let brushes = new Map<PlayerId, Brush>(); // latest Brush per connected player
  let clears = 0;
  let disposed = false;

  function notify(): void {
    for (const fn of [...changeListeners]) fn();
  }

  function isConnected(id: PlayerId): boolean {
    return link.players.some((p) => p.id === id && p.st === "connected");
  }

  function connectedIds(): PlayerId[] {
    return link.players.filter((p) => p.st === "connected").map((p) => p.id);
  }

  /** The state a new or returning player needs to join the current phase (Requirement 7.3). */
  function sendState(id: PlayerId): void {
    if (phase === "vote") {
      link.sendPrivate(id, voteOpenCommand(voteId, names));
      if (endsAt !== null) link.sendPrivate(id, leftMessage(secondsLeft(endsAt, deps.now())));
    } else if (pic !== null) {
      link.sendPrivate(id, paintMessage(pic));
    }
  }

  function endVote(): void {
    const picked = pickPicture([...votes.values()], deps.random);
    link.broadcast(voteCloseCommand(voteId));
    phase = "paint";
    pic = picked;
    endsAt = null;
    lastLeft = null;
    link.broadcast(paintMessage(picked));
    notify();
  }

  function tick(): void {
    if (disposed || phase !== "vote" || endsAt === null) return;
    const s = secondsLeft(endsAt, deps.now());
    if (s !== lastLeft) {
      lastLeft = s;
      link.broadcast(leftMessage(s));
      notify();
    }
    if (s === 0) endVote();
  }

  // Announce the first Picture_Vote to everyone in the room.
  link.broadcast(voteOpenCommand(voteId, names));

  const cancelTick = deps.every(HOST_TICK_MS, tick);

  let known = new Set<PlayerId>(connectedIds());
  const cancels: Cancel[] = [
    link.onEvent((from, p) => {
      if (disposed || phase !== "vote") return;
      const r = parseEvent(p);
      if (!r.ok) return;
      const ev = r.value;
      if (ev.k !== "vote") return;
      if (ev.id !== voteId || ev.c >= PICTURES.length) return; // a wrong id or Choice is ignored
      if (!isConnected(from)) return;
      votes.set(from, ev.c);
      if (endsAt === null) endsAt = deps.now() + VOTE_MS;
      notify();
      if (allVoted(connectedIds(), new Set(votes.keys()))) endVote();
    }),
    link.onInput((from, v) => {
      if (disposed) return;
      const next = parseBrushInput(v);
      if (next === null) return; // a bad Brush_Input keeps the last Brush
      if (!isConnected(from)) return;
      const prev = brushes.get(from);
      brushes.set(from, next);
      // x and y change 30 times a second per phone, so only down, colour and size notify.
      const changed =
        prev === undefined ||
        prev.down !== next.down ||
        prev.colour !== next.colour ||
        prev.size !== next.size;
      if (changed) notify();
    }),
    link.onPlayers(() => {
      if (disposed) return;
      const now = new Set(connectedIds());
      for (const id of [...votes.keys()]) {
        if (!now.has(id)) votes.delete(id); // a gone or dropped player's vote no longer counts
      }
      for (const id of [...brushes.keys()]) {
        if (!now.has(id)) brushes.delete(id); // a gone or dropped player's Brush is removed
      }
      for (const id of now) {
        if (!known.has(id)) sendState(id);
      }
      known = now;
      if (phase === "vote" && allVoted([...now], new Set(votes.keys()))) endVote();
      notify();
    }),
  ];

  return {
    get view(): CanvasView {
      const secondsNow = phase === "vote" && endsAt !== null ? secondsLeft(endsAt, deps.now()) : null;
      const players = link.players
        .filter((p) => p.st === "connected")
        .sort((a, b) => a.slot - b.slot)
        .map((p) => ({
          id: p.id,
          name: p.name,
          slot: p.slot,
          brush: brushes.get(p.id) ?? null,
          vote: votes.get(p.id) ?? null,
        }));
      return { phase, voteId, secondsLeft: secondsNow, pic, players, clears };
    },

    onChange(fn) {
      changeListeners.add(fn);
      return () => {
        changeListeners.delete(fn);
      };
    },

    brush(id) {
      return brushes.get(id) ?? null;
    },

    // A new Picture_Vote. Brushes stay, so the players keep their Brush colour and size.
    newPicture() {
      if (disposed) return;
      voteId += 1;
      votes = new Map();
      endsAt = null;
      lastLeft = null;
      pic = null;
      phase = "vote";
      clears += 1;
      link.broadcast(voteOpenCommand(voteId, names));
      notify();
    },

    // Clears the paint. Nothing is sent; the screen clears its layer when `clears` changes.
    clearAll() {
      if (disposed) return;
      clears += 1;
      notify();
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      cancelTick();
      for (const cancel of cancels) cancel();
      changeListeners.clear();
    },
  };
}
