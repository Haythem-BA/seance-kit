import { describe, expect, it } from "vitest";
import type { Json, Ms, PlayerId } from "../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenStatus, SendResult } from "../../kit/sync/screen-link.ts";
import { CANDLE_START_MS, HOST_TICK_MS, MAX_STEP_MS, MISS_COST_MS } from "./constants.ts";
import { createRoundHost } from "./round-host.ts";
import type { HostLink, RoundHost } from "./round-host.ts";
import { ROLES, clueSet, rolesOf, startRound, step } from "./rules.ts";
import type { Report, RoundState } from "./rules.ts";
import { cluesMsg, parseHostMsg } from "./wire.ts";

type Call =
  | { op: "lock"; at: Ms }
  | { op: "unlock"; at: Ms }
  | { op: "private"; at: Ms; to: PlayerId; p: Json }
  | { op: "broadcast"; at: Ms; p: Json };

type FakeLink = { -readonly [K in keyof HostLink]: HostLink[K] };

function player(id: number, st: PlayerEntry["st"] = "connected", slot: number = id): PlayerEntry {
  return { id, name: `P${id}`, slot, st };
}

const FOUR = (): PlayerEntry[] => [1, 2, 3, 4].map((id) => player(id));

/** A fake HostLink, a manual scheduler and a manual clock. */
function makeEnv(o: { players?: PlayerEntry[]; random?: () => number; t0?: Ms } = {}) {
  const calls: Call[] = [];
  const clock = { t: o.t0 ?? 1000 };
  const ticks: { ms: Ms; fn: () => void; cancelled: boolean }[] = [];
  const env = { sendResult: "sent" as SendResult };
  const link: FakeLink = {
    status: "ready" as ScreenStatus,
    room: { code: "ABCD", base: null, lost: false },
    players: o.players ?? FOUR(),
    onInput: () => () => {},
    onEvent: () => () => {},
    onPlayers: () => () => {},
    onStatus: () => () => {},
    sendPrivate: (to, p) => {
      calls.push({ op: "private", at: clock.t, to, p });
      return env.sendResult;
    },
    broadcast: (p) => {
      calls.push({ op: "broadcast", at: clock.t, p });
      return env.sendResult;
    },
    lock: () => {
      calls.push({ op: "lock", at: clock.t });
      return env.sendResult;
    },
    unlock: () => {
      calls.push({ op: "unlock", at: clock.t });
      return env.sendResult;
    },
    kick: () => env.sendResult,
  };
  const host: RoundHost = createRoundHost({
    link,
    now: () => clock.t,
    every: (ms, fn) => {
      const entry = { ms, fn, cancelled: false };
      ticks.push(entry);
      return () => {
        entry.cancelled = true;
      };
    },
    random: o.random ?? (() => 0),
  });
  const fire = () => {
    for (const t of ticks) if (!t.cancelled) t.fn();
  };
  return {
    host,
    link,
    calls,
    clock,
    ticks,
    env,
    fire,
    /** Advance the clock in 20 ms ticks. */
    run(ms: Ms) {
      for (let done = 0; done < ms; done += HOST_TICK_MS) {
        clock.t += HOST_TICK_MS;
        fire();
      }
    },
    /** One tick after a long gap (a throttled tab). */
    jump(ms: Ms) {
      clock.t += ms;
      fire();
    },
    privates: (to?: PlayerId) =>
      calls.filter((c): c is Extract<Call, { op: "private" }> => c.op === "private" && (to === undefined || c.to === to)),
    broadcasts: () => calls.filter((c): c is Extract<Call, { op: "broadcast" }> => c.op === "broadcast"),
    count: (op: Call["op"]) => calls.filter((c) => c.op === op).length,
    state(): RoundState {
      const s = host.view.state;
      if (s === null) throw new Error("no Round");
      return s;
    },
  };
}

/** A `random()` value that the Round_Host turns into exactly this whole seed. */
const randomFor = (seed: number) => () => seed / 2 ** 32;

const kinds = (calls: readonly { p: Json }[]) => calls.map((c) => (c.p as { k: string }).k);

