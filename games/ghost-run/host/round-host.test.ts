import { describe, expect, it } from "vitest";
import type { Json, PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenStatus } from "../../../kit/sync/screen-link.ts";
import { buildCourse } from "../rules/course.ts";
import { DT_S, HOST_TICK_MS, PHANTOM_JOIN_LIMIT_MS, SEATS } from "./host-constants.ts";
import { createRoundHost, phantomName } from "./round-host.ts";
import type { HostLink, PhantomSeat, RoundHost } from "./round-host.ts";

type FakeSeat = PhantomSeat & { joinedAs: string | null; closed: boolean };

type MutableSeat = {
  id: PlayerId | null;
  joinedAs: string | null;
  closed: boolean;
  join(room: string, name: string): void;
  close(): void;
};

/** A Phantom seat: join gives it an id from the issuer. */
function fakeSeat(issue: () => PlayerId): FakeSeat {
  const seat: MutableSeat = {
    id: null,
    joinedAs: null,
    closed: false,
    join(_room: string, name: string): void {
      seat.joinedAs = name;
      seat.id = issue();
    },
    close(): void {
      seat.closed = true;
    },
  };
  return seat;
}

type FakeLink = HostLink & {
  status: ScreenStatus;
  privateResult: "sent" | "not sent";
  privates: { to: PlayerId; msg: Json }[];
  broadcasts: Json[];
  kicks: PlayerId[];
  locks: number;
  unlocks: number;
  setPlayer(id: PlayerId, slot: number, st: PlayerEntry["st"]): void;
  emitInput(from: PlayerId, v: number[]): void;
  emitStatus(s: ScreenStatus): void;
};

/** A link in memory. The test drives the players and the inputs by hand. */
function fakeLink(): FakeLink {
  const players: PlayerEntry[] = [];
  const inputListeners = new Set<(from: PlayerId, v: readonly number[], t: number) => void>();
  const playerListeners = new Set<(list: readonly PlayerEntry[]) => void>();
  const statusListeners = new Set<(s: ScreenStatus) => void>();
  const notifyPlayers = (): void => {
    for (const fn of [...playerListeners]) fn(players);
  };
  const link: FakeLink = {
    players,
    room: { code: "ROOM", base: null, lost: false },
    status: "ready",
    privateResult: "sent",
    privates: [],
    broadcasts: [],
    kicks: [],
    locks: 0,
    unlocks: 0,
    onInput(fn) {
      inputListeners.add(fn);
      return () => {
        inputListeners.delete(fn);
      };
    },
    onPlayers(fn) {
      playerListeners.add(fn);
      return () => {
        playerListeners.delete(fn);
      };
    },
    onStatus(fn) {
      statusListeners.add(fn);
      return () => {
        statusListeners.delete(fn);
      };
    },
    sendPrivate(to, msg) {
      link.privates.push({ to, msg });
      return link.privateResult;
    },
    broadcast(msg) {
      link.broadcasts.push(msg);
      return "sent";
    },
    lock() {
      link.locks += 1;
      return "sent";
    },
    unlock() {
      link.unlocks += 1;
      return "sent";
    },
    kick(id) {
      link.kicks.push(id);
      const i = players.findIndex((p) => p.id === id);
      if (i >= 0) players.splice(i, 1);
      notifyPlayers();
      return "sent";
    },
    setPlayer(id, slot, st) {
      const entry: PlayerEntry = { id, name: `P${String(id)}`, slot, st };
      const i = players.findIndex((p) => p.id === id);
      if (i >= 0) players[i] = entry;
      else players.push(entry);
      notifyPlayers();
    },
    emitInput(from, v) {
      for (const fn of [...inputListeners]) fn(from, v, 0);
    },
    emitStatus(s) {
      for (const fn of [...statusListeners]) fn(s);
    },
  };
  return link;
}

type Env = {
  link: FakeLink;
  host: RoundHost;
  seats: FakeSeat[];
  clock: { t: number };
  tick(): void;
  scheduledMs(): number | null;
};

