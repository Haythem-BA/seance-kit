import { describe, expect, it } from "vitest";
import type { Json, Ms, PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenStatus, SendResult } from "../../../kit/sync/screen-link.ts";
import { FIELDS } from "../rules/board.ts";
import {
  CANDLE_START_MS,
  HOST_TICK_MS,
  MAX_STEP_MS,
  MISS_COST_MS,
  NOTICE_GAP_MS,
  PHANTOM_JOIN_LIMIT_MS,
} from "../constants.ts";
import { intensityOf, toTwentieths } from "../rules/intensity.ts";
import { createRoundHost, noticeStep } from "./round-host.ts";
import type { HostLink, PhantomSeat, RoundHost } from "./round-host.ts";
import { ROLES, clueSet, letterNumber, rolesOf, startRound, step } from "../rules/rules.ts";
import type { Report, RoundState } from "../rules/rules.ts";
import { cluesMsg, parseHostMsg, rolesMsg } from "../rules/wire.ts";

type Call =
  | { op: "lock"; at: Ms }
  | { op: "unlock"; at: Ms }
  | { op: "kick"; at: Ms; id: PlayerId }
  | { op: "private"; at: Ms; to: PlayerId; p: Json }
  | { op: "broadcast"; at: Ms; p: Json };

type FakeLink = { -readonly [K in keyof HostLink]: HostLink[K] };

function player(id: number, st: PlayerEntry["st"] = "connected", slot: number = id): PlayerEntry {
  return { id, name: `P${id}`, slot, st };
}

const FOUR = (): PlayerEntry[] => [1, 2, 3, 4].map((id) => player(id));

/** A fake Phantom seat: records what the Round_Host asks of it. It joins only when the test says so. */
type FakeSeat = PhantomSeat & {
  index: number;
  joins: { room: string; name: string }[];
  closed: boolean;
  shakes: number;
  taps: number;
  privates: Json[];
  fakeId: PlayerId | null;
};

