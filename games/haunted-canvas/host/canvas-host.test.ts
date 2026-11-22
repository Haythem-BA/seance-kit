import { describe, expect, it } from "vitest";
import type { Json, Ms, PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../../kit/sync/screen-link.ts";
import { HOST_TICK_MS, VOTE_MS } from "../constants.ts";
import { PICTURES } from "../rules/pictures.ts";
import { createCanvasHost } from "./canvas-host.ts";
import type { HostLink } from "./canvas-host.ts";

const NAMES = PICTURES.map((p) => p.name);

function pl(id: PlayerId, slot: number, st: PlayerEntry["st"] = "connected"): PlayerEntry {
  return { id, name: `P${String(id)}`, slot, st };
}

type Sent = { to: PlayerId | null; p: Json }; // to null = broadcast

function kindOf(p: Json): unknown {
  return typeof p === "object" && p !== null && !Array.isArray(p) ? p["k"] : undefined;
}

function makeHost(opts: { roster: PlayerEntry[]; random?: number }) {
  let t = 0;
  const roster = [...opts.roster];
  const sent: Sent[] = [];
  const eventFns: ((from: PlayerId, p: Json, seq: number) => void)[] = [];
  const playersFns: ((list: readonly PlayerEntry[]) => void)[] = [];
  let tickFn: (() => void) | null = null;
  const scheduled: Ms[] = [];

  const link: HostLink = {
    get players() {
      return roster;
    },
    onInput: () => () => {},
    onEvent(fn) {
      eventFns.push(fn);
      return () => {};
    },
    onPlayers(fn) {
      playersFns.push(fn);
      return () => {};
    },
    sendPrivate(to, p) {
      sent.push({ to, p });
      return "sent";
    },
    broadcast(p) {
      sent.push({ to: null, p });
      return "sent";
    },
  };

  const host = createCanvasHost({
    link,
    now: () => t,
    every: (ms, fn) => {
      scheduled.push(ms);
      tickFn = fn;
      return () => {};
    },
    random: () => opts.random ?? 0,
  });

  return {
    host,
    scheduled,
    sent,
    setRoster(list: PlayerEntry[]) {
      roster.splice(0, roster.length, ...list);
      for (const fn of playersFns) fn(roster);
    },
    vote(from: PlayerId, id: number, c: number) {
      for (const fn of eventFns) fn(from, { k: "vote", id, c }, 0);
    },
    emit(from: PlayerId, p: Json) {
      for (const fn of eventFns) fn(from, p, 0);
    },
    advance(ms: number) {
      for (let i = 0; i < ms / HOST_TICK_MS; i += 1) {
        t += HOST_TICK_MS;
        tickFn?.();
      }
    },
    broadcasts(): Json[] {
      return sent.filter((s) => s.to === null).map((s) => s.p);
    },
    privateTo(id: PlayerId): Json[] {
      return sent.filter((s) => s.to === id).map((s) => s.p);
    },
    kinds(): unknown[] {
      return this.broadcasts().map(kindOf);
    },
  };
}

describe("createCanvasHost: start", () => {
  it("broadcasts vote-open with id 1 and the 7 Picture names", () => {
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    expect(h.broadcasts()).toEqual([{ k: "vote-open", id: 1, ch: NAMES }]);
    expect(NAMES).toHaveLength(7);
    expect(h.host.view.phase).toBe("vote");
    expect(h.host.view.voteId).toBe(1);
    expect(h.scheduled).toEqual([HOST_TICK_MS]);
  });
});

describe("createCanvasHost: votes", () => {
  it("a second vote of the same player replaces the first", () => {
    // Random 0 would pick the first leader, so the final pick shows which votes counted.
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    h.vote(1, 1, 2);
    h.vote(1, 1, 4);
    expect(h.host.view.players.find((p) => p.id === 1)?.vote).toBe(4);
    expect(h.host.view.phase).toBe("vote");
    h.vote(2, 1, 4);
    expect(h.host.view.phase).toBe("paint");
    expect(h.host.view.pic).toBe(4);
  });

  it("ignores a wrong id, a c of 7, a vote from an unknown player, and a non-vote event", () => {
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    h.vote(1, 99, 0);
    h.vote(1, 1, 7);
    h.vote(9, 1, 0);
    h.emit(1, { k: "tap" });
    expect(h.host.view.players.every((p) => p.vote === null)).toBe(true);
    expect(h.host.view.secondsLeft).toBeNull();
    expect(h.host.view.phase).toBe("vote");
    expect(h.kinds()).toEqual(["vote-open"]);
  });
});

describe("createCanvasHost: timer", () => {
  it("sends no left before the first vote, then one left per whole second", () => {
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    h.advance(5000);
    expect(h.kinds()).toEqual(["vote-open"]);

    h.vote(1, 1, 0);
    h.advance(VOTE_MS);
    const lefts = h.broadcasts().filter((p) => kindOf(p) === "left") as { s: number }[];
    expect(lefts.map((l) => l.s)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("ends the vote at 0 s with vote-close, then paint with the picked index", () => {
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    h.vote(1, 1, 3);
    h.advance(VOTE_MS);
    const b = h.broadcasts();
    expect(b.slice(-2)).toEqual([
      { k: "vote-close", id: 1 },
      { k: "paint", pic: 3 },
    ]);
    expect(h.host.view.phase).toBe("paint");
    expect(h.host.view.pic).toBe(3);
  });

  it("ends the vote at once when every connected player has voted", () => {
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    h.vote(1, 1, 5);
    h.vote(2, 1, 5);
    expect(h.kinds()).toEqual(["vote-open", "vote-close", "paint"]);
    expect(h.host.view.pic).toBe(5);
  });
});

describe("createCanvasHost: tie", () => {
  it("picks among the leaders with the random source", () => {
    const low = makeHost({ roster: [pl(1, 1), pl(2, 2)], random: 0 });
    low.vote(1, 1, 2);
    low.vote(2, 1, 5);
    expect(low.host.view.pic).toBe(2);

    const high = makeHost({ roster: [pl(1, 1), pl(2, 2)], random: 0.99 });
    high.vote(1, 1, 2);
    high.vote(2, 1, 5);
    expect(high.host.view.pic).toBe(5);
  });
});

describe("createCanvasHost: players", () => {
  it("sends vote-open privately to a new player during the vote", () => {
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    h.vote(1, 1, 0);
    h.setRoster([pl(1, 1), pl(2, 2), pl(3, 3)]);
    expect(h.privateTo(3)).toEqual([
      { k: "vote-open", id: 1, ch: NAMES },
      { k: "left", s: 10 },
    ]);
    expect(h.privateTo(1)).toEqual([]);
    expect(h.kinds()).toEqual(["vote-open"]);
  });

  it("sends vote-open privately again to a player who comes back from dropped", () => {
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2)] });
    h.setRoster([pl(1, 1), pl(2, 2, "dropped")]);
    h.setRoster([pl(1, 1), pl(2, 2)]);
    expect(h.privateTo(2)).toEqual([{ k: "vote-open", id: 1, ch: NAMES }]);
  });

  it("a gone player's vote no longer counts", () => {
    // Random 0 would pick the first leader. If the gone player's vote (0) still counted, the tie
    // of 0 and 1 would pick 0.
    const h = makeHost({ roster: [pl(1, 1), pl(2, 2), pl(3, 3)] });
    h.vote(1, 1, 0);
    h.setRoster([pl(2, 2), pl(3, 3)]);
    expect(h.host.view.players.map((p) => p.id)).toEqual([2, 3]);
    h.vote(2, 1, 1);
    h.advance(VOTE_MS);
    expect(h.host.view.pic).toBe(1);
  });
});