/** Build a host with a fake clock, a scheduler the test calls by hand, and a fake factory. The option is passed as phantoms. */
function makeEnv(random: () => number = () => 0.5, phantoms?: number): Env {
  const link = fakeLink();
  const sched: { fn: (() => void) | null; ms: number | null } = { fn: null, ms: null };
  const clock = { t: 0 };
  const seats: FakeSeat[] = [];
  let nextId = 100;
  const host = createRoundHost({
    link,
    now: () => clock.t,
    every: (ms, fn) => {
      sched.ms = ms;
      sched.fn = fn;
      return () => {
        sched.fn = null;
      };
    },
    random,
    phantoms,
    newPhantom: () => {
      const seat = fakeSeat(() => {
        const id = nextId;
        nextId += 1;
        return id;
      });
      seats.push(seat);
      return seat;
    },
  });
  return {
    link,
    host,
    seats,
    clock,
    tick: () => {
      sched.fn?.();
    },
    scheduledMs: () => sched.ms,
  };
}

/** Connect every Phantom that has an id and has not been closed. */
function connectPhantoms(env: Env): void {
  for (const seat of env.seats) {
    if (seat.id !== null && !seat.closed) env.link.setPlayer(seat.id, 50, "connected");
  }
}

function addHumans(link: FakeLink, slots: number[]): PlayerId[] {
  return slots.map((slot, i) => {
    const id = i + 1;
    link.setPlayer(id, slot, "connected");
    return id;
  });
}

function kindOf(msg: Json): Json | undefined {
  if (typeof msg === "object" && msg !== null && !Array.isArray(msg)) return msg.k;
  return undefined;
}

function privatesOfKind(link: FakeLink, kind: string): { to: PlayerId; msg: Json }[] {
  return link.privates.filter((p) => kindOf(p.msg) === kind);
}

/** Start with one human in slot 1, connect the three Phantoms, and let the first Tick deal. */
function startOneHumanRound(env: Env): void {
  addHumans(env.link, [1]);
  env.host.start();
  connectPhantoms(env);
  env.tick();
}

/** Run Ticks until the round is ended. Fails after `cap` Ticks. */
function runUntilEnded(env: Env, cap = 5000): void {
  for (let i = 0; i < cap && env.host.view.phase !== "ended"; i += 1) {
    env.clock.t += HOST_TICK_MS;
    env.tick();
  }
  expect(env.host.view.phase).toBe("ended");
}

describe("Round_Host: Start and the Phantom seats", () => {
  it("one human and a Start press gives three Phantom seats and waiting; the round starts once every seat connects", () => {
    const env = makeEnv(undefined, 3);
    addHumans(env.link, [1]);

    expect(env.host.start()).toBe("waiting");
    expect(env.seats).toHaveLength(3);
    expect(env.host.view.waiting).toBe(true);
    expect(env.link.locks).toBe(0);

    env.tick();
    expect(env.host.view.phase).toBe("lobby");

    connectPhantoms(env);
    env.tick();
    expect(env.host.view.waiting).toBe(false);
    expect(env.host.view.phase).toBe("playing");
    expect(env.link.locks).toBe(1);
    expect(privatesOfKind(env.link, "ghost-index")).toEqual([
      { to: 1, msg: { k: "ghost-index", ghost: 0, seats: SEATS } },
    ]);
  });

  it("Start with no human sends nothing and creates no seat", () => {
    const env = makeEnv();

    expect(env.host.start()).toBe("ignored");
    expect(env.seats).toHaveLength(0);
    expect(env.link.privates).toHaveLength(0);
    expect(env.link.broadcasts).toEqual([{ k: "phase", ph: "lobby" }]);
    expect(env.host.view.phase).toBe("lobby");
  });

  it("Start while the link is not ready sends nothing and creates no seat", () => {
    const env = makeEnv();
    addHumans(env.link, [1]);
    env.link.status = "reconnecting";

    expect(env.host.start()).toBe("ignored");
    expect(env.seats).toHaveLength(0);
    expect(env.link.privates).toHaveLength(0);
    expect(env.link.broadcasts).toEqual([{ k: "phase", ph: "lobby" }]);
  });

  it("with human Phones in slots 5 and 2, the slot 2 Phone is ghost 0 and the slot 5 Phone is ghost 1", () => {
    const env = makeEnv(undefined, 2);
    addHumans(env.link, [5, 2]); // id 1 is in slot 5, id 2 is in slot 2
    env.host.start();
    connectPhantoms(env);
    env.tick();

    expect(privatesOfKind(env.link, "ghost-index")).toEqual([
      { to: 2, msg: { k: "ghost-index", ghost: 0, seats: SEATS } },
      { to: 1, msg: { k: "ghost-index", ghost: 1, seats: SEATS } },
    ]);
  });

  it("Phantom names come from phantomName(k) for each missing ghost index", () => {
    const env = makeEnv(undefined, 3);
    addHumans(env.link, [1]);
    env.host.start();

    expect(env.seats.map((s) => s.joinedAs)).toEqual([phantomName(1), phantomName(2), phantomName(3)]);
    expect(new Set(env.seats.map((s) => s.joinedAs)).size).toBe(3);
  });

  it("with the clock past the join limit and a Phantom not connected, the seats are kicked and closed, the phase stays lobby, and joinFailed is true until the next Start", () => {
    const env = makeEnv(undefined, 3);
    addHumans(env.link, [1]);
    env.host.start();
    const ids = env.seats.map((s) => s.id);

    env.clock.t = PHANTOM_JOIN_LIMIT_MS;
    env.tick();

    expect(env.seats.every((s) => s.closed)).toBe(true);
    expect(env.link.kicks).toEqual(ids);
    expect(env.host.view.phase).toBe("lobby");
    expect(env.host.view.waiting).toBe(false);
    expect(env.host.view.joinFailed).toBe(true);

    expect(env.host.start()).toBe("waiting");
    expect(env.host.view.joinFailed).toBe(false);
  });

  it("with 5 human Phones, one of the extra Phones gets watch", () => {
    const env = makeEnv();
    addHumans(env.link, [1, 2, 3, 4, 5]);

    expect(env.host.start()).toBe("started");
    expect(env.seats).toHaveLength(0);
    const watches = privatesOfKind(env.link, "watch");
    expect(watches).toEqual([{ to: 5, msg: { k: "watch" } }]);
  });

  it("a second Start while waiting is ignored", () => {
    const env = makeEnv(undefined, 3);
    addHumans(env.link, [1]);

    expect(env.host.start()).toBe("waiting");
    expect(env.host.start()).toBe("ignored");
    expect(env.seats).toHaveLength(3);
  });
});