describe("Round_Host core", () => {
  it("runs a 20 ms tick from creation until dispose()", () => {
    const e = makeEnv();
    expect(e.ticks).toHaveLength(1);
    expect(e.ticks[0]?.ms).toBe(HOST_TICK_MS);
    expect(MAX_STEP_MS).toBe(100);
    e.host.dispose();
    expect(e.ticks[0]?.cancelled).toBe(true);
    expect(e.host.start("share")).toBe("ignored");
    expect(e.count("lock")).toBe(0);
  });

  it("2.2: humans() counts only connected Players, and Start needs one", () => {
    const e = makeEnv({
      players: [player(1), player(2, "dropped"), player(3, "unknown"), player(4)],
    });
    expect(e.host.humans().map((p) => p.id)).toEqual([1, 4]);

    const none = makeEnv({ players: [player(1, "dropped"), player(2, "unknown")] });
    expect(none.host.humans()).toEqual([]);
    expect(none.host.start("share")).toBe("ignored");
    expect(none.count("lock")).toBe(0);
    expect(none.host.view.phase).toBe("lobby");
  });

  it("2.5: sends exactly one lock and starts the Round clock at the deal time", () => {
    const e = makeEnv({ t0: 5000 });
    expect(e.host.view).toEqual({ phase: "lobby", waiting: false, joinFailed: false, state: null });
    expect(e.host.start("share")).toBe("started");
    expect(e.count("lock")).toBe(1);
    expect(e.host.view.phase).toBe("playing");
    expect(e.state().startedAt).toBe(5000);
    e.run(2000);
    expect(e.count("lock")).toBe(1);
  });

  it("ignores Start when the link is not ready, has no room, or Phantom seats are needed", () => {
    const notReady = makeEnv();
    notReady.link.status = "reconnecting";
    expect(notReady.host.start("share")).toBe("ignored");

    const noRoom = makeEnv();
    noRoom.link.room = null;
    expect(noRoom.host.start("share")).toBe("ignored");

    const solo = makeEnv({ players: [player(1)] });
    expect(solo.host.start("share")).toBe("ignored");
    const twoFill = makeEnv({ players: [player(1), player(2)] });
    expect(twoFill.host.start("fill")).toBe("ignored");
    for (const e of [notReady, noRoom, solo, twoFill]) {
      expect(e.calls).toEqual([]);
      expect(e.host.view.phase).toBe("lobby");
    }
    // 2 humans sharing roles need no Phantom.
    const twoShare = makeEnv({ players: [player(1), player(2)] });
    expect(twoShare.host.start("share")).toBe("started");
  });

  it("2.8: a second Start while Playing is ignored", () => {
    const e = makeEnv();
    expect(e.host.start("share")).toBe("started");
    const before = e.calls.length;
    expect(e.host.start("share")).toBe("ignored");
    expect(e.calls).toHaveLength(before);
    expect(e.count("lock")).toBe(1);
  });

  it("3.7: sends the roles messages first, one per holder and Watcher, with no foreign ids", () => {
    const e = makeEnv({ players: [1, 2, 3, 4, 5, 6].map((id) => player(id)) });
    e.host.start("share");
    e.run(3000);
    const s = e.state();
    expect(e.calls[0]?.op).toBe("lock");
    const first = e.privates().slice(0, 6);
    expect(first.map((c) => c.to).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (const c of first) {
      const holds = rolesOf(s, c.to);
      if (holds.length > 0) {
        expect(c.p).toEqual(expect.objectContaining({ k: "roles", r: holds }));
        expect(Object.keys(c.p as object).sort()).toEqual(c.to === s.holders.seer ? ["c", "k", "r"] : ["k", "r"]);
      } else {
        expect(c.p).toEqual({ k: "watch" });
      }
      expect(parseHostMsg(c.p)).not.toBeNull();
    }
    // The four lowest Slots hold the 4 Roles, one each; Players 5 and 6 watch.
    expect(ROLES.map((r) => s.holders[r]).sort()).toEqual([1, 2, 3, 4]);
    // Every later message to a Player comes after that Player's first message.
    for (const id of [1, 2, 3, 4, 5, 6]) {
      const mine = e.privates(id);
      expect(e.calls.indexOf(mine[0] as Call)).toBeLessThan(7);
    }
  });

  it("3.7: a holder of 2 Roles gets one message listing both", () => {
    const e = makeEnv({ players: [player(1), player(2)] });
    e.host.start("share");
    const s = e.state();
    const msgs = e.privates().slice(0, 2);
    expect(msgs).toHaveLength(2);
    for (const m of msgs) {
      expect((m.p as { r: string[] }).r).toEqual(rolesOf(s, m.to));
      expect((m.p as { r: string[] }).r).toHaveLength(2);
    }
  });

  it("3.12: deals only from the Players connected at the press; a late joiner gets nothing", () => {
    const e = makeEnv({ players: [...FOUR(), player(9, "dropped")] });
    e.host.start("share");
    const s = e.state();
    expect(ROLES.map((r) => s.holders[r]).sort()).toEqual([1, 2, 3, 4]);
    e.link.players = [...e.link.players, player(7)];
    e.run(25_000);
    expect(e.privates(7)).toEqual([]);
    expect(e.privates(9)).toEqual([]);
    expect(ROLES.every((r) => s.holders[r] !== 7 && s.holders[r] !== 9)).toBe(true);
  });

  it("3.10, 6.10, 7.8: every broadcast is a phase message; no Clue text or Role goes out by broadcast", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    e.run(20_000);
    expect(e.broadcasts()).toEqual([]);
    e.run(200_000);
    const b = e.broadcasts();
    expect(b).toHaveLength(1);
    expect(parseHostMsg(b[0]?.p)).toEqual({ k: "phase", ph: "lost", name: e.state().name });
    const text = JSON.stringify(b.map((c) => c.p));
    for (const word of ["roles", "clues", "beat", "signal", "watch", "guide", "seer", "medium", "keeper"]) {
      expect(text).not.toContain(word);
    }
    // Clue text goes only to the Seer.
    const seer = e.state().holders.seer;
    for (const m of e.privates()) {
      if (m.to !== seer) expect(Object.keys(m.p as object)).not.toContain("c");
    }
  });

  it("6.3, 7.1, 8.9: Beat_Cue, Medium_Signal and Clue_Set go to the right holder only", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const start = e.clock.t;
    e.run(20_000);
    const s = e.state();
    const { guide, seer, medium, keeper } = s.holders;

    const beats = e.privates().filter((c) => kinds([c])[0] === "beat");
    expect(beats).toHaveLength(20);
    expect(beats.every((c) => c.to === keeper)).toBe(true);

    const signals = e.privates().filter((c) => kinds([c])[0] === "signal");
    expect(signals.length).toBeGreaterThanOrEqual(1);
    expect(signals.every((c) => c.to === medium && JSON.stringify(c.p) === '{"k":"signal"}')).toBe(true);
    expect((signals[0]?.at ?? 0) - start).toBeGreaterThanOrEqual(6000);

    const clues = e.privates().filter((c) => kinds([c])[0] === "clues");
    expect(clues.length).toBeGreaterThanOrEqual(1);
    expect(clues.every((c) => c.to === seer)).toBe(true);
    expect(clues[clues.length - 1]?.p).toEqual(cluesMsg(clueSet(s)));

    // The Guide got only the roles message.
    expect(kinds(e.privates(guide as PlayerId))).toEqual(["roles"]);
  });

  it("8.9: one tick that passes several Beats sends one Beat_Cue and reports the merged misses", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const reports: { r: Report; at: Ms }[] = [];
    e.host.onReport((r, at) => reports.push({ r, at }));
    const keeper = e.state().holders.keeper as PlayerId;
    e.jump(5500);
    expect(e.privates(keeper).filter((c) => kinds([c])[0] === "beat")).toHaveLength(1);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.at).toBe(6500);
    expect(reports[0]?.r.beat).toBe(5);
    expect(reports[0]?.r.missed).toBe(5);
    expect(e.state().candle).toBe(CANDLE_START_MS - 5500 - 5 * MISS_COST_MS);
  });

  it("a tick with a gap of 0 or less runs no step", () => {
    const e = makeEnv();
    e.host.start("share");
    const s0 = e.state();
    e.jump(0);
    expect(e.state()).toBe(s0);
    e.clock.t -= 50;
    e.fire();
    expect(e.state()).toBe(s0);
  });

  it("9.6, 9.9: one end broadcast, then no Beat_Cue and no signal", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    e.run(200_000);
    expect(e.host.view.phase).toBe("lost");
    const endAt = e.calls.findIndex((c) => c.op === "broadcast");
    expect(endAt).toBeGreaterThan(0);
    const after = e.calls.slice(endAt + 1).length;
    e.run(5000);
    expect(e.calls.slice(endAt + 1)).toHaveLength(after);
    expect(e.broadcasts()).toHaveLength(1);
    expect(e.calls.slice(endAt + 1).filter((c) => c.op === "private")).toEqual([]);
  });

  it("9.9: a report with `ended` sends only the end broadcast, no beat, signal or clues message", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const reports: Report[] = [];
    e.host.onReport((r) => reports.push(r));
    const roles = e.privates().length;
    e.jump(200_000);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.ended).toBe("lost");
    expect(reports[0]?.beat).not.toBeNull(); // the merged report did reach Beats and open Shake_Windows
    expect(reports[0]?.signal).toBe(true);
    expect(e.privates()).toHaveLength(roles);
    expect(e.broadcasts().map((c) => c.p)).toEqual([{ k: "phase", ph: "lost", name: e.state().name }]);
  });

  it("5.1, 8.6: one 2200 ms gap does not lock a letter the Pointer did not hold", () => {
    const e = makeEnv({ random: randomFor(24) });
    e.host.start("share");
    const s0 = e.state();
    // A single step over the whole gap would judge the end position alone and Lock.
    const naive = step(s0, e.clock.t + 2200, 2200);
    expect(naive.state.spelled !== "" || naive.report.wrongLock !== null).toBe(true);

    const reports: Report[] = [];
    e.host.onReport((r) => reports.push(r));
    e.jump(2200);
    const s = e.state();
    expect(s.spelled).toBe("");
    expect(reports.every((r) => r.wrongLock === null)).toBe(true);
    expect(s.hold.ms).toBeLessThan(2000);
    // Burn and the 1 missed Beat (Beat 1) only: no Lock cost.
    expect(s.candle).toBe(CANDLE_START_MS - 2200 - MISS_COST_MS);
  });

  it("5.9: a different random() value gives a different name or different Dark_Letters", () => {
    const a = makeEnv({ random: randomFor(24) });
    const b = makeEnv({ random: randomFor(3) });
    a.host.start("share");
    b.host.start("share");
    expect(a.state().name !== b.state().name || a.state().dark.join("") !== b.state().dark.join("")).toBe(true);
  });

  it("5.9: the seed is Math.floor(random() * 2**32), always a whole number", () => {
    const value = 0.123456789;
    const e = makeEnv({ random: () => value });
    e.host.start("share");
    const seats = FOUR().map((p) => ({ id: p.id, slot: p.slot }));
    const expected = startRound({ humans: seats, phantoms: [], mode: "share", seed: Math.floor(value * 2 ** 32), now: 1000 });
    expect(expected.ok && e.state()).toEqual(expected.ok ? expected.state : null);
  });

  it("8.13, 11.6: a result of \"not sent\" is never retried", () => {
    const script = (result: SendResult) => {
      const e = makeEnv({ random: randomFor(0) });
      e.env.sendResult = result;
      e.host.start("share");
      e.run(20_000);
      e.run(200_000);
      return e.calls;
    };
    const sent = script("sent");
    const notSent = script("not sent");
    expect(notSent).toEqual(sent);
    expect(notSent.filter((c) => c.op === "lock")).toHaveLength(1);
    expect(notSent.filter((c) => c.op === "broadcast")).toHaveLength(1);
  });

  it("9.7: Play again returns to Lobby with unlock and a Lobby broadcast, in the same room", () => {
    const e = makeEnv({ random: randomFor(0) });
    const room = e.link.room;
    const players = e.link.players;

    e.host.playAgain(); // Lobby: nothing
    e.host.start("share");
    e.host.playAgain(); // Playing: nothing
    expect(e.count("unlock")).toBe(0);
    expect(e.host.view.phase).toBe("playing");

    e.jump(200_000);
    expect(e.host.view.phase).toBe("lost");
    e.host.playAgain();
    expect(e.host.view).toEqual({ phase: "lobby", waiting: false, joinFailed: false, state: null });
    expect(e.count("unlock")).toBe(1);
    expect(e.broadcasts().map((c) => c.p).pop()).toEqual({ k: "phase", ph: "lobby" });
    expect(e.link.room).toBe(room);
    expect(e.link.players).toBe(players);

    const before = e.calls.length;
    e.host.playAgain();
    e.run(1000);
    expect(e.calls).toHaveLength(before);

    // A new Round can start in the same room.
    expect(e.host.start("share")).toBe("started");
    expect(e.count("lock")).toBe(2);
    expect(e.state().startedAt).toBe(e.clock.t);
  });
});