/** A fake HostLink, a manual scheduler and a manual clock. */
function makeEnv(
  o: {
    players?: PlayerEntry[];
    random?: () => number;
    t0?: Ms;
    readyAtCreate?: boolean;
    /** Creation indexes of Phantom seats whose join is rejected: they never become Players. */
    rejected?: number[];
  } = {},
) {
  const seats: FakeSeat[] = [];
  const calls: Call[] = [];
  const clock = { t: o.t0 ?? 1000 };
  const ticks: { ms: Ms; fn: () => void; cancelled: boolean }[] = [];
  const env = { sendResult: "sent" as SendResult };
  const inputFns = new Set<(from: PlayerId, v: readonly number[], t: Ms) => void>();
  const eventFns = new Set<(from: PlayerId, p: Json, seq: number) => void>();
  const playersFns = new Set<(list: readonly PlayerEntry[]) => void>();
  const statusFns = new Set<(s: ScreenStatus) => void>();
  const link: FakeLink = {
    // Unless `readyAtCreate`, the link is not "ready" while the host is created and becomes
    // "ready" right after it, without an event (the tests then press Start at once).
    status: (o.readyAtCreate === true ? "ready" : "connecting") as ScreenStatus,
    room: { code: "ABCD", base: null, lost: false },
    players: o.players ?? FOUR(),
    onInput: (fn) => {
      inputFns.add(fn);
      return () => {
        inputFns.delete(fn);
      };
    },
    onEvent: (fn) => {
      eventFns.add(fn);
      return () => {
        eventFns.delete(fn);
      };
    },
    onPlayers: (fn) => {
      playersFns.add(fn);
      return () => {
        playersFns.delete(fn);
      };
    },
    onStatus: (fn) => {
      statusFns.add(fn);
      return () => {
        statusFns.delete(fn);
      };
    },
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
    kick: (id) => {
      calls.push({ op: "kick", at: clock.t, id });
      return env.sendResult;
    },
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
    newPhantom: () => {
      const seat: FakeSeat = {
        index: seats.length,
        joins: [],
        closed: false,
        shakes: 0,
        taps: 0,
        privates: [],
        fakeId: null,
        join(room, name) {
          seat.joins.push({ room, name });
        },
        close() {
          seat.closed = true;
        },
        get id() {
          return seat.fakeId;
        },
        shake() {
          seat.shakes += 1;
          return "sent";
        },
        tap() {
          seat.taps += 1;
          return "sent";
        },
      };
      seats.push(seat);
      return seat;
    },
  });
  link.status = "ready";
  /** The server accepts a Phantom: it becomes a connected Player with the next free id and slot. */
  const joinSeat = (seat: FakeSeat): void => {
    if (seat.fakeId !== null) return;
    seat.fakeId = 100 + seat.index;
    const name = seat.joins[0]?.name ?? "?";
    const slot = Math.max(0, ...link.players.map((p) => p.slot)) + 1;
    link.players = [...link.players, { id: seat.fakeId, name, slot, st: "connected" }];
  };
  const fire = () => {
    for (const t of ticks) if (!t.cancelled) t.fn();
  };
  return {
    host,
    link,
    seats,
    joinSeat,
    /** Every Phantom that was not set to be rejected joins. */
    joinAll() {
      for (const seat of seats) if (!(o.rejected ?? []).includes(seat.index)) joinSeat(seat);
    },
    /** Mark a joined Phantom as dropped in the Player list. */
    dropSeat(seat: FakeSeat) {
      link.players = link.players.map((p) => (p.id === seat.fakeId ? { ...p, st: "dropped" as const } : p));
    },
    calls,
    clock,
    ticks,
    env,
    fire,
    /** Emit a tilt input from a Player. */
    input(from: PlayerId, v: readonly number[]) {
      for (const fn of [...inputFns]) fn(from, v, clock.t);
    },
    /** Emit an event message from a Player. */
    event(from: PlayerId, p: Json) {
      for (const fn of [...eventFns]) fn(from, p, 0);
    },
    /** Replace the Player list and emit it. */
    setPlayers(list: PlayerEntry[]) {
      link.players = list;
      for (const fn of [...playersFns]) fn(list);
    },
    /** Set the link status and emit it. */
    setStatus(s: ScreenStatus) {
      link.status = s;
      for (const fn of [...statusFns]) fn(s);
    },
    listeners: () => inputFns.size + eventFns.size + playersFns.size + statusFns.size,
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
    kicks: () => calls.filter((c): c is Extract<Call, { op: "kick" }> => c.op === "kick").map((c) => c.id),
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

  it("ignores Start when the link is not ready or has no room; Phantom seats are needed only for fewer than 4 sharing humans", () => {
    const notReady = makeEnv();
    notReady.link.status = "reconnecting";
    expect(notReady.host.start("share")).toBe("ignored");

    const noRoom = makeEnv();
    noRoom.link.room = null;
    expect(noRoom.host.start("share")).toBe("ignored");

    for (const e of [notReady, noRoom]) {
      expect(e.calls).toEqual([]);
      expect(e.seats).toEqual([]);
      expect(e.host.view.phase).toBe("lobby");
    }
    // Phantom seats: the Round_Host waits for them instead of dealing.
    const solo = makeEnv({ players: [player(1)] });
    expect(solo.host.start("share")).toBe("waiting");
    const twoFill = makeEnv({ players: [player(1), player(2)] });
    expect(twoFill.host.start("fill")).toBe("waiting");
    for (const e of [solo, twoFill]) {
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
    // The Guide's Intensity_Notice follows the Guide's Roles message (20.7); leave it out here.
    const first = e.privates().filter((c) => kinds([c])[0] !== "intensity").slice(0, 6);
    expect(first.map((c) => c.to).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (const c of first) {
      const holds = rolesOf(s, c.to);
      if (holds.length > 0) {
        expect(c.p).toEqual(expect.objectContaining({ k: "roles", r: holds }));
        expect(Object.keys(c.p as object).sort()).toEqual(c.to === s.holders.seer ? ["c", "k", "m", "n", "r"] : ["k", "r"]);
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
      expect(e.calls.indexOf(mine[0] as Call)).toBeLessThan(8);
    }
  });

  it("3.7: a holder of 2 Roles gets one message listing both", () => {
    const e = makeEnv({ players: [player(1), player(2)] });
    e.host.start("share");
    const s = e.state();
    const msgs = e.privates().filter((c) => kinds([c])[0] !== "intensity").slice(0, 2);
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
    expect(clues[clues.length - 1]?.p).toEqual(cluesMsg(clueSet(s), letterNumber(s)));

    // The Guide got the roles message and Intensity_Notices only.
    expect(kinds(e.privates(guide as PlayerId))[0]).toBe("roles");
    expect(new Set(kinds(e.privates(guide as PlayerId)))).toEqual(new Set(["roles", "intensity"]));
  });

  it("6.13: the Seer's first roles message carries n = 1 and m = the name length", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const s = e.state();
    const first = e.privates(s.holders.seer as PlayerId)[0]?.p;
    expect(parseHostMsg(first)).toMatchObject({ k: "roles", n: 1, m: s.name.length });
    expect(first).toEqual(rolesMsg(rolesOf(s, s.holders.seer as PlayerId), { clues: clueSet(s), ln: { n: 1, m: s.name.length } }));
  });

  it("6.14: the Letter_Number goes only to the Seer's holder, never in a broadcast or to another Player", () => {
    const e = makeEnv({ players: [1, 2, 3, 4, 5].map((id) => player(id)), random: randomFor(0) });
    e.host.start("share");
    e.run(20_000);
    for (const id of [1, 2, 3, 4, 5]) e.event(id, { k: "sync" });
    e.run(200_000); // the Round ends: the only broadcast
    const seer = e.state().holders.seer;
    const withNumber = (p: Json) => "n" in (p as object) || "m" in (p as object);
    expect(e.broadcasts().length).toBeGreaterThanOrEqual(1);
    expect(e.broadcasts().some((c) => withNumber(c.p))).toBe(false);
    expect(e.privates().filter((c) => withNumber(c.p)).every((c) => c.to === seer)).toBe(true);
    expect(e.privates().filter((c) => c.to !== seer).some((c) => withNumber(c.p))).toBe(false);
    // The Seer's roles reply, the clues messages and the first roles message all carry it.
    expect(e.privates(seer as PlayerId).filter((c) => kinds([c])[0] !== "roles" || withNumber(c.p)).length).toBeGreaterThan(0);
  });

  it("6.12, 11.2: a correct Lock sends n + 1 with the new Clue_Set, a wrong Lock keeps n, and a State_Request reply carries the current number", () => {
    // A Round whose first letter is not a Dark_Letter, so the Pointer can Lock it at once.
    let e = makeEnv({ random: randomFor(0) });
    for (let seed = 0; seed < 200; seed++) {
      e = makeEnv({ random: randomFor(seed) });
      e.host.start("share");
      const t = e.state();
      if (!t.dark.includes(t.name.charAt(0))) break;
    }
    const s0 = e.state();
    expect(s0.dark.includes(s0.name.charAt(0))).toBe(false);
    const seer = s0.holders.seer as PlayerId;
    const guide = s0.holders.guide as PlayerId;
    const m = s0.name.length;

    /** Steer the Pointer onto `letter` with the Guide's tilt and hold it there until a Lock happens. */
    const lockOn = (letter: string) => {
      const r = (FIELDS.find((f) => f.id === letter) as (typeof FIELDS)[number]).rect;
      const target = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
      const before = e.state();
      let wrongLocks = 0;
      const stop = e.host.onReport((r) => {
        if (r.wrongLock !== null) wrongLocks++;
      });
      for (let i = 0; i < 1000; i++) {
        const cur = e.state();
        if (cur.phase !== "playing") throw new Error("the Round ended before the Lock");
        if (cur.spelled !== before.spelled || wrongLocks > 0) break;
        const dx = target.x - cur.pointer.x;
        const dy = target.y - cur.pointer.y;
        const dist = Math.hypot(dx, dy);
        const speed = Math.min(0.4, dist / HOST_TICK_MS);
        // A tilt is a whole number of degrees; above the 4 degree dead zone it moves the Pointer.
        const size = speed > 0.001 ? 5 + (speed / 0.4) * 25 : 0;
        e.input(guide, size === 0 ? [0, 0] : [Math.round((dx / dist) * size), Math.round((dy / dist) * size)]);
        e.run(HOST_TICK_MS);
      }
      stop();
      e.input(guide, [0, 0]);
    };

    // A wrong Lock: no new Letter_Number, every later clues message still says n = 1.
    const wrong = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => l !== s0.name.charAt(0) && !s0.dark.includes(l)) as string;
    const cluesSoFar = () => e.privates(seer).filter((c) => kinds([c])[0] === "clues");
    const countBefore = cluesSoFar().length;
    lockOn(wrong);
    expect(e.state().spelled).toBe("");
    expect(letterNumber(e.state())).toEqual({ n: 1, m });
    for (const c of cluesSoFar().slice(countBefore)) expect(parseHostMsg(c.p)).toMatchObject({ n: 1, m });
    let before = e.calls.length;
    e.event(seer, { k: "sync" });
    expect(parseHostMsg((e.calls[before] as Extract<Call, { op: "private" }>).p)).toMatchObject({ k: "roles", n: 1, m });

    // A correct Lock: a clues message with n = 2 and the new Clue_Set.
    const sentBefore = cluesSoFar().length;
    lockOn(s0.name.charAt(0));
    const s1 = e.state();
    expect(s1.spelled).toBe(s0.name.charAt(0));
    expect(letterNumber(s1)).toEqual({ n: 2, m });
    const sent = cluesSoFar().slice(sentBefore);
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(sent[0]?.p).toMatchObject({ k: "clues", n: 2, m });
    expect(sent[sent.length - 1]?.p).toEqual(cluesMsg(clueSet(s1), letterNumber(s1)));

    before = e.calls.length;
    e.event(seer, { k: "sync" });
    expect(e.calls).toHaveLength(before + 1);
    expect((e.calls[before] as Extract<Call, { op: "private" }>).p).toEqual(
      rolesMsg(rolesOf(s1, seer), { clues: clueSet(s1), ln: { n: 2, m } }),
    );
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

describe("Round_Host Wrong_Notice", () => {
  /** A started Round, the Guide's id and a letter that is wrong to Lock (not the first, not dark). */
  function wrongRound() {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const s0 = e.state();
    const guide = s0.holders.guide as PlayerId;
    const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => l !== s0.name.charAt(0) && !s0.dark.includes(l)) as string;
    return { e, guide, letter };
  }

  /** Tilt the Pointer onto `letter`, then stop tilting. Returns when the Pointer is on it. */
  function steerTo(e: ReturnType<typeof makeEnv>, guide: PlayerId, letter: string): void {
    const r = (FIELDS.find((f) => f.id === letter) as (typeof FIELDS)[number]).rect;
    const target = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
    for (let i = 0; i < 1000; i++) {
      const cur = e.state().pointer;
      const dx = target.x - cur.x;
      const dy = target.y - cur.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.002) break;
      const speed = Math.min(0.4, dist / HOST_TICK_MS);
      const size = speed > 0.001 ? 5 + (speed / 0.4) * 25 : 0;
      e.input(guide, size === 0 ? [0, 0] : [Math.round((dx / dist) * size), Math.round((dy / dist) * size)]);
      e.run(HOST_TICK_MS);
    }
    e.input(guide, [0, 0]);
  }

  const wrongBroadcasts = (e: ReturnType<typeof makeEnv>) => e.broadcasts().filter((c) => kinds([c])[0] === "wrong");

  it("20.5, 20.8: one Wrong_Notice per wrong Lock, holding only k", () => {
    const { e, guide, letter } = wrongRound();
    let locks = 0;
    e.host.onReport((r) => {
      if (r.wrongLock !== null) locks++;
    });
    steerTo(e, guide, letter);
    for (let i = 0; i < 500 && locks === 0; i++) e.run(HOST_TICK_MS);
    expect(locks).toBe(1);
    expect(wrongBroadcasts(e)).toHaveLength(1);
    expect(wrongBroadcasts(e)[0]?.p).toEqual({ k: "wrong" });
    expect(Object.keys(wrongBroadcasts(e)[0]?.p as object)).toEqual(["k"]);
    // The Pointer stays on the letter: a second wrong Lock gives a second notice.
    for (let i = 0; i < 500 && locks < 2 && e.state().phase === "playing"; i++) e.run(HOST_TICK_MS);
    expect(wrongBroadcasts(e)).toHaveLength(locks - (e.state().phase === "lost" ? 1 : 0));
  });

  it("20.5: a report with no wrong Lock sends no Wrong_Notice", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    e.run(10_000);
    expect(e.state().phase).toBe("playing");
    expect(wrongBroadcasts(e)).toEqual([]);
  });

  it("20.5, 20.15: a tick whose sub-steps make a wrong Lock and then Lost sends only the end broadcast", () => {
    const { e, guide, letter } = wrongRound();
    steerTo(e, guide, letter);
    const reports: Report[] = [];
    e.host.onReport((r) => reports.push(r));
    const noticesBefore = wrongBroadcasts(e).length;
    const callsBefore = e.calls.length;
    reports.length = 0;
    e.jump(300_000);
    expect(e.host.view.phase).toBe("lost");
    expect(reports).toHaveLength(1);
    expect(reports[0]?.wrongLock).not.toBeNull();
    expect(reports[0]?.ended).toBe("lost");
    expect(wrongBroadcasts(e)).toHaveLength(noticesBefore);
    expect(e.calls.slice(callsBefore).filter((c) => c.op === "broadcast").map((c) => (c as { p: Json }).p)).toEqual([
      { k: "phase", ph: "lost", name: e.state().name },
    ]);
  });

  it("20.15: no Wrong_Notice in Lobby or after Lost", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.run(5000);
    expect(wrongBroadcasts(e)).toEqual([]);
    e.host.start("share");
    e.run(200_000);
    expect(e.host.view.phase).toBe("lost");
    const after = e.calls.length;
    e.run(5000);
    expect(e.calls).toHaveLength(after);
    expect(wrongBroadcasts(e)).toEqual([]);
  });
});