describe("Round_Host: round clock, seed and ends", () => {
  it("the first random draw of the round is the seed, and the round has 4 ghosts", () => {
    let calls = 0;
    const env = makeEnv(() => {
      calls += 1;
      return calls === 1 ? 0.25 : 0.75;
    }, 3);
    startOneHumanRound(env);

    const state = env.host.view.state;
    expect(state).not.toBeNull();
    expect(state?.course).toEqual(buildCourse(2 ** 30));
    expect(state?.ghostCount).toBe(4);
    expect(state?.credits[0]).toHaveLength(4);
  });

  it("with the clock jumping 500 ms between two Ticks, the second Tick advances the Round_Clock by DT_S once", () => {
    const env = makeEnv();
    addHumans(env.link, [1, 2, 3, 4]);
    env.host.start();
    expect(env.scheduledMs()).toBe(HOST_TICK_MS);

    env.clock.t = 0;
    env.tick();
    const before = env.host.view.state?.time ?? Number.NaN;
    expect(before).toBeCloseTo(DT_S, 9);

    env.clock.t = 500;
    env.tick();
    const after = env.host.view.state?.time ?? Number.NaN;
    expect(after - before).toBeCloseTo(DT_S, 9);
  });

  it("a Human_Ghost's snag goes only to that Phone, and a Phantom ghost gets none", () => {
    const env = makeEnv(undefined, 3);
    startOneHumanRound(env);
    const phantomIds = env.seats.map((s) => s.id);

    for (let i = 0; i < 500 && (env.host.view.state?.resolved ?? 0) < 1; i += 1) {
      env.clock.t += HOST_TICK_MS;
      env.tick();
    }

    const snags = privatesOfKind(env.link, "snag");
    expect(snags.length).toBeGreaterThan(0);
    expect(snags.every((p) => p.to === 1)).toBe(true);
    expect(snags.some((p) => phantomIds.includes(p.to))).toBe(false);
  });

  it("round-end is broadcast once with the four Round_Result fields", () => {
    const env = makeEnv(undefined, 3);
    startOneHumanRound(env);
    runUntilEnded(env);

    const result = env.host.view.state?.result;
    expect(result).not.toBeNull();
    const ends = env.link.broadcasts.filter((m) => kindOf(m) === "round-end");
    expect(ends).toEqual([
      {
        k: "round-end",
        outcome: result?.outcome,
        distance: result?.distance,
        cleanWaves: result?.cleanWaves,
        snags: result?.snags,
      },
    ]);

    for (let i = 0; i < 5; i += 1) {
      env.clock.t += HOST_TICK_MS;
      env.tick();
    }
    expect(env.link.broadcasts.filter((m) => kindOf(m) === "round-end")).toHaveLength(1);
  });

  it("a Phantom's input does not change the round", () => {
    const run = (phantomInputs: boolean): unknown => {
      const env = makeEnv(() => 0.5, 3);
      startOneHumanRound(env);
      const ids = env.seats.map((s) => s.id);
      for (let i = 0; i < 400; i += 1) {
        if (phantomInputs) {
          for (const id of ids) if (id !== null) env.link.emitInput(id, [i + 1, 0]);
        }
        env.clock.t += HOST_TICK_MS;
        env.tick();
      }
      return env.host.view.state;
    };

    expect(run(true)).toEqual(run(false));
  });

  it("playAgain unlocks, broadcasts the lobby phase, and removes the round's Phantoms", () => {
    const env = makeEnv(undefined, 3);
    startOneHumanRound(env);
    const phantomIds = env.seats.map((s) => s.id);
    runUntilEnded(env);
    const unlocksBefore = env.link.unlocks; // the host unlocks once when it is made

    env.host.playAgain();

    expect(env.link.unlocks).toBe(unlocksBefore + 1);
    expect(env.link.broadcasts.at(-1)).toEqual({ k: "phase", ph: "lobby" });
    expect(env.link.kicks).toEqual(expect.arrayContaining(phantomIds));
    expect(env.seats.every((s) => s.closed)).toBe(true);
    expect(env.host.view.phase).toBe("lobby");
  });

  it("a send that returns not sent is not repeated, and the Round_State matches a run where it succeeds", () => {
    const run = (privateResult: "sent" | "not sent") => {
      const env = makeEnv(() => 0.5, 3);
      env.link.privateResult = privateResult;
      startOneHumanRound(env);
      for (let i = 0; i < 300; i += 1) {
        env.clock.t += HOST_TICK_MS;
        env.tick();
      }
      return { env, state: env.host.view.state };
    };

    const failing = run("not sent");
    const succeeding = run("sent");

    expect(privatesOfKind(failing.env.link, "ghost-index")).toHaveLength(1);
    const resolved = failing.state?.resolved ?? 0;
    expect(resolved).toBeGreaterThan(0);
    expect(privatesOfKind(failing.env.link, "snag")).toHaveLength(resolved);
    expect(failing.state).toEqual(succeeding.state);
  });

  it("a counted Jump of ghost 2 with no Credit sets lastJump[2] and leaves the round result unchanged", () => {
    // Four human Phones, so ghost 2 is the Phone in slot 3 (id 3) and no Phantom joins.
    // The Jump comes 0.2 s into the round, before any obstacle opening for ghost 2 begins, so it earns no Credit.
    const run = (jump: boolean) => {
      const env = makeEnv(() => 0.5);
      addHumans(env.link, [1, 2, 3, 4]);
      expect(env.host.start()).toBe("started");
      for (let i = 0; i < 4; i += 1) {
        env.clock.t += HOST_TICK_MS;
        env.tick();
      }
      const jumpTime = env.host.view.state?.time ?? Number.NaN;
      if (jump) env.link.emitInput(3, [1, 0]);
      runUntilEnded(env);
      return { env, jumpTime };
    };

    const jumped = run(true);
    const control = run(false);

    expect(jumped.env.host.view.lastJump).toEqual([null, null, jumped.jumpTime, null]);
    expect(control.env.host.view.lastJump).toEqual([null, null, null, null]);

    const a = jumped.env.host.view.state;
    const b = control.env.host.view.state;
    expect(a?.credits.every((row) => row[2] === false)).toBe(true);
    expect(a?.credits).toEqual(b?.credits);
    expect(a?.snags).toBe(b?.snags);
    expect(a?.distance).toBe(b?.distance);
    expect(a?.result).toEqual(b?.result);
    const roundEnds = (env: Env) => env.link.broadcasts.filter((m) => kindOf(m) === "round-end");
    expect(roundEnds(jumped.env)).toEqual(roundEnds(control.env));
  });
});

