import { describe, expect, it } from "vitest";
import type { Json, PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../../kit/sync/screen-link.ts";
import { HOST_TICK_MS } from "./host-constants.ts";
import { createRoundHost } from "./round-host.ts";
import type { HostLink, PhantomSeat, RoundHost } from "./round-host.ts";
import { schedulePhantomJumps } from "./phantom-jumps.ts";

type Sent = { to: PlayerId; msg: Json };

type Harness = {
  host: RoundHost;
  sent: Sent[];
  clock: { t: number };
  tick(): void;
  phantomIds(): PlayerId[];
};

/**
 * Builds a Round_Host on an in-memory link. `humans` connected Phones take slots 1 to N and ids 1 to N.
 * `phantoms` is the Phantoms_Option. `onPrivate` runs for every private message, like a phone that listens.
 */
function harness(opts: {
  humans: number;
  phantoms?: number;
  onPrivate?: (to: PlayerId, msg: Json) => void;
}): Harness {
  const players: PlayerEntry[] = [];
  const sent: Sent[] = [];
  const clock = { t: 0 };
  const sched: { fn: (() => void) | null } = { fn: null };
  const seatIds: PlayerId[] = [];
  let nextId = 100;

  for (let i = 1; i <= opts.humans; i += 1) {
    players.push({ id: i, name: `P${String(i)}`, slot: i, st: "connected" });
  }

  const link: HostLink = {
    players,
    room: { code: "ROOM", base: null, lost: false },
    status: "ready",
    onInput: () => () => {},
    onPlayers: () => () => {},
    onStatus: () => () => {},
    sendPrivate(to, msg) {
      sent.push({ to, msg });
      opts.onPrivate?.(to, msg);
      return "sent";
    },
    broadcast: () => "sent",
    lock: () => "sent",
    unlock: () => "sent",
    kick: () => "sent",
  };

  const host = createRoundHost({
    link,
    now: () => clock.t,
    every: (_ms, fn) => {
      sched.fn = fn;
      return () => {
        sched.fn = null;
      };
    },
    random: () => 0.5,
    phantoms: opts.phantoms,
    // A perfect jump plan for all four ghost indices, so human ghosts earn Credits and get clean waves.
    phantomJumps: (course, _phantomGhosts, random) => schedulePhantomJumps(course, [0, 1, 2, 3], random),
    newPhantom: (): PhantomSeat => {
      // A Phantom joins the Room like a Phone: it gets an id and a connected entry at once.
      const seat = {
        id: null as PlayerId | null,
        join(): void {
          const id = nextId;
          nextId += 1;
          seat.id = id;
          seatIds.push(id);
          players.push({ id, name: "Phantom", slot: 50, st: "connected" });
        },
        close(): void {},
      };
      return seat;
    },
  });

  return {
    host,
    sent,
    clock,
    tick: () => {
      sched.fn?.();
    },
    phantomIds: () => [...seatIds],
  };
}

function kindOf(msg: Json): Json | undefined {
  if (typeof msg === "object" && msg !== null && !Array.isArray(msg)) return msg.k;
  return undefined;
}

function sentOfKind(sent: Sent[], kind: string): Sent[] {
  return sent.filter((s) => kindOf(s.msg) === kind);
}

/** Ticks the round until it ends. Fails if it does not end in time. */
function runToEnd(h: Harness, cap = 5000): void {
  for (let i = 0; i < cap && h.host.view.phase !== "ended"; i += 1) {
    h.clock.t += HOST_TICK_MS;
    h.tick();
  }
  expect(h.host.view.phase).toBe("ended");
}

describe("Round_Host clean waves (Requirement 3.6)", () => {
  it("sends one clean per clean ghost per wave, and no clean to a player who is not a ghost", () => {
    // Five human Phones: ids 1 to 4 are the ghosts, id 5 is a watcher.
    const h = harness({ humans: 5 });
    expect(h.host.start()).toBe("started");
    runToEnd(h);

    const state = h.host.view.state;
    expect(state).not.toBeNull();
    const resolved = state?.resolved ?? 0;
    const cleans = sentOfKind(h.sent, "clean");
    expect(cleans.length).toBeGreaterThan(0);

    for (let k = 0; k < 4; k += 1) {
      const id = k + 1;
      const cleanWaves = (state?.credits ?? []).slice(0, resolved).filter((row) => row[k] === true).length;
      const snagWaves = resolved - cleanWaves;
      const toThisGhost = cleans.filter((s) => s.to === id).length;
      const snagsToThisGhost = sentOfKind(h.sent, "snag").filter((s) => s.to === id).length;

      expect(toThisGhost).toBe(cleanWaves);
      expect(toThisGhost + snagsToThisGhost).toBe(resolved);
      expect(snagWaves).toBe(snagsToThisGhost);
    }

    expect(cleans.every((s) => s.to >= 1 && s.to <= 4)).toBe(true);
    expect(cleans.some((s) => s.to === 5)).toBe(false);
  });

  it("sends no clean to a Phantom ghost", () => {
    // One human Phone and three Phantoms. The Phantom ghosts are not in ghostIds.
    const h = harness({ humans: 1, phantoms: 3 });
    expect(h.host.start()).toBe("waiting");
    h.tick();
    expect(h.host.view.phase).toBe("playing");
    runToEnd(h);

    const phantomIds = h.phantomIds();
    expect(phantomIds).toHaveLength(3);
    const cleans = sentOfKind(h.sent, "clean");
    expect(cleans.length).toBeGreaterThan(0);
    expect(cleans.every((s) => s.to === 1)).toBe(true);
    expect(cleans.some((s) => phantomIds.includes(s.to))).toBe(false);
  });
});

describe("Round_Host clean waves do not change the round (Requirement 5.4)", () => {
  it("the round state after a clean wave is the same with and without a clean listener", () => {
    const heard: PlayerId[] = [];
    const withListener = harness({
      humans: 4,
      onPrivate: (to, msg) => {
        if (kindOf(msg) === "clean") heard.push(to);
      },
    });
    const withoutListener = harness({ humans: 4 });

    for (const h of [withListener, withoutListener]) {
      expect(h.host.start()).toBe("started");
      runToEnd(h);
    }

    expect(heard.length).toBeGreaterThan(0);
    expect(withListener.host.view.state).toEqual(withoutListener.host.view.state);
  });
});