describe("Round_Host Intensity_Notice", () => {
  const intensities = (e: ReturnType<typeof makeEnv>, to: PlayerId) =>
    e.privates(to).filter((c) => kinds([c])[0] === "intensity");

  it("20.7, 20.8: the deal sends Roles, then { k: intensity, i: 0 }, to the Guide only", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const s = e.state();
    const guide = s.holders.guide as PlayerId;
    const mine = e.privates(guide);
    expect(mine.map((c) => c.p)).toEqual([rolesMsg(rolesOf(s, guide)), { k: "intensity", i: 0 }]);
    expect(e.privates().filter((c) => kinds([c])[0] === "intensity").every((c) => c.to === guide)).toBe(true);
    expect(e.broadcasts()).toEqual([]);
    // The notice follows the Guide's Roles message directly.
    const at = e.calls.indexOf(mine[0] as Call);
    expect(e.calls[at + 1]).toBe(mine[1]);
  });

  it("20.7: a change inside 500 ms is sent by the first tick after the gap with that tick's value", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const guide = e.state().holders.guide as PlayerId;
    const keeper = e.state().holders.keeper as PlayerId;
    const value = () => {
      const s = e.state();
      return toTwentieths(
        intensityOf({
          phase: s.phase,
          spelled: s.spelled.length,
          nameLength: s.name.length,
          candle: s.candle,
          candleStart: CANDLE_START_MS,
        }),
      );
    };
    // Burn the Candle into its low zone until the Guide gets a notice above 0.
    for (let i = 0; i < 20_000 && intensities(e, guide).length < 2; i++) e.run(HOST_TICK_MS);
    expect(intensities(e, guide)).toHaveLength(2);
    const first = intensities(e, guide)[1] as Extract<Call, { op: "private" }>;
    expect(first.at).toBe(e.clock.t);
    expect((first.p as { i: number }).i).toBe(value());
    // Off-beat taps change the value inside the 500 ms gap.
    for (let k = 0; k < 6; k++) {
      e.event(keeper, { k: "tap" });
      e.run(HOST_TICK_MS);
    }
    expect(e.state().phase).toBe("playing");
    const changed = value();
    expect(changed).toBeGreaterThan((first.p as { i: number }).i);
    while (e.clock.t - first.at < NOTICE_GAP_MS - HOST_TICK_MS) e.run(HOST_TICK_MS);
    expect(intensities(e, guide)).toHaveLength(2);
    e.run(HOST_TICK_MS);
    expect(e.clock.t - first.at).toBe(NOTICE_GAP_MS);
    const next = intensities(e, guide);
    expect(next).toHaveLength(3);
    expect(next[2]?.at).toBe(e.clock.t);
    expect(next[2]?.p).toEqual({ k: "intensity", i: value() });
    expect((next[2]?.p as { i: number }).i).toBeGreaterThan(changed - 1);
  });

  it("20.7: noticeStep waits for the gap, then sends the value of the tick", () => {
    const n0 = { sent: 0, at: 1000 };
    expect(noticeStep(n0, 0, 5000)).toEqual({ n: n0, send: null });
    expect(noticeStep(n0, 3, 1499)).toEqual({ n: n0, send: null });
    expect(noticeStep(n0, 5, 1500)).toEqual({ n: { sent: 5, at: 1500 }, send: 5 });
  });

  it("20.14: the Guide's State_Request reply has i and other replies have none", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    e.run(3000);
    const s = e.state();
    for (const id of [1, 2, 3, 4]) {
      const before = e.calls.length;
      e.event(id, { k: "sync" });
      const sent = e.calls[before] as Extract<Call, { op: "private" }>;
      expect("i" in (sent.p as object)).toBe(s.holders.guide === id);
    }
    const guide = s.holders.guide as PlayerId;
    const before = e.calls.length;
    e.event(guide, { k: "sync" });
    expect((e.calls[before] as Extract<Call, { op: "private" }>).p).toMatchObject({ k: "roles", i: 0 });
  });

  it("20.15: no notice in Lobby, Won or Lost", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.run(5000);
    expect(e.privates()).toEqual([]);
    e.host.start("share");
    const guide = e.state().holders.guide as PlayerId;
    e.run(200_000);
    expect(e.host.view.phase).toBe("lost");
    const after = e.calls.length;
    e.run(5000);
    expect(e.calls).toHaveLength(after);
    // No intensity message after the Phase left Playing, and the reply to a State_Request has none.
    e.event(guide, { k: "sync" });
    expect((e.calls[after] as Extract<Call, { op: "private" }>).p).toMatchObject({ k: "phase", ph: "lost" });
    e.host.playAgain();
    const lobby = e.calls.length;
    e.run(5000);
    expect(e.calls).toHaveLength(lobby);
  });

  it("20.15: no Wrong_Notice or Intensity_Notice once the Round is Won", () => {
    // A Round whose name has no Dark_Letter, so no Medium shake is needed.
    let e = makeEnv({ random: randomFor(0) });
    for (let seed = 0; seed < 500; seed++) {
      e = makeEnv({ random: randomFor(seed) });
      e.host.start("share");
      const t = e.state();
      if (![...t.name].some((l) => t.dark.includes(l))) break;
    }
    const guide = e.state().holders.guide as PlayerId;
    const keeper = e.state().holders.keeper as PlayerId;
    const medium = e.state().holders.medium as PlayerId;
    const startedAt = e.state().startedAt;
    // Spell the name letter by letter: steer the Pointer onto each letter and hold it.
    for (const letter of e.state().name) {
      const r = (FIELDS.find((f) => f.id === letter) as (typeof FIELDS)[number]).rect;
      const target = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
      const had = e.state().spelled.length;
      for (let i = 0; i < 2000 && e.state().phase === "playing" && e.state().spelled.length === had; i++) {
        const cur = e.state().pointer;
        const dx = target.x - cur.x;
        const dy = target.y - cur.y;
        const dist = Math.hypot(dx, dy);
        const speed = Math.min(0.4, dist / HOST_TICK_MS);
        const size = speed > 0.001 ? 5 + (speed / 0.4) * 25 : 0;
        e.input(guide, size === 0 ? [0, 0] : [Math.round((dx / dist) * size), Math.round((dy / dist) * size)]);
        e.run(HOST_TICK_MS);
        // The Keeper taps each Beat, so the Candle lasts.
        if ((e.clock.t - startedAt) % 1000 === 0) e.event(keeper, { k: "tap" });
        // The Medium shakes whenever a Shake_Window is open, which lights the Dark_Letters.
        if (e.state().shake.open !== null) e.event(medium, { k: "shake" });
      }
    }
    e.input(guide, [0, 0]);
    expect(e.host.view.phase).toBe("won");
    const after = e.calls.length;
    e.run(5000);
    e.jump(30_000);
    expect(e.calls).toHaveLength(after);
    expect(e.broadcasts().filter((c) => kinds([c])[0] === "wrong")).toEqual([]);
    expect(e.broadcasts().pop()?.p).toEqual({ k: "phase", ph: "won", name: e.state().name });
  });
});