describe("Round_Host: Phantoms option, ghost count, names and unlock", () => {
  it("Requirements 1.1 and 1.2: with no option and one human, the round has one ghost and ghost-index says seats 1", () => {
    const env = makeEnv();
    addHumans(env.link, [1]);

    expect(env.host.start()).toBe("started");
    expect(env.host.view.state?.ghostCount).toBe(1);
    expect(privatesOfKind(env.link, "ghost-index")).toEqual([
      { to: 1, msg: { k: "ghost-index", ghost: 0, seats: 1 } },
    ]);
  });

  it("Requirement 1.3: with no option, no Phantom seat is created in a round", () => {
    const env = makeEnv();
    addHumans(env.link, [1]);

    expect(env.host.start()).toBe("started");
    expect(env.seats).toHaveLength(0);
    expect(env.host.view.phantoms).toBe(0);
  });

  it("Requirements 3.3 and 3.4: option 3 with four humans starts at once with no Phantom seat", () => {
    const env = makeEnv(undefined, 3);
    addHumans(env.link, [1, 2, 3, 4]);

    expect(env.host.start()).toBe("started");
    expect(env.seats).toHaveLength(0);
    expect(env.host.view.state?.ghostCount).toBe(4);
  });

  it("Requirements 3.3 and 3.4: option 2 with two humans creates two Phantom seats, and ghost-index says seats 4", () => {
    const env = makeEnv(undefined, 2);
    addHumans(env.link, [1, 2]);

    expect(env.host.start()).toBe("waiting");
    expect(env.seats).toHaveLength(2);
    connectPhantoms(env);
    env.tick();

    expect(env.host.view.phase).toBe("playing");
    expect(privatesOfKind(env.link, "ghost-index")).toEqual([
      { to: 1, msg: { k: "ghost-index", ghost: 0, seats: 4 } },
      { to: 2, msg: { k: "ghost-index", ghost: 1, seats: 4 } },
    ]);
  });

  it("Requirements 3.5 and 3.6: option 3 with no human returns waiting, then the round starts with 3 ghosts once the seats connect", () => {
    const env = makeEnv(undefined, 3);

    expect(env.host.start()).toBe("waiting");
    expect(env.seats).toHaveLength(3);
    connectPhantoms(env);
    env.tick();

    expect(env.host.view.phase).toBe("playing");
    expect(env.host.view.state?.ghostCount).toBe(3);
    // No human Phone is in the round, so no ghost-index is sent.
    expect(privatesOfKind(env.link, "ghost-index")).toEqual([]);
  });

  it("Requirement 1.7: names lists the human names in slot order, adds Phantom for each Phantom seat, and never lists own Phantoms", () => {
    const env = makeEnv(undefined, 3);
    addHumans(env.link, [5, 2]); // id 1 is in slot 5 (P1), id 2 is in slot 2 (P2)

    expect(env.host.view.names).toEqual(["P2", "P1"]);
    expect(env.host.start()).toBe("waiting");
    connectPhantoms(env);
    expect(env.host.view.names).toEqual(["P2", "P1"]);

    env.tick();
    expect(env.host.view.names).toEqual(["P2", "P1", "Phantom", "Phantom"]);
  });

  it("Requirement 5.1: a ready link unlocks the room once when the host is made, and does not lock it", () => {
    const env = makeEnv();

    expect(env.host.view.phase).toBe("lobby");
    expect(env.link.unlocks).toBe(1);
    expect(env.link.locks).toBe(0);
  });

  it("Requirement 5.6: a Reused_Room is unlocked when the lobby starts, before any Start press", () => {
    const env = makeEnv(undefined, 3);

    expect(env.host.view.phase).toBe("lobby");
    expect(env.link.unlocks).toBe(1);
    expect(env.link.locks).toBe(0);
  });

  it("Requirement 3.1: the first ready broadcasts the lobby phase once, and later ready reports do not", () => {
    const link = fakeLink();
    link.status = "connecting";
    const host = createRoundHost({
      link,
      now: () => 0,
      every: () => () => {},
      random: () => 0.5,
      newPhantom: () => {
        throw new Error("no Phantom is expected in this test");
      },
    });

    expect(link.broadcasts).toHaveLength(0);
    link.status = "ready";
    link.emitStatus("ready");
    link.emitStatus("ready");
    expect(link.broadcasts).toEqual([{ k: "phase", ph: "lobby" }]);
    host.dispose();
  });

  it("Requirement 5.2: a link that is not ready yet is unlocked only when onStatus reports ready", () => {
    const link = fakeLink();
    link.status = "connecting";
    const host = createRoundHost({
      link,
      now: () => 0,
      every: () => () => {},
      random: () => 0.5,
      newPhantom: () => {
        throw new Error("no Phantom is expected in this test");
      },
    });

    expect(link.unlocks).toBe(0);
    link.status = "ready";
    link.emitStatus("ready");
    expect(link.unlocks).toBe(1);
    host.dispose();
  });
});