describe("Round_Host link events", () => {
  const phaseLobby = { k: "phase", ph: "lobby" };

  it("2.6, 11.7: unlock and a Lobby broadcast on each \"ready\" in Lobby, including the first", () => {
    const e = makeEnv();
    expect(e.calls).toEqual([]);
    e.setStatus("ready"); // the first "ready" after page load
    expect(e.calls.map((c) => c.op)).toEqual(["unlock", "broadcast"]);
    expect(e.broadcasts()[0]?.p).toEqual(phaseLobby);

    e.setStatus("reconnecting");
    expect(e.calls).toHaveLength(2);
    e.setStatus("ready");
    expect(e.calls.map((c) => c.op)).toEqual(["unlock", "broadcast", "unlock", "broadcast"]);
  });

  it("2.6, 11.7: a host created on a link that is already \"ready\" unlocks and broadcasts Lobby once", () => {
    const e = makeEnv({ readyAtCreate: true });
    // The link never emits "ready" again.
    expect(e.calls.map((c) => c.op)).toEqual(["unlock", "broadcast"]);
    expect(e.broadcasts()[0]?.p).toEqual(phaseLobby);
    e.run(1000);
    expect(e.calls.map((c) => c.op)).toEqual(["unlock", "broadcast"]);
    // A later "ready" after a drop still sends them again.
    e.setStatus("reconnecting");
    e.setStatus("ready");
    expect(e.calls.map((c) => c.op)).toEqual(["unlock", "broadcast", "unlock", "broadcast"]);
  });

  it("2.6: a host created on a link that is not \"ready\" sends nothing until it becomes \"ready\"", () => {
    const e = makeEnv();
    e.link.status = "connecting";
    expect(e.calls).toEqual([]);
    e.setStatus("ready");
    expect(e.calls.map((c) => c.op)).toEqual(["unlock", "broadcast"]);
  });

  it("2.6: after Play again, \"ready\" in Lobby sends them again; \"ready\" while Playing sends nothing", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const before = e.calls.length;
    e.setStatus("reconnecting");
    e.setStatus("ready");
    expect(e.calls).toHaveLength(before);
    expect(e.count("unlock")).toBe(0);

    e.jump(200_000);
    e.setStatus("reconnecting");
    e.setStatus("ready"); // Lost: not Lobby
    expect(e.count("unlock")).toBe(0);
    e.host.playAgain();
    expect(e.count("unlock")).toBe(1);
    e.setStatus("reconnecting");
    e.setStatus("ready");
    expect(e.count("unlock")).toBe(2);
    expect(e.broadcasts().filter((c) => JSON.stringify(c.p) === JSON.stringify(phaseLobby))).toHaveLength(2);
  });

  it("11.4: a State_Request in Lobby gets exactly one Lobby phase message", () => {
    const e = makeEnv();
    e.event(3, { k: "sync" });
    expect(e.calls).toEqual([{ op: "private", at: e.clock.t, to: 3, p: phaseLobby }]);
  });

  it("11.2: a Playing Role_Holder gets exactly one roles message; only the Seer's carries the Clue_Set", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    e.run(20_000); // a Fake_Clue may have been added by now
    const s = e.state();
    for (const id of [1, 2, 3, 4]) {
      const before = e.calls.length;
      e.event(id, { k: "sync" });
      expect(e.calls).toHaveLength(before + 1);
      const sent = e.calls[before] as Extract<Call, { op: "private" }>;
      expect(sent.to).toBe(id);
      const i = s.holders.guide === id ? (sent.p as { i?: number }).i : undefined;
      expect(s.holders.guide === id ? typeof i : "undefined").toBe(s.holders.guide === id ? "number" : "undefined");
      expect(sent.p).toEqual(rolesMsg(rolesOf(s, id), s.holders.seer === id ? { clues: clueSet(s), ln: letterNumber(s) } : undefined, i));
      expect(Object.keys(sent.p as object).includes("c")).toBe(s.holders.seer === id);
    }
  });

  it("11.2: two Roles in one holder give one message listing both, and a reply repeats no Beat_Cue", () => {
    const e = makeEnv({ players: [player(1), player(2)], random: randomFor(0) });
    e.host.start("share");
    e.run(3000);
    const before = e.calls.length;
    e.event(1, { k: "sync" });
    expect(e.calls).toHaveLength(before + 1);
    const msg = parseHostMsg((e.calls[before] as Extract<Call, { op: "private" }>).p);
    expect(msg).toEqual(rolesMsg(rolesOf(e.state(), 1), e.state().holders.seer === 1 ? { clues: clueSet(e.state()), ln: letterNumber(e.state()) } : undefined));
    expect(msg?.k).toBe("roles");
  });

  it("11.3: a Playing Player with no Role gets exactly one watch message", () => {
    const e = makeEnv({ players: [1, 2, 3, 4, 5].map((id) => player(id)), random: randomFor(0) });
    e.host.start("share");
    const before = e.calls.length;
    e.event(5, { k: "sync" });
    expect(e.calls).toHaveLength(before + 1);
    expect(e.calls[before]).toEqual({ op: "private", at: e.clock.t, to: 5, p: { k: "watch" } });
    // A Player who joined after the press is a Watcher too.
    e.setPlayers([...e.link.players, player(9)]);
    e.event(9, { k: "sync" });
    expect(e.privates(9).map((c) => c.p)).toEqual([{ k: "watch" }]);
  });

  it("11.4: a State_Request in Lost gets exactly one phase message with the Ghost_Name", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    e.jump(200_000);
    expect(e.host.view.phase).toBe("lost");
    const before = e.calls.length;
    e.event(2, { k: "sync" });
    expect(e.calls).toHaveLength(before + 1);
    expect(e.calls[before]).toEqual({
      op: "private",
      at: e.clock.t,
      to: 2,
      p: { k: "phase", ph: "lost", name: e.state().name },
    });
    // A tap after the end changes nothing and sends nothing.
    const keeper = e.state().holders.keeper as PlayerId;
    e.event(keeper, { k: "tap" });
    expect(e.calls).toHaveLength(before + 1);
  });

  it("11.2: a State_Request sends nothing else, and an unreadable event is ignored", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const s0 = e.state();
    const before = e.calls.length;
    e.event(1, { k: "nope" });
    e.event(1, "sync");
    e.event(1, null);
    e.event(1, { k: "sync", extra: 1 });
    expect(e.calls).toHaveLength(before);
    expect(e.state()).toBe(s0);
  });

  it("4.1: tilt input moves the Guide's tilt while Playing; others and Lobby input change nothing", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.input(1, [10, 5]); // Lobby: ignored, no Round
    e.host.start("share");
    const { guide, seer } = e.state().holders;
    e.input(seer as PlayerId, [20, 20]);
    expect(e.state().tilt).toEqual([0, 0]);
    e.input(guide as PlayerId, [10, 5]);
    expect(e.state().tilt).toEqual([10, 5]);
    e.input(guide as PlayerId, [100, 0]); // out of range: ignored by the Rules
    expect(e.state().tilt).toEqual([10, 5]);
  });

  it("4.10, 8.13: the Guide tilt resets on link loss and the Candle keeps burning while not \"ready\"", () => {
    for (const lost of ["reconnecting", "connecting", "room-lost"] as const) {
      const e = makeEnv({ random: randomFor(0) });
      e.host.start("share");
      const guide = e.state().holders.guide as PlayerId;
      e.input(guide, [12, -7]);
      expect(e.state().tilt).toEqual([12, -7]);
      e.setStatus(lost);
      expect(e.state().tilt).toEqual([0, 0]);

      const candle = e.state().candle;
      e.run(500);
      expect(e.host.view.phase).toBe("playing");
      expect(e.state().candle).toBeLessThanOrEqual(candle - 500);
      expect(e.state().tilt).toEqual([0, 0]);

      // After "ready" the Guide's next tilt counts again, and the Round never stopped.
      e.setStatus("ready");
      e.input(guide, [3, 3]);
      expect(e.state().tilt).toEqual([3, 3]);
      expect(e.count("unlock")).toBe(0);
    }
  });

  it("4.10: the Guide tilt also resets when the Guide's holder drops", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const guide = e.state().holders.guide as PlayerId;
    e.input(guide, [8, 8]);
    e.setPlayers(e.link.players.map((p) => (p.id === guide ? { ...p, st: "dropped" as const } : p)));
    expect(e.state().tilt).toEqual([0, 0]);
    expect(e.state().holders.guide).toBe(guide);
  });

  it("11.5: a dropped holder keeps its Roles under the same Player_Id and its later taps count", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const keeper = e.state().holders.keeper as PlayerId;
    const holders = e.state().holders;

    e.setPlayers(e.link.players.map((p) => (p.id === keeper ? { ...p, st: "dropped" as const } : p)));
    expect(e.state().holders).toEqual(holders);
    e.run(1000); // the Round runs on: Beat 1 is cued at 1000 ms
    expect(e.host.view.phase).toBe("playing");

    // The same Player rejoins and taps on Beat 1: it is kept, so no Missed_Beat is charged.
    e.setPlayers(e.link.players.map((p) => (p.id === keeper ? { ...p, st: "connected" as const } : p)));
    e.event(keeper, { k: "tap" });
    expect(e.state().beats.kept).toEqual([1]);
    e.run(400);
    expect(e.state().beats.judged).toBe(1);
    expect(e.state().beats.missed).toBe(0);
    expect(e.state().candle).toBe(CANDLE_START_MS - 1400);

    // A later off-beat tap is charged and reported.
    const reports: Report[] = [];
    e.host.onReport((r) => reports.push(r));
    e.event(keeper, { k: "tap" }); // 1400 ms: between Beat 1's window and Beat 2's
    expect(reports.map((r) => r.offBeat)).toEqual([1]);
    expect(e.state().candle).toBe(CANDLE_START_MS - 1400 - 1000);
  });

  it("11.5: a dropped Medium still gets the signal messages", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const medium = e.state().holders.medium as PlayerId;
    e.setPlayers(e.link.players.map((p) => (p.id === medium ? { ...p, st: "dropped" as const } : p)));
    e.run(20_000);
    expect(e.privates(medium).some((c) => kinds([c])[0] === "signal")).toBe(true);
  });

  it("11.10: an unheld Role gets no messages and no events count for it", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share");
    const { keeper, medium, seer } = e.state().holders as { keeper: PlayerId; medium: PlayerId; seer: PlayerId };
    e.setPlayers(e.link.players.filter((p) => p.id !== keeper && p.id !== medium));
    expect(e.state().holders.keeper).toBeNull();
    expect(e.state().holders.medium).toBeNull();

    const before = e.calls.length;
    e.run(20_000);
    const after = e.calls.slice(before);
    expect(after.some((c) => c.op === "private" && (c.to === keeper || c.to === medium))).toBe(false);
    expect(after.filter((c) => c.op === "private" && kinds([c])[0] === "beat")).toEqual([]);
    expect(after.filter((c) => c.op === "private" && kinds([c])[0] === "signal")).toEqual([]);
    // The Round goes on: the Seer still gets Clue_Sets, and Beats are still judged.
    expect(after.some((c) => c.op === "private" && c.to === seer)).toBe(true);
    expect(e.state().beats.missed).toBeGreaterThan(0);

    // The leaver's old id counts for nothing, even with a tap or a shake.
    const candle = e.state().candle;
    e.event(keeper, { k: "tap" });
    e.event(medium, { k: "shake" });
    expect(e.state().candle).toBe(candle);
  });

  it("dispose() stops listening to the link", () => {
    const e = makeEnv({ random: randomFor(0) });
    expect(e.listeners()).toBe(4);
    e.host.dispose();
    expect(e.listeners()).toBe(0);
    e.setStatus("ready");
    e.event(1, { k: "sync" });
    expect(e.calls).toEqual([]);
  });
});

describe("Round_Host Phantom seats", () => {
  // 0.9: no bot miss draw, and a whole seed for the deal.
  const steady = () => 0.9;

  it("2.3, 12.1, 16.2: 1 human with \"share\" creates 2 Phantoms with distinct names and deals only after both are connected", () => {
    const e = makeEnv({ players: [player(1)], random: steady });
    expect(e.host.start("share")).toBe("waiting");
    expect(e.seats).toHaveLength(2);
    const names = e.seats.map((s) => s.joins[0]?.name);
    // random 0.9 on 16 free names, then on the 15 left: see phantom-names.test.ts.
    expect(names).toEqual(["Thaddeus", "Rosalind"]);
    expect(new Set(names).size).toBe(2);
    expect(e.seats.every((s) => s.joins.length === 1 && s.joins[0]?.room === "ABCD")).toBe(true);
    expect(e.host.view).toMatchObject({ phase: "lobby", waiting: true, joinFailed: false, state: null });

    // No deal before every Phantom is connected, even though one has joined.
    e.run(200);
    e.joinSeat(e.seats[0] as FakeSeat);
    e.run(200);
    expect(e.count("lock")).toBe(0);
    expect(e.host.view.phase).toBe("lobby");

    e.joinSeat(e.seats[1] as FakeSeat);
    e.run(HOST_TICK_MS);
    expect(e.count("lock")).toBe(1);
    expect(e.host.view).toMatchObject({ phase: "playing", waiting: false, joinFailed: false });
    const h = e.state().holders;
    expect(h.guide).toBe(1);
    expect(h.seer).toBe(1);
    expect([h.medium, h.keeper].sort()).toEqual([100, 101]);
    // The Phantoms get their roles messages like any phone; the human is the only Seer.
    for (const id of [100, 101]) {
      expect(e.privates(id)[0]?.p).toEqual(expect.objectContaining({ k: "roles" }));
    }
    expect(e.seats.every((s) => !s.closed)).toBe(true);
    expect(e.host.humans().map((p) => p.id)).toEqual([1]);
  });

  it("3.5: 3 humans with \"fill\" create 1 Phantom, and with \"share\" none", () => {
    const three = () => [player(1), player(2), player(3)];
    const fill = makeEnv({ players: three(), random: steady });
    expect(fill.host.start("fill")).toBe("waiting");
    expect(fill.seats).toHaveLength(1);
    expect(fill.seats[0]?.joins[0]?.name).toBe("Thaddeus");
    fill.joinAll();
    fill.run(HOST_TICK_MS);
    expect(fill.host.view.phase).toBe("playing");
    expect(fill.count("lock")).toBe(1);
    const h = fill.state().holders;
    expect([h.medium, h.keeper]).toContain(100);
    expect(h.guide).not.toBe(100);
    expect(h.seer).not.toBe(100);

    const share = makeEnv({ players: three(), random: steady });
    expect(share.host.start("share")).toBe("started");
    expect(share.seats).toEqual([]);
  });

  it("3.12: the deal uses the Players of the press; one who left during the wait still holds Roles, one who joined is a Watcher", () => {
    const e = makeEnv({ players: [player(1), player(2), player(3)], random: steady });
    e.host.start("fill");
    e.setPlayers([player(1), player(3, "dropped"), player(2), player(9)]);
    e.joinAll();
    e.run(HOST_TICK_MS);
    const h = e.state().holders;
    expect([h.guide, h.seer, h.medium, h.keeper].filter((id) => id === 3).length).toBeGreaterThan(0);
    expect(e.privates(9).map((c) => c.p)).toEqual([{ k: "watch" }]);
  });

  it("2.8, 12.7: Start while Waiting creates nothing and sends nothing", () => {
    const e = makeEnv({ players: [player(1)], random: steady });
    expect(e.host.start("share")).toBe("waiting");
    e.run(100);
    expect(e.host.start("share")).toBe("ignored");
    expect(e.host.start("fill")).toBe("ignored");
    expect(e.seats).toHaveLength(2);
    expect(e.seats.every((s) => s.joins.length === 1)).toBe(true);
    expect(e.calls).toEqual([]);

    // The one press still deals once, and a press while Playing is ignored too.
    e.joinAll();
    e.run(HOST_TICK_MS);
    expect(e.count("lock")).toBe(1);
    expect(e.host.start("share")).toBe("ignored");
    expect(e.seats).toHaveLength(2);
    expect(e.count("lock")).toBe(1);
  });

  it("12.2: after 5000 ms with a Phantom not joined: no deal, joined ones kicked, all closed, message set, Lobby", () => {
    const e = makeEnv({ players: [player(1)], random: steady });
    e.host.start("share");
    const [a, b] = e.seats as [FakeSeat, FakeSeat];
    e.joinSeat(a);
    e.run(PHANTOM_JOIN_LIMIT_MS - HOST_TICK_MS);
    expect(e.host.view).toMatchObject({ waiting: true, joinFailed: false });
    expect(e.kicks()).toEqual([]);

    e.run(HOST_TICK_MS);
    expect(e.host.view).toMatchObject({ phase: "lobby", waiting: false, joinFailed: true, state: null });
    expect(e.kicks()).toEqual([a.fakeId]);
    expect(a.closed && b.closed).toBe(true);
    expect(e.count("lock")).toBe(0);
    expect(e.privates()).toEqual([]);

    // The message stays until the next Start press; own Phantoms stay out of humans().
    e.run(2000);
    expect(e.host.view.joinFailed).toBe(true);
    expect(e.host.humans().map((p) => p.id)).toEqual([1]);

    // A new press tries again with 2 new Phantoms and clears the message.
    expect(e.host.start("share")).toBe("waiting");
    expect(e.seats).toHaveLength(4);
    expect(e.host.view).toMatchObject({ waiting: true, joinFailed: false });
    // The first two Phantoms are never dealt Roles in this new attempt.
    e.joinAll();
    e.run(HOST_TICK_MS);
    expect(e.host.view.phase).toBe("playing");
    expect(e.count("lock")).toBe(1);
  });

  it("12.2: a rejected join counts as not joined and the wait lasts the full 5000 ms", () => {
    const e = makeEnv({ players: [player(1)], random: steady, rejected: [1] });
    e.host.start("share");
    e.joinAll(); // Phantom 0 joins; Phantom 1 is rejected
    const [a, b] = e.seats as [FakeSeat, FakeSeat];
    expect(a.fakeId).not.toBeNull();
    expect(b.fakeId).toBeNull();

    e.run(PHANTOM_JOIN_LIMIT_MS - HOST_TICK_MS);
    expect(e.host.view).toMatchObject({ phase: "lobby", waiting: true, joinFailed: false });
    expect(e.count("lock")).toBe(0);
    expect(e.kicks()).toEqual([]);

    e.run(HOST_TICK_MS);
    expect(e.host.view).toMatchObject({ phase: "lobby", waiting: false, joinFailed: true });
    expect(e.kicks()).toEqual([a.fakeId]);
    expect(a.closed && b.closed).toBe(true);
    expect(e.count("lock")).toBe(0);
  });

  it("16.10: phantoms() has a Phantom in live once joined, and a rejected join in neither set", () => {
    const e = makeEnv({ players: [player(1)], random: steady, rejected: [1] });
    expect(e.host.phantoms()).toEqual({ live: new Set(), gone: new Set() });
    e.host.start("share");
    e.joinAll();
    const [a] = e.seats as [FakeSeat, FakeSeat];
    expect(e.host.phantoms()).toEqual({ live: new Set([a.fakeId]), gone: new Set() });
  });

  it("15.8, 16.10: after Play again the Phantom ids are in gone and not in live", () => {
    const e = makeEnv({ players: [player(1)], random: steady });
    e.host.start("share");
    e.joinAll();
    e.run(HOST_TICK_MS);
    const [a, b] = e.seats as [FakeSeat, FakeSeat];
    expect(e.host.phantoms().live).toEqual(new Set([a.fakeId, b.fakeId]));
    e.jump(200_000);
    e.host.playAgain();
    expect(e.host.phantoms()).toEqual({ live: new Set(), gone: new Set([a.fakeId, b.fakeId]) });
  });

  it("12.2: when no Phantom joins, nothing is kicked and every Phantom is closed", () => {
    const e = makeEnv({ players: [player(1)], random: steady });
    e.host.start("share");
    e.run(PHANTOM_JOIN_LIMIT_MS);
    expect(e.host.view).toMatchObject({ waiting: false, joinFailed: true });
    expect(e.kicks()).toEqual([]);
    expect(e.seats.every((s) => s.closed)).toBe(true);
  });

  it("12.3, 12.9: each own Phantom gets a bot driver that is polled every tick and sends no State_Request", () => {
    const e = makeEnv({ players: [player(1)], random: steady });
    e.host.start("share");
    e.joinAll();
    e.run(HOST_TICK_MS);
    const [a] = e.seats as [FakeSeat, FakeSeat];
    a.privates.push(rolesMsg(["keeper"]), { k: "beat" });
    e.run(400);
    expect(a.taps).toBe(1);
    expect(a.shakes).toBe(0);
  });

  it("9.7: Play again kicks and closes every own Phantom of the Round, connected or dropped", () => {
    const e = makeEnv({ players: [player(1)], random: steady });
    e.host.start("share");
    e.joinAll();
    e.run(HOST_TICK_MS);
    const [a, b] = e.seats as [FakeSeat, FakeSeat];
    e.dropSeat(b);
    e.jump(200_000);
    expect(e.host.view.phase).toBe("lost");
    expect(e.kicks()).toEqual([]);

    e.host.playAgain();
    expect(e.kicks().sort()).toEqual([a.fakeId, b.fakeId].sort());
    expect(a.closed && b.closed).toBe(true);
    expect(e.host.view).toEqual({ phase: "lobby", waiting: false, joinFailed: false, state: null });
    expect(e.count("unlock")).toBe(1);

    // A kicked Phantom that is still listed never counts as a human.
    expect(e.host.humans().map((p) => p.id)).toEqual([1]);
    const callsBefore = e.calls.length;
    e.host.playAgain();
    e.run(1000);
    expect(e.calls).toHaveLength(callsBefore);
  });

  it("2.2: a Player list holding own Phantoms counts only humans", () => {
    const e = makeEnv({ players: [player(1), player(2)], random: steady });
    expect(e.host.start("fill")).toBe("waiting");
    e.joinAll();
    // While Waiting, joined Phantoms are in the list but are not humans.
    expect(e.link.players).toHaveLength(4);
    expect(e.host.humans().map((p) => p.id)).toEqual([1, 2]);
    e.run(HOST_TICK_MS);
    expect(e.host.view.phase).toBe("playing");
    expect(e.link.players.filter((p) => p.st === "connected")).toHaveLength(4);
    expect(e.host.humans().map((p) => p.id)).toEqual([1, 2]);
  });

  it("dispose() closes the Phantoms that are still joining or playing", () => {
    const waitingEnv = makeEnv({ players: [player(1)], random: steady });
    waitingEnv.host.start("share");
    waitingEnv.host.dispose();
    expect(waitingEnv.seats.every((s) => s.closed)).toBe(true);

    const playing = makeEnv({ players: [player(1)], random: steady });
    playing.host.start("share");
    playing.joinAll();
    playing.run(HOST_TICK_MS);
    playing.host.dispose();
    expect(playing.seats.every((s) => s.closed)).toBe(true);
  });
});

describe("Round_Host Guides", () => {
  type Pair = [PlayerId, [number, number]];

  const hasGuideRole = (e: ReturnType<typeof makeEnv>, id: PlayerId) =>
    e
      .privates(id)
      .some((c) => Array.isArray((c.p as { r?: unknown }).r) && ((c.p as { r: string[] }).r).includes("guide"));

  it("2.2: a start with two Guides sends the Guide Role to two Players and the Intensity_Notice to both", () => {
    const e = makeEnv({ random: randomFor(0) });
    expect(e.host.start("share", 2)).toBe("started");
    const guides = [...e.state().guides].sort((a, b) => a - b);
    expect(guides).toHaveLength(2);

    const withGuideRole = [1, 2, 3, 4].filter((id) => hasGuideRole(e, id as PlayerId));
    expect(withGuideRole).toEqual(guides);

    for (const id of [1, 2, 3, 4]) {
      const notices = e.privates(id).filter((c) => kinds([c])[0] === "intensity");
      if (guides.includes(id)) expect(notices.map((c) => c.p)).toEqual([{ k: "intensity", i: 0 }]);
      else expect(notices).toEqual([]);
    }
  });

  it("3.1, 3.2: two tilts from two Guides move the Pointer by their Joint_Tilt", () => {
    /** Start a Round with two Guides and apply the given tilts at once, then run one second. */
    const tiltedRound = (pairs: (guides: readonly PlayerId[]) => Pair[]) => {
      const e = makeEnv({ random: randomFor(0) });
      e.host.start("share", 2);
      for (const [id, v] of pairs(e.state().guides)) e.input(id, v);
      const tiltNow = e.state().tilt;
      e.run(1000);
      return { tiltNow, pointer: e.state().pointer };
    };

    const none = tiltedRound(() => []);
    // Guide A tilts [30, 0] and Guide B tilts [10, 0]: the average is [20, 0], but the
    // weakest hand is 10, so the Joint_Tilt is [10, 0].
    const apart = tiltedRound((g) => [
      [g[0] as PlayerId, [30, 0]],
      [g[1] as PlayerId, [10, 0]],
    ]);
    // Both Guides tilt [10, 0]: the same Joint_Tilt, reached another way.
    const same = tiltedRound((g) => [
      [g[0] as PlayerId, [10, 0]],
      [g[1] as PlayerId, [10, 0]],
    ]);

    expect(apart.tiltNow).toEqual([10, 0]);
    expect(apart.pointer).toEqual(same.pointer);
    expect(apart.pointer).not.toEqual(none.pointer);
  });

  it("4.1, 4.2: a Guide removed through the Player list stops pulling the Pointer, and the other Guide's tilt still counts", () => {
    const e = makeEnv({ random: randomFor(0) });
    e.host.start("share", 2);
    const [stay, leave] = e.state().guides as [PlayerId, PlayerId];

    e.input(stay, [10, 0]);
    e.input(leave, [30, 0]);
    expect(e.state().tilt).toEqual([10, 0]);

    e.setPlayers(e.link.players.filter((p) => p.id !== leave));
    expect(e.state().guides).toEqual([stay]);
    expect(e.state().tilt).toEqual([10, 0]);

    // The removed Guide's tilt is ignored; the remaining Guide's tilt is the whole Joint_Tilt.
    e.input(leave, [-40, 0]);
    expect(e.state().tilt).toEqual([10, 0]);
    e.input(stay, [14, 0]);
    expect(e.state().tilt).toEqual([14, 0]);
  });

  it("3.6, 3.7, 3.8: a Guide at rest and one tilting [30, 0] leave the Pointer where it is", () => {
    /** Start a Round with two Guides, apply the tilts given by `tiltSecond`, then run one second. */
    const runWith = (tiltSecond: boolean) => {
      const e = makeEnv({ random: randomFor(0) });
      e.host.start("share", 2);
      const [, second] = e.state().guides as [PlayerId, PlayerId];
      if (tiltSecond) e.input(second, [30, 0]);
      const tiltNow = e.state().tilt;
      e.run(1000);
      return { tiltNow, pointer: e.state().pointer };
    };

    const atRest = runWith(false);
    const oneTilting = runWith(true);

    expect(oneTilting.tiltNow).toEqual([0, 0]);
    expect(oneTilting.pointer).toEqual(atRest.pointer);
  });
});
