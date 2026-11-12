import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  broadcastRoute,
  closeRoom,
  connKind,
  createRoom,
  drop,
  emptyLobby,
  GRACE_MS,
  join,
  kick,
  leave,
  lock,
  MAX_PLAYERS,
  MAX_ROOMS,
  RANDOM_BYTES,
  rejoin,
  inputRoute,
  screenDrop,
  screenRejoin,
  targetRoute,
  tick,
  unlock,
} from "./lobby.ts";
import type { Effect, LobbyState, Result, Room } from "./lobby.ts";
import { JOIN_LIMIT } from "./join-limit.ts";
import { CODE_ALPHABET } from "./room-code.ts";
import { runSteps, stepSequenceArb } from "./test-arbitraries.ts";

function bytes(seed: number): Uint8Array {
  return Uint8Array.from({ length: RANDOM_BYTES }, (_, i) => (seed * 31 + i * 7) & 255);
}

describe("createRoom", () => {
  it("creates an open Room with 0 Players and sends room + empty players", () => {
    const { state, effects } = createRoom(emptyLobby(), 1, 0, bytes(1));
    expect(state.rooms.size).toBe(1);
    const room = [...state.rooms.values()][0]!;
    expect(room.state).toBe("open");
    expect(room.players).toEqual([]);
    expect(room.screen).toEqual({ st: "connected", conn: 1 });
    expect(state.screenTokens.get(room.screenToken)).toBe(room.code);
    expect(connKind(state, 1)).toBe("screen");
    expect(effects).toEqual([
      { do: "send", conn: 1, msg: { type: "room", room: room.code, tok: room.screenToken } },
      { do: "send", conn: 1, msg: { type: "players", list: [] } },
    ]);
  });

  it("picks a different Room_Code when the random bytes collide", () => {
    const a = createRoom(emptyLobby(), 1, 0, bytes(1));
    const b = createRoom(a.state, 2, 0, bytes(1));
    expect(b.state.rooms.size).toBe(2);
    const [codeA, codeB] = [...b.state.rooms.keys()];
    expect(codeA).not.toBe(codeB);
  });

  it("rejects server-full at 100 Rooms, including Rooms with a dropped screen", () => {
    let s: LobbyState = emptyLobby();
    for (let i = 0; i < MAX_ROOMS; i++) s = createRoom(s, i, 0, bytes(i)).state;
    const [first] = [...s.rooms.values()];
    const rooms = new Map(s.rooms);
    rooms.set(first!.code, { ...first!, screen: { st: "dropped", since: 5 } });
    s = { ...s, rooms };

    const { state, effects } = createRoom(s, 1000, 10, bytes(999));
    expect(effects).toEqual([
      { do: "send", conn: 1000, msg: { type: "reject", r: "server-full" } },
    ]);
    expect(state.rooms).toBe(s.rooms);
    expect(state.screenTokens).toBe(s.screenTokens);
    expect(state.rooms.size).toBe(MAX_ROOMS);
    expect(connKind(state, 1000)).toBe("screen");
  });

  it("does nothing when the connection is already the screen of a Room", () => {
    const a = createRoom(emptyLobby(), 1, 0, bytes(1));
    const b = createRoom(a.state, 1, 0, bytes(2));
    expect(b.state).toBe(a.state);
    expect(b.effects).toEqual([]);
  });

  // Regression from Property 8: a phone connection used to become a screen and
  // overwrite the phone record its Player was linked to.
  it("does nothing when the connection is a phone", () => {
    const a = createRoom(emptyLobby(), 1, 0, bytes(1));
    const code = [...a.state.rooms.keys()][0]!;
    const b = join(a.state, 2, code, "Ann", 0, bytes(2));
    const c = createRoom(b.state, 2, 0, bytes(3));
    expect(c.state).toBe(b.state);
    expect(c.effects).toEqual([]);
    expect(connKind(c.state, 2)).toBe("phone");
  });

  it("throws when fewer than RANDOM_BYTES are passed", () => {
    expect(() => createRoom(emptyLobby(), 1, 0, new Uint8Array(19))).toThrow(RangeError);
  });
});

// --- join ---------------------------------------------------------------

const SCREEN = 1;

/** A lobby with one open Room whose screen is connection 1. */
function lobbyWithRoom(): { state: LobbyState; code: string } {
  const { state } = createRoom(emptyLobby(), SCREEN, 0, bytes(1));
  return { state, code: [...state.rooms.keys()][0]! };
}

function theRoom(s: LobbyState, code: string): Room {
  return s.rooms.get(code)!;
}

function withRoom(s: LobbyState, room: Room): LobbyState {
  const rooms = new Map(s.rooms);
  rooms.set(room.code, room);
  return { ...s, rooms };
}

/** Accepted joins from connections 100, 101, ... with names P1, P2, ... */
function fillRoom(s: LobbyState, code: string, count: number): LobbyState {
  let state = s;
  for (let i = 0; i < count; i++) {
    state = join(state, 100 + i, code, `P${i + 1}`, 0, bytes(100 + i)).state;
  }
  return state;
}

function rejectOf(result: Result): string | null {
  const first = result.effects[0];
  if (first?.do === "send" && first.msg.type === "reject") return first.msg.r;
  return null;
}

/** Makes `conn` hit the join rate limit: JOIN_LIMIT rejected tries at time 0. */
function exhaustJoinTries(s: LobbyState, conn: number): LobbyState {
  let state = s;
  for (let i = 0; i < JOIN_LIMIT; i++) {
    const r = join(state, conn, "ZZZZ", "Ann", 0, bytes(500 + i));
    expect(rejectOf(r)).toBe("no-such-room");
    state = r.state;
  }
  return state;
}

function hasToken(effects: readonly Effect[]): boolean {
  return effects.some((e) => e.do === "send" && "tok" in e.msg);
}

describe("join: accepted", () => {
  it("adds a connected Player and sends joined, then players to the screen", () => {
    const { state: s0, code } = lobbyWithRoom();
    const { state, effects } = join(s0, 10, code, "  Ann  ", 5, bytes(2));
    const room = theRoom(state, code);
    expect(room.players).toHaveLength(1);
    const p = room.players[0]!;
    expect(p).toMatchObject({
      id: 1,
      name: "Ann",
      nameKey: "ann",
      slot: 1,
      link: { st: "connected", conn: 10 },
    });
    expect(state.rejoinTokens.get(p.token)).toEqual({ room: code, id: 1 });
    expect(state.nextPlayerId).toBe(2);
    expect(connKind(state, 10)).toBe("phone");
    expect(state.conns.get(10)).toMatchObject({ player: { room: code, id: 1 } });
    expect(effects).toEqual([
      {
        do: "send",
        conn: 10,
        msg: { type: "joined", room: code, id: 1, name: "Ann", slot: 1, tok: p.token },
      },
      {
        do: "send",
        conn: SCREEN,
        msg: { type: "players", list: [{ id: 1, name: "Ann", slot: 1, st: "connected" }] },
      },
    ]);
  });

  it("throws when fewer than 16 random bytes are passed", () => {
    const { state, code } = lobbyWithRoom();
    expect(() => join(state, 10, code, "Ann", 0, new Uint8Array(15))).toThrow(RangeError);
  });
});

describe("join: Slots", () => {
  // Feature: lobby-sync, Property 9 (example test)
  it("gives Slots 1, 2, 3 in join order", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s = fillRoom(s0, code, 3);
    expect(theRoom(s, code).players.map((p) => p.slot)).toEqual([1, 2, 3]);
  });

  // Feature: lobby-sync, Property 9 (example test)
  it("gives the lowest free Slot after a Player in the middle is gone", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 3);
    const room = theRoom(s1, code);
    const s2 = withRoom(s1, { ...room, players: room.players.filter((p) => p.slot !== 2) });

    const { state: s3 } = join(s2, 50, code, "New", 0, bytes(60));
    const joined = theRoom(s3, code).players.find((p) => p.name === "New")!;
    expect(joined.slot).toBe(2);
    expect(theRoom(s3, code).players.map((p) => p.slot)).toEqual([1, 2, 3]);

    const { state: s4 } = join(s3, 51, code, "Newer", 0, bytes(61));
    expect(theRoom(s4, code).players.find((p) => p.name === "Newer")!.slot).toBe(4);
  });

  // Feature: lobby-sync, Property 9 (example test)
  it("counts the Slot of a dropped Player as taken", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const room = theRoom(s1, code);
    const s2 = withRoom(s1, {
      ...room,
      players: room.players.map((p) => (p.slot === 1 ? { ...p, link: { st: "dropped" as const, since: 3 } } : p)),
    });

    const { state } = join(s2, 50, code, "New", 10, bytes(60));
    expect(theRoom(state, code).players.find((p) => p.name === "New")!.slot).toBe(3);
  });

  // Feature: lobby-sync, Property 9 (example test)
  it("fills all 8 Slots, then keeps the players effect sorted by Slot", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, MAX_PLAYERS - 1);
    const room = theRoom(s1, code);
    const s2 = withRoom(s1, { ...room, players: room.players.filter((p) => p.slot !== 4) });

    const { state, effects } = join(s2, 50, code, "Last", 0, bytes(60));
    const slots = theRoom(state, code).players.map((p) => p.slot);
    expect(slots).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const players = effects[1];
    expect(players?.do === "send" && players.msg.type === "players" && players.msg.list.map((e) => e.slot)).toEqual(slots);
  });
});

describe("join: rejection reasons", () => {
  // Each test also checks Property 10 (join case): rooms, screenTokens and
  // rejoinTokens are the same objects, and no token is in the effects.
  function expectNothingChanged(before: LobbyState, result: Result, conn: number, reason: string): void {
    expect(result.effects).toEqual([{ do: "send", conn, msg: { type: "reject", r: reason } }]);
    expect(hasToken(result.effects)).toBe(false);
    expect(result.state.rooms).toBe(before.rooms);
    expect(result.state.screenTokens).toBe(before.screenTokens);
    expect(result.state.rejoinTokens).toBe(before.rejoinTokens);
    expect(result.state.nextPlayerId).toBe(before.nextPlayerId);
    expect(connKind(result.state, conn)).toBe("phone");
    expect(result.state.conns.get(conn)).toMatchObject({ player: null });
  }

  // Feature: lobby-sync, Property 10 (example test)
  it("too-many-tries: the 11th try within 60 s is rejected", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = exhaustJoinTries(s0, 10);
    const r = join(s1, 10, code, "Ann", 59_999, bytes(2));
    expectNothingChanged(s1, r, 10, "too-many-tries");
    expect(theRoom(r.state, code).players).toEqual([]);
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("no-such-room: the code is not in use", () => {
    const { state: s0 } = lobbyWithRoom();
    const r = join(s0, 10, "ZZZZ", "Ann", 0, bytes(2));
    expectNothingChanged(s0, r, 10, "no-such-room");
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("room-locked: the Room is locked", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = withRoom(s0, { ...theRoom(s0, code), state: "locked" });
    const r = join(s1, 10, code, "Ann", 0, bytes(2));
    expectNothingChanged(s1, r, 10, "room-locked");
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("room-full: the Room has 8 Players, dropped ones included", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, MAX_PLAYERS);
    const room = theRoom(s1, code);
    const s2 = withRoom(s1, {
      ...room,
      players: room.players.map((p) => (p.slot === 8 ? { ...p, link: { st: "dropped" as const, since: 1 } } : p)),
    });
    const r = join(s2, 10, code, "Extra", 2, bytes(2));
    expectNothingChanged(s2, r, 10, "room-full");
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("bad-name: whitespace-only, control character and too long names", () => {
    const { state: s0, code } = lobbyWithRoom();
    for (const name of ["   ", "a\tb", "x".repeat(17)]) {
      const r = join(s0, 10, code, name, 0, bytes(2));
      expectNothingChanged(s0, r, 10, "bad-name");
    }
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("name-taken: same name ignoring case, also for a dropped Player", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2); // P1, P2
    const r1 = join(s1, 10, code, "p1", 0, bytes(2));
    expectNothingChanged(s1, r1, 10, "name-taken");

    const room = theRoom(s1, code);
    const s2 = withRoom(s1, {
      ...room,
      players: room.players.map((p) => (p.slot === 2 ? { ...p, link: { st: "dropped" as const, since: 1 } } : p)),
    });
    const r2 = join(s2, 11, code, " P2 ", 2, bytes(3));
    expectNothingChanged(s2, r2, 11, "name-taken");
  });

  it("marks a rejected connection as a phone and counts the try", () => {
    const { state: s0, code } = lobbyWithRoom();
    const r1 = join(s0, 10, "ZZZZ", "Ann", 7, bytes(2));
    expect(r1.state.conns.get(10)).toEqual({ kind: "phone", player: null, joinTries: [7] });
    // A later valid try on the same connection works and is counted as well.
    const r2 = join(r1.state, 10, code, "Ann", 8, bytes(3));
    expect(r2.state.conns.get(10)).toMatchObject({ player: { room: code, id: 1 }, joinTries: [7, 8] });
  });

  it("ignores a join from a screen connection and from an already joined phone", () => {
    const { state: s0, code } = lobbyWithRoom();
    const fromScreen = join(s0, SCREEN, code, "Ann", 0, bytes(2));
    expect(fromScreen.state).toBe(s0);
    expect(fromScreen.effects).toEqual([]);

    const s1 = join(s0, 10, code, "Ann", 0, bytes(3)).state;
    const again = join(s1, 10, code, "Bob", 0, bytes(4));
    expect(again.state).toBe(s1);
    expect(again.effects).toEqual([]);
  });
});

describe("join: rejection order", () => {
  /** A locked, full Room, so every Room condition holds at once. */
  function lockedFullRoom(): { state: LobbyState; code: string } {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, MAX_PLAYERS);
    return { state: withRoom(s1, { ...theRoom(s1, code), state: "locked" }), code };
  }

  // Feature: lobby-sync, Property 11 (example test)
  it("too-many-tries comes before no-such-room and everything after it", () => {
    const { state: s0 } = lockedFullRoom();
    const s1 = exhaustJoinTries(s0, 10);
    const code = [...s1.rooms.keys()][0]!;
    // Unknown code and bad name: still too-many-tries.
    expect(rejectOf(join(s1, 10, "QQQQ", "   ", 1, bytes(2)))).toBe("too-many-tries");
    // Locked, full, taken name: still too-many-tries.
    expect(rejectOf(join(s1, 10, code, "P1", 2, bytes(3)))).toBe("too-many-tries");
  });

  // Feature: lobby-sync, Property 11 (example test)
  it("no-such-room comes before room-locked, room-full, bad-name and name-taken", () => {
    const { state } = lockedFullRoom();
    expect(rejectOf(join(state, 10, "QQQQ", "   ", 0, bytes(2)))).toBe("no-such-room");
    expect(rejectOf(join(state, 10, "QQQQ", "P1", 1, bytes(3)))).toBe("no-such-room");
  });

  // Feature: lobby-sync, Property 11 (example test)
  it("room-locked comes before room-full, bad-name and name-taken", () => {
    const { state, code } = lockedFullRoom();
    expect(rejectOf(join(state, 10, code, "   ", 0, bytes(2)))).toBe("room-locked");
    expect(rejectOf(join(state, 10, code, "P1", 1, bytes(3)))).toBe("room-locked");
  });

  // Feature: lobby-sync, Property 11 (example test)
  it("room-full comes before bad-name and name-taken", () => {
    const { state: s0, code } = lobbyWithRoom();
    const state = fillRoom(s0, code, MAX_PLAYERS);
    expect(rejectOf(join(state, 10, code, "   ", 0, bytes(2)))).toBe("room-full");
    expect(rejectOf(join(state, 10, code, "P1", 1, bytes(3)))).toBe("room-full");
  });

  // Feature: lobby-sync, Property 11 (example test)
  it("bad-name comes before name-taken", () => {
    // A bad name can never equal a stored key, so the two reasons cannot hold
    // together for one name. Check that a near-duplicate with a control
    // character gives bad-name, and the plain duplicate gives name-taken.
    const { state: s0, code } = lobbyWithRoom();
    const state = fillRoom(s0, code, 1); // P1
    expect(rejectOf(join(state, 10, code, "P1\u0007", 0, bytes(2)))).toBe("bad-name");
    expect(rejectOf(join(state, 11, code, "P1", 0, bytes(3)))).toBe("name-taken");
  });

  // Feature: lobby-sync, Property 11 (example test)
  it("a request with no failing condition is accepted", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, MAX_PLAYERS - 1);
    const r = join(s1, 10, code, "Last", 0, bytes(2));
    expect(rejectOf(r)).toBeNull();
    expect(theRoom(r.state, code).players).toHaveLength(MAX_PLAYERS);
  });
});

describe("join: Room_Code case", () => {
  // Feature: lobby-sync, Property 12 (example test)
  it("treats lower-case and mixed-case codes as the stored code", () => {
    const { state: s0, code } = lobbyWithRoom();
    const variants = [code.toLowerCase(), code[0]!.toLowerCase() + code.slice(1), code.slice(0, 2) + code.slice(2).toLowerCase()];
    let s = s0;
    variants.forEach((variant, i) => {
      const r = join(s, 10 + i, variant, `Ann${i}`, 0, bytes(10 + i));
      expect(rejectOf(r)).toBeNull();
      const first = r.effects[0];
      expect(first?.do === "send" && first.msg.type === "joined" && first.msg.room).toBe(code);
      s = r.state;
    });
    expect(s.rooms.size).toBe(1);
    expect(theRoom(s, code).players).toHaveLength(3);
    expect([...s.rejoinTokens.values()].every((v) => v.room === code)).toBe(true);
  });

  // Feature: lobby-sync, Property 12 (example test)
  it("applies the Room checks of the stored code to a lower-case variant", () => {
    const { state: s0, code } = lobbyWithRoom();
    const locked = withRoom(s0, { ...theRoom(s0, code), state: "locked" });
    expect(rejectOf(join(locked, 10, code.toLowerCase(), "Ann", 0, bytes(2)))).toBe("room-locked");

    const full = fillRoom(s0, code, MAX_PLAYERS);
    expect(rejectOf(join(full, 10, code.toLowerCase(), "Ann", 0, bytes(2)))).toBe("room-full");
  });
});

// --- lock, unlock, kick and leave ----------------------------------------

/** The Player in `slot` of the Room `code`. */
function playerInSlot(s: LobbyState, code: string, slot: number) {
  return theRoom(s, code).players.find((p) => p.slot === slot)!;
}

/** Same lobby, but the Player in `slot` is dropped (the lobby has no `drop` yet). */
function withDroppedPlayer(s: LobbyState, code: string, slot: number, since = 3): LobbyState {
  const room = theRoom(s, code);
  return withRoom(s, {
    ...room,
    players: room.players.map((p) => (p.slot === slot ? { ...p, link: { st: "dropped" as const, since } } : p)),
  });
}

describe("lock and unlock", () => {
  // Feature: lobby-sync, Property 16 (example test)
  it("lock locks the Room, keeps the Players and sends no effects", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const before = theRoom(s1, code);
    const { state, effects } = lock(s1, SCREEN);
    expect(effects).toEqual([]);
    expect(theRoom(state, code).state).toBe("locked");
    expect(theRoom(state, code).players).toBe(before.players);
    expect(state.rejoinTokens).toBe(s1.rejoinTokens);
  });

  // Feature: lobby-sync, Property 16 (example test)
  it("lock is idempotent", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = lock(fillRoom(s0, code, 2), SCREEN).state;
    const again = lock(s1, SCREEN);
    expect(again.state).toBe(s1);
    expect(again.effects).toEqual([]);
  });

  // Feature: lobby-sync, Property 16 (example test)
  it("unlock opens a locked Room, keeps the Players, and is idempotent", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = lock(fillRoom(s0, code, 2), SCREEN).state;
    const s2 = unlock(s1, SCREEN).state;
    expect(theRoom(s2, code).state).toBe("open");
    expect(theRoom(s2, code).players).toBe(theRoom(s1, code).players);

    const again = unlock(s2, SCREEN);
    expect(again.state).toBe(s2);
    expect(again.effects).toEqual([]);
  });

  // Feature: lobby-sync, Property 16 (example test)
  it("unlock on an open Room changes nothing", () => {
    const { state: s0 } = lobbyWithRoom();
    expect(unlock(s0, SCREEN).state).toBe(s0);
  });

  // Feature: lobby-sync, Property 16 (example test)
  it("a join into a locked Room gets room-locked; after unlock it succeeds", () => {
    const { state: s0, code } = lobbyWithRoom();
    const locked = lock(s0, SCREEN).state;
    const refused = join(locked, 10, code, "Ann", 0, bytes(2));
    expect(rejectOf(refused)).toBe("room-locked");
    expect(theRoom(refused.state, code).players).toEqual([]);

    const opened = unlock(refused.state, SCREEN).state;
    const accepted = join(opened, 10, code, "Ann", 1, bytes(3));
    expect(rejectOf(accepted)).toBeNull();
    expect(theRoom(accepted.state, code).players.map((p) => p.name)).toEqual(["Ann"]);
  });

  it("ignores lock and unlock from a phone or an unknown connection", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1); // connection 100 is a phone
    expect(lock(s1, 100)).toEqual({ state: s1, effects: [] });
    expect(lock(s1, 999)).toEqual({ state: s1, effects: [] });
    expect(unlock(s1, 100).state).toBe(s1);
    expect(theRoom(s1, code).state).toBe("open");
  });
});

describe("kick", () => {
  // Feature: lobby-sync, Property 15 (example test)
  it("kicks a connected Player: token cancelled, Slot and name freed, kicked + close + players", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 3); // P1..P3 on connections 100..102
    const target = playerInSlot(s1, code, 2);
    expect(s1.rejoinTokens.has(target.token)).toBe(true);

    const { state, effects } = kick(s1, SCREEN, target.id);

    expect(state.rejoinTokens.has(target.token)).toBe(false);
    expect(state.rejoinTokens.size).toBe(2);
    expect(theRoom(state, code).players.map((p) => p.name)).toEqual(["P1", "P3"]);
    expect(effects).toEqual([
      { do: "send", conn: 101, msg: { type: "notice", n: "kicked" } },
      { do: "close", conn: 101 },
      {
        do: "send",
        conn: SCREEN,
        msg: {
          type: "players",
          list: [
            { id: 1, name: "P1", slot: 1, st: "connected" },
            { id: 3, name: "P3", slot: 3, st: "connected" },
          ],
        },
      },
    ]);
  });

  // Feature: lobby-sync, Property 15 (example test)
  it("unlinks the kicked connection in the same call, so a later close starts no Grace_Period", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const target = playerInSlot(s1, code, 1);
    const { state } = kick(s1, SCREEN, target.id);
    const rec = state.conns.get(100);
    expect(rec).toMatchObject({ kind: "phone", player: null });
    expect(connKind(state, 100)).toBe("phone");
  });

  // Feature: lobby-sync, Property 15 (example test)
  it("a new join can take the freed name and the lowest Slot", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 3);
    const target = playerInSlot(s1, code, 1);
    const s2 = kick(s1, SCREEN, target.id).state;

    const r = join(s2, 50, code, "p1", 10, bytes(77));
    expect(rejectOf(r)).toBeNull();
    const fresh = playerInSlot(r.state, code, 1);
    expect(fresh.name).toBe("p1");
    expect(fresh.id).not.toBe(target.id);
    expect(fresh.token).not.toBe(target.token);
    expect(r.state.rejoinTokens.get(target.token)).toBeUndefined();
    expect(theRoom(r.state, code).players.map((p) => p.slot)).toEqual([1, 2, 3]);
  });

  // Feature: lobby-sync, Property 15 (example test)
  it("kicks a dropped Player: token cancelled, Slot and name freed, only players is sent", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = withDroppedPlayer(fillRoom(s0, code, 3), code, 2);
    const target = playerInSlot(s1, code, 2);

    const { state, effects } = kick(s1, SCREEN, target.id);

    expect(state.rejoinTokens.has(target.token)).toBe(false);
    expect(theRoom(state, code).players.map((p) => p.slot)).toEqual([1, 3]);
    expect(effects).toEqual([
      {
        do: "send",
        conn: SCREEN,
        msg: {
          type: "players",
          list: [
            { id: 1, name: "P1", slot: 1, st: "connected" },
            { id: 3, name: "P3", slot: 3, st: "connected" },
          ],
        },
      },
    ]);

    const r = join(state, 50, code, "P2", 10, bytes(77));
    expect(rejectOf(r)).toBeNull();
    expect(playerInSlot(r.state, code, 2).name).toBe("P2");
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("kick of an unknown id gives notice no-such-player with the id and changes no state", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const result = kick(s1, SCREEN, 42);
    expect(result.effects).toEqual([
      { do: "send", conn: SCREEN, msg: { type: "notice", n: "no-such-player", id: 42 } },
    ]);
    expect(result.state).toBe(s1);
    expect(result.state.rooms).toBe(s1.rooms);
    expect(result.state.rejoinTokens).toBe(s1.rejoinTokens);
    expect(result.state.conns).toBe(s1.conns);
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("kick of an id that was already kicked gives no-such-player", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const s2 = kick(s1, SCREEN, 1).state;
    const again = kick(s2, SCREEN, 1);
    expect(again.state).toBe(s2);
    expect(again.effects).toEqual([
      { do: "send", conn: SCREEN, msg: { type: "notice", n: "no-such-player", id: 1 } },
    ]);
  });

  it("ignores a kick from a phone or an unknown connection", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    expect(kick(s1, 101, 1)).toEqual({ state: s1, effects: [] });
    expect(kick(s1, 999, 1)).toEqual({ state: s1, effects: [] });
    expect(theRoom(s1, code).players).toHaveLength(2);
  });
});

describe("leave", () => {
  // Feature: lobby-sync, Property 15 (example test)
  it("cancels the token, frees Slot and name, sends players and closes the connection", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 3);
    const leaver = playerInSlot(s1, code, 2); // connection 101

    const { state, effects } = leave(s1, 101);

    expect(state.rejoinTokens.has(leaver.token)).toBe(false);
    expect(theRoom(state, code).players.map((p) => p.name)).toEqual(["P1", "P3"]);
    expect(effects).toEqual([
      {
        do: "send",
        conn: SCREEN,
        msg: {
          type: "players",
          list: [
            { id: 1, name: "P1", slot: 1, st: "connected" },
            { id: 3, name: "P3", slot: 3, st: "connected" },
          ],
        },
      },
      { do: "close", conn: 101 },
    ]);
    expect(state.conns.get(101)).toMatchObject({ kind: "phone", player: null });
  });

  // Feature: lobby-sync, Property 15 (example test)
  it("a new join can take the name and the lowest Slot of the Player who left", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 3);
    const leaver = playerInSlot(s1, code, 2);
    const s2 = leave(s1, 101).state;

    const r = join(s2, 50, code, "P2", 10, bytes(77));
    expect(rejectOf(r)).toBeNull();
    const fresh = playerInSlot(r.state, code, 2);
    expect(fresh.name).toBe("P2");
    expect(fresh.token).not.toBe(leaver.token);
  });

  it("gives no reply and no state change for a connection with no Player", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    expect(leave(s1, 999)).toEqual({ state: s1, effects: [] });
    expect(leave(s1, SCREEN)).toEqual({ state: s1, effects: [] });
    const afterLeave = leave(s1, 100).state;
    expect(leave(afterLeave, 100)).toEqual({ state: afterLeave, effects: [] });
  });

  it("sends no players effect when the screen is not connected", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const s2 = withRoom(s1, { ...theRoom(s1, code), screen: { st: "dropped", since: 5 } });
    const { effects } = leave(s2, 100);
    expect(effects).toEqual([{ do: "close", conn: 100 }]);
  });
});

// --- drop and rejoin -----------------------------------------------------

function joinedOf(effects: readonly Effect[]) {
  const first = effects[0];
  return first?.do === "send" && first.msg.type === "joined" ? first.msg : null;
}

describe("drop", () => {
  it("makes a connected Player dropped since now and sends players to the screen", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2); // P1 on 100, P2 on 101
    const before = playerInSlot(s1, code, 2);

    const { state, effects } = drop(s1, 101, 40);

    const after = playerInSlot(state, code, 2);
    expect(after).toEqual({ ...before, link: { st: "dropped", since: 40 } });
    expect(playerInSlot(state, code, 1).link).toEqual({ st: "connected", conn: 100 });
    expect(state.rejoinTokens).toBe(s1.rejoinTokens);
    expect(state.conns.has(101)).toBe(false);
    expect(effects).toEqual([
      {
        do: "send",
        conn: SCREEN,
        msg: {
          type: "players",
          list: [
            { id: 1, name: "P1", slot: 1, st: "connected" },
            { id: 2, name: "P2", slot: 2, st: "dropped" },
          ],
        },
      },
    ]);
  });

  it("sends no players effect when the screen is not connected", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const s2 = withRoom(s1, { ...theRoom(s1, code), screen: { st: "dropped", since: 5 } });
    const { state, effects } = drop(s2, 100, 9);
    expect(effects).toEqual([]);
    expect(playerInSlot(state, code, 1).link).toEqual({ st: "dropped", since: 9 });
  });

  it("only forgets the record of a rejected phone and of a kicked or left Player", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = join(s0, 10, "ZZZZ", "Ann", 0, bytes(2)).state; // rejected, still a phone
    const r1 = drop(s1, 10, 5);
    expect(r1.effects).toEqual([]);
    expect(r1.state.conns.has(10)).toBe(false);
    expect(r1.state.rooms).toBe(s1.rooms);

    const s2 = fillRoom(s0, code, 2);
    const s3 = kick(s2, SCREEN, 1).state; // connection 100 is closed by the server
    const r2 = drop(s3, 100, 6);
    expect(r2.effects).toEqual([]);
    expect(r2.state.rooms).toBe(s3.rooms);
    expect(r2.state.conns.has(100)).toBe(false);

    const s4 = leave(s3, 101).state;
    const r3 = drop(s4, 101, 7);
    expect(r3.effects).toEqual([]);
    expect(r3.state.rooms).toBe(s4.rooms);
  });

  it("ignores unknown and screen connections", () => {
    const { state: s0 } = lobbyWithRoom();
    expect(drop(s0, 999, 1)).toEqual({ state: s0, effects: [] });
    expect(drop(s0, SCREEN, 1)).toEqual({ state: s0, effects: [] });
  });

  it("does not drop the new link when the closed connection was replaced", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = rejoin(s1, 200, code, tok, 10).state; // 100 is replaced
    const r = drop(s2, 100, 11);
    expect(r.effects).toEqual([]);
    expect(r.state.rooms).toBe(s2.rooms);
    expect(playerInSlot(r.state, code, 1).link).toEqual({ st: "connected", conn: 200 });
  });
});

describe("rejoin: accepted", () => {
  it("restores the same id, name, Slot and token on a new connection", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 3);
    const before = playerInSlot(s1, code, 2);
    const s2 = drop(s1, 101, 10).state;

    const { state, effects } = rejoin(s2, 300, code, before.token, 20);

    expect(playerInSlot(state, code, 2)).toEqual({ ...before, link: { st: "connected", conn: 300 } });
    expect(state.rejoinTokens).toBe(s2.rejoinTokens);
    expect(state.nextPlayerId).toBe(s2.nextPlayerId);
    expect(state.conns.get(300)).toEqual({
      kind: "phone",
      player: { room: code, id: before.id },
      joinTries: [],
    });
    expect(effects).toEqual([
      {
        do: "send",
        conn: 300,
        msg: { type: "joined", room: code, id: before.id, name: before.name, slot: before.slot, tok: before.token },
      },
      {
        do: "send",
        conn: SCREEN,
        msg: {
          type: "players",
          list: [
            { id: 1, name: "P1", slot: 1, st: "connected" },
            { id: 2, name: "P2", slot: 2, st: "connected" },
            { id: 3, name: "P3", slot: 3, st: "connected" },
          ],
        },
      },
    ]);
  });

  it("matches the Room_Code case-insensitively", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 1), 100, 1).state;
    const r = rejoin(s1, 300, code.toLowerCase(), playerInSlot(s1, code, 1).token, 2);
    expect(joinedOf(r.effects)?.room).toBe(code);
  });

  it("can be repeated: a second drop and rejoin restores the Player again", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = rejoin(drop(s1, 100, 10).state, 300, code, tok, 20).state;
    const s3 = rejoin(drop(s2, 300, 30).state, 301, code, tok, 40);
    expect(joinedOf(s3.effects)).toMatchObject({ id: 1, name: "P1", slot: 1, tok });
  });

  // Feature: lobby-sync, Property 16 (example test): rejoin half
  it("succeeds while the Room is locked, and a new join is still refused", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = lock(drop(s1, 100, 10).state, SCREEN).state;
    expect(theRoom(s2, code).state).toBe("locked");

    const r = rejoin(s2, 300, code, tok, 20);
    expect(joinedOf(r.effects)).toMatchObject({ id: 1, name: "P1", slot: 1, tok });
    expect(playerInSlot(r.state, code, 1).link).toEqual({ st: "connected", conn: 300 });
    expect(theRoom(r.state, code).state).toBe("locked");

    expect(rejectOf(join(r.state, 301, code, "New", 21, bytes(9)))).toBe("room-locked");
  });

  it("is not rate-limited and leaves the join list alone", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = drop(s1, 100, 1).state;
    const s3 = exhaustJoinTries(s2, 10); // connection 10 used all its join tries at time 0
    const tries = (s3.conns.get(10) as { joinTries: readonly number[] }).joinTries;

    const r = rejoin(s3, 10, code, tok, 2);
    expect(joinedOf(r.effects)).toMatchObject({ id: 1, tok });
    expect(r.state.conns.get(10)).toMatchObject({ player: { room: code, id: 1 }, joinTries: tries });
  });

  it("sends screen-away right after joined when the screen is away, and no players effect", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const tok = playerInSlot(s1, code, 1).token;
    const dropped = drop(s1, 100, 10).state;
    const s2 = withRoom(dropped, { ...theRoom(dropped, code), screen: { st: "dropped", since: 12 } });

    const { effects } = rejoin(s2, 300, code, tok, 20);
    expect(effects).toEqual([
      {
        do: "send",
        conn: 300,
        msg: { type: "joined", room: code, id: 1, name: "P1", slot: 1, tok },
      },
      { do: "send", conn: 300, msg: { type: "notice", n: "screen-away" } },
    ]);
  });

  it("sends no screen-away when the screen is connected", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 1), 100, 10).state;
    const { effects } = rejoin(s1, 300, code, playerInSlot(s1, code, 1).token, 20);
    expect(effects.some((e) => e.do === "send" && e.msg.type === "notice")).toBe(false);
  });

  it("marks a connection with no kind as a phone", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 1), 100, 10).state;
    expect(connKind(s1, 300)).toBe("none");
    const r = rejoin(s1, 300, code, playerInSlot(s1, code, 1).token, 20);
    expect(connKind(r.state, 300)).toBe("phone");
  });

  it("ignores a rejoin from a screen connection and from a phone already linked", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const tok = playerInSlot(s1, code, 1).token;
    expect(rejoin(s1, SCREEN, code, tok, 1)).toEqual({ state: s1, effects: [] });
    expect(rejoin(s1, 100, code, tok, 1)).toEqual({ state: s1, effects: [] });
  });
});

describe("rejoin: Grace_Period boundary", () => {
  it("accepts at graceMs - 1 and refuses at exactly graceMs", () => {
    const { state: base, code } = lobbyWithRoom();
    const s0 = { ...base, graceMs: 1000 };
    const s1 = drop(fillRoom(s0, code, 1), 100, 500).state;
    const tok = playerInSlot(s1, code, 1).token;

    const early = rejoin(s1, 300, code, tok, 1499);
    expect(joinedOf(early.effects)).toMatchObject({ id: 1, tok });

    const late = rejoin(s1, 301, code, tok, 1500);
    expect(rejectOf(late)).toBe("bad-token");
    expect(late.state.rooms).toBe(s1.rooms);
    expect(late.state.rejoinTokens).toBe(s1.rejoinTokens);
    expect(playerInSlot(late.state, code, 1).link).toEqual({ st: "dropped", since: 500 });
  });

  it("uses GRACE_MS (120 s) by default", () => {
    const { state: s0, code } = lobbyWithRoom();
    expect(s0.graceMs).toBe(GRACE_MS);
    const s1 = drop(fillRoom(s0, code, 1), 100, 1000).state;
    const tok = playerInSlot(s1, code, 1).token;
    expect(rejectOf(rejoin(s1, 300, code, tok, 1000 + GRACE_MS))).toBe("bad-token");
    expect(rejectOf(rejoin(s1, 300, code, tok, 1000 + GRACE_MS - 1))).toBeNull();
  });
});

describe("rejoin: replaced connection", () => {
  it("sends replaced + close to the open old connection and unlinks it", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const before = playerInSlot(s1, code, 1);

    const { state, effects } = rejoin(s1, 300, code, before.token, 50);

    expect(effects.map((e) => (e.do === "send" ? e.msg.type : "close"))).toEqual([
      "joined",
      "players",
      "notice",
      "close",
    ]);
    expect(effects.slice(2)).toEqual([
      { do: "send", conn: 100, msg: { type: "notice", n: "replaced" } },
      { do: "close", conn: 100 },
    ]);
    expect(playerInSlot(state, code, 1)).toEqual({ ...before, link: { st: "connected", conn: 300 } });
    expect(state.conns.get(100)).toMatchObject({ kind: "phone", player: null });
    // The server-initiated close reaches `drop` later: no Grace_Period starts.
    const closed = drop(state, 100, 51);
    expect(closed.effects).toEqual([]);
    expect(playerInSlot(closed.state, code, 1).link).toEqual({ st: "connected", conn: 300 });
  });

  it("sends nothing to an old connection that already dropped", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 1), 100, 5).state;
    const { effects } = rejoin(s1, 300, code, playerInSlot(s1, code, 1).token, 6);
    expect(effects.some((e) => e.do === "close")).toBe(false);
  });
});

describe("rejoin: bad-token", () => {
  function expectBadToken(before: LobbyState, result: Result, conn: number): void {
    expect(result.effects).toEqual([{ do: "send", conn, msg: { type: "reject", r: "bad-token" } }]);
    expect(hasToken(result.effects)).toBe(false);
    expect(result.state.rooms).toBe(before.rooms);
    expect(result.state.screenTokens).toBe(before.screenTokens);
    expect(result.state.rejoinTokens).toBe(before.rejoinTokens);
    expect(result.state.nextPlayerId).toBe(before.nextPlayerId);
    expect(connKind(result.state, conn)).toBe("phone");
    expect(result.state.conns.get(conn)).toMatchObject({ player: null });
  }

  // Feature: lobby-sync, Property 10 (example test)
  it("never-issued token gets bad-token and changes no state", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 1), 100, 1).state;
    const r = rejoin(s1, 300, code, "A".repeat(22), 2);
    expectBadToken(s1, r, 300);
    expect(playerInSlot(r.state, code, 1).link).toEqual({ st: "dropped", since: 1 });
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("a token of another Room gets bad-token and changes no state", () => {
    const { state: a, code: codeA } = lobbyWithRoom();
    const withB = createRoom(a, 2, 0, bytes(2)).state;
    const codeB = [...withB.rooms.keys()].find((c) => c !== codeA)!;
    const s1 = join(withB, 100, codeA, "Ann", 0, bytes(10)).state;
    const s2 = join(s1, 200, codeB, "Bob", 0, bytes(11)).state;
    const s3 = drop(drop(s2, 100, 1).state, 200, 1).state;
    const tokA = playerInSlot(s3, codeA, 1).token;
    const tokB = playerInSlot(s3, codeB, 1).token;

    expectBadToken(s3, rejoin(s3, 300, codeB, tokA, 2), 300);
    expectBadToken(s3, rejoin(s3, 301, codeA, tokB, 2), 301);
    // Each token still works in its own Room.
    expect(rejectOf(rejoin(s3, 302, codeA, tokA, 2))).toBeNull();
    expect(rejectOf(rejoin(s3, 303, codeB, tokB, 2))).toBeNull();
  });

  // Feature: lobby-sync, Property 10 (example test)
  it("an unknown Room_Code gets bad-token, not no-such-room", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 1), 100, 1).state;
    const tok = playerInSlot(s1, code, 1).token;
    expectBadToken(s1, rejoin(s1, 300, "ZZZZ", tok, 2), 300);
  });

  it("a kicked Player's token gets bad-token", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = kick(s1, SCREEN, 1).state;
    expectBadToken(s2, rejoin(s2, 300, code, tok, 5), 300);
  });

  it("the token of a Player kicked while dropped gets bad-token", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 2), 100, 1).state;
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = kick(s1, SCREEN, 1).state;
    expectBadToken(s2, rejoin(s2, 300, code, tok, 5), 300);
  });

  it("a Player who left has a cancelled token", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = leave(s1, 100).state;
    expectBadToken(s2, rejoin(s2, 300, code, tok, 5), 300);
  });

  it("keeps the join list of a rejected connection", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = join(s0, 10, "ZZZZ", "Ann", 7, bytes(2)).state;
    const r = rejoin(s1, 10, code, "A".repeat(22), 8);
    expect(r.state.conns.get(10)).toEqual({ kind: "phone", player: null, joinTries: [7] });
  });
});

// --- screen drop and rejoin ----------------------------------------------

describe("screenDrop", () => {
  it("marks the screen dropped since now and sends screen-away to connected Players only", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 3), 101, 5).state; // P2 is dropped
    const before = theRoom(s1, code);

    const { state, effects } = screenDrop(s1, SCREEN, 40);

    const after = theRoom(state, code);
    expect(after.screen).toEqual({ st: "dropped", since: 40 });
    expect(after).toEqual({ ...before, screen: { st: "dropped", since: 40 } });
    expect(state.screenTokens).toBe(s1.screenTokens);
    expect(state.rejoinTokens).toBe(s1.rejoinTokens);
    expect(state.conns.has(SCREEN)).toBe(false);
    expect(state.conns.get(100)).toBe(s1.conns.get(100));
    expect(effects).toEqual([
      { do: "send", conn: 100, msg: { type: "notice", n: "screen-away" } },
      { do: "send", conn: 102, msg: { type: "notice", n: "screen-away" } },
    ]);
  });

  it("keeps the Room open or locked, and sends no players effect", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = lock(fillRoom(s0, code, 1), SCREEN).state;
    const { state, effects } = screenDrop(s1, SCREEN, 9);
    expect(theRoom(state, code).state).toBe("locked");
    expect(effects.some((e) => e.do === "send" && e.msg.type === "players")).toBe(false);
  });

  it("sends nothing for a Room with no connected Players", () => {
    const { state: s0 } = lobbyWithRoom();
    const r = screenDrop(s0, SCREEN, 1);
    expect(r.effects).toEqual([]);
    expect([...r.state.rooms.values()][0]!.screen).toEqual({ st: "dropped", since: 1 });
  });

  it("only forgets the record of a screen rejected with server-full", () => {
    let s = emptyLobby();
    for (let i = 0; i < MAX_ROOMS; i++) s = createRoom(s, 1000 + i, 0, bytes(i + 1)).state;
    const full = createRoom(s, 5, 0, bytes(500)).state;
    expect(connKind(full, 5)).toBe("screen");
    const r = screenDrop(full, 5, 1);
    expect(r.effects).toEqual([]);
    expect(r.state.rooms).toBe(full.rooms);
    expect(connKind(r.state, 5)).toBe("none");
  });

  it("starts no Grace_Period for a replaced screen connection", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const s2 = screenRejoin(s1, 2, theRoom(s1, code).screenToken, 10, bytes(3)).state; // SCREEN is replaced
    const r = screenDrop(s2, SCREEN, 11);
    expect(r.effects).toEqual([]);
    expect(r.state.rooms).toBe(s2.rooms);
    expect(theRoom(r.state, code).screen).toEqual({ st: "connected", conn: 2 });
    expect(connKind(r.state, SCREEN)).toBe("none");
  });

  it("ignores phone, unknown and already forgotten connections", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    expect(screenDrop(s1, 100, 1)).toEqual({ state: s1, effects: [] });
    expect(screenDrop(s1, 999, 1)).toEqual({ state: s1, effects: [] });
    const once = screenDrop(s1, SCREEN, 1).state;
    expect(screenDrop(once, SCREEN, 2)).toEqual({ state: once, effects: [] });
  });
});

describe("screenRejoin: valid token", () => {
  it("links the new connection, sends room + current players, then screen-back to connected Players", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = lock(fillRoom(s0, code, 3), SCREEN).state;
    const tok = theRoom(s1, code).screenToken;
    const s2 = screenDrop(s1, SCREEN, 10).state;
    // While the screen is away, P2 drops and P3 leaves: the list must be current.
    const s3 = leave(drop(s2, 101, 20).state, 102).state;

    const { state, effects } = screenRejoin(s3, 2, tok, 30, bytes(9));

    expect(theRoom(state, code)).toEqual({ ...theRoom(s3, code), screen: { st: "connected", conn: 2 } });
    expect(theRoom(state, code).state).toBe("locked");
    expect(state.conns.get(2)).toEqual({ kind: "screen", room: code });
    expect(state.screenTokens).toBe(s3.screenTokens);
    expect(state.rejoinTokens).toBe(s3.rejoinTokens);
    expect(state.rooms.size).toBe(1);
    expect(effects).toEqual([
      { do: "send", conn: 2, msg: { type: "room", room: code, tok } },
      {
        do: "send",
        conn: 2,
        msg: {
          type: "players",
          list: [
            { id: 1, name: "P1", slot: 1, st: "connected" },
            { id: 2, name: "P2", slot: 2, st: "dropped" },
          ],
        },
      },
      { do: "send", conn: 100, msg: { type: "notice", n: "screen-back" } },
    ]);
  });

  it("accepts at graceMs - 1 after the drop", () => {
    const { state: base, code } = lobbyWithRoom();
    const s0 = { ...base, graceMs: 1000 };
    const tok = theRoom(s0, code).screenToken;
    const s1 = screenDrop(s0, SCREEN, 500).state;
    const r = screenRejoin(s1, 2, tok, 1499, bytes(9));
    expect(theRoom(r.state, code).screen).toEqual({ st: "connected", conn: 2 });
    expect(r.effects[0]).toEqual({ do: "send", conn: 2, msg: { type: "room", room: code, tok } });
  });

  it("lets Players that rejoin during the away time send screen-away, then get screen-back", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 1), 100, 5).state;
    const tok = playerInSlot(s1, code, 1).token;
    const s2 = screenDrop(s1, SCREEN, 10).state;

    // Feature: lobby-sync, Requirement 11.14: screen-away right after joined
    const phone = rejoin(s2, 300, code, tok, 20);
    expect(phone.effects).toEqual([
      { do: "send", conn: 300, msg: { type: "joined", room: code, id: 1, name: "P1", slot: 1, tok } },
      { do: "send", conn: 300, msg: { type: "notice", n: "screen-away" } },
    ]);

    const back = screenRejoin(phone.state, 2, theRoom(phone.state, code).screenToken, 30, bytes(9));
    expect(back.effects.slice(2)).toEqual([
      { do: "send", conn: 300, msg: { type: "notice", n: "screen-back" } },
    ]);
  });

  it("is idempotent for a connection that is already the Room's screen", () => {
    const { state: s0, code } = lobbyWithRoom();
    const tok = theRoom(s0, code).screenToken;
    expect(screenRejoin(s0, SCREEN, tok, 1, bytes(9))).toEqual({ state: s0, effects: [] });
  });

  it("ignores a phone connection and a screen linked to another Room", () => {
    const { state: a, code: codeA } = lobbyWithRoom();
    const s1 = fillRoom(createRoom(a, 2, 0, bytes(2)).state, codeA, 1);
    const codeB = [...s1.rooms.keys()].find((c) => c !== codeA)!;
    const tokA = theRoom(s1, codeA).screenToken;

    expect(screenRejoin(s1, 100, tokA, 1, bytes(9))).toEqual({ state: s1, effects: [] });
    expect(screenRejoin(s1, 2, tokA, 1, bytes(9))).toEqual({ state: s1, effects: [] });
    expect(theRoom(s1, codeB).screen).toEqual({ st: "connected", conn: 2 });
  });
});

describe("screenRejoin: replaced connection", () => {
  it("sends replaced + close to the open old screen and no away/back notices", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    const tok = theRoom(s1, code).screenToken;

    const { state, effects } = screenRejoin(s1, 2, tok, 50, bytes(9));

    expect(effects.map((e) => (e.do === "send" ? e.msg.type : "close"))).toEqual([
      "room",
      "players",
      "notice",
      "close",
    ]);
    expect(effects[0]).toEqual({ do: "send", conn: 2, msg: { type: "room", room: code, tok } });
    expect(effects.slice(2)).toEqual([
      { do: "send", conn: SCREEN, msg: { type: "notice", n: "replaced" } },
      { do: "close", conn: SCREEN },
    ]);
    expect(effects.some((e) => e.do === "send" && e.conn >= 100)).toBe(false);
    expect(theRoom(state, code).screen).toEqual({ st: "connected", conn: 2 });
    expect(state.conns.get(SCREEN)).toEqual({ kind: "screen", room: null });
    expect(state.conns.get(2)).toEqual({ kind: "screen", room: code });
    // The server-initiated close reaches `screenDrop` later: no Grace_Period starts.
    const closed = screenDrop(state, SCREEN, 51);
    expect(closed.effects).toEqual([]);
    expect(theRoom(closed.state, code).screen).toEqual({ st: "connected", conn: 2 });
  });
});

describe("screenRejoin: expired or unknown token", () => {
  it("deletes the expired Room, closes its Players and creates a new Room at exactly graceMs", () => {
    const { state: base, code } = lobbyWithRoom();
    const s0 = { ...base, graceMs: 1000 };
    const s1 = drop(fillRoom(s0, code, 3), 101, 100).state; // P2 dropped
    const oldTok = theRoom(s1, code).screenToken;
    const playerTok = playerInSlot(s1, code, 1).token;
    const s2 = screenDrop(s1, SCREEN, 500).state;

    const { state, effects } = screenRejoin(s2, 2, oldTok, 1500, bytes(7));

    expect(state.rooms.has(code)).toBe(false);
    expect(state.screenTokens.has(oldTok)).toBe(false);
    expect(state.rejoinTokens.size).toBe(0);
    expect(state.rooms.size).toBe(1);
    const created = [...state.rooms.values()][0]!;
    expect(created.screen).toEqual({ st: "connected", conn: 2 });
    expect(created.players).toEqual([]);
    expect(created.screenToken).not.toBe(oldTok);
    expect(state.conns.get(2)).toEqual({ kind: "screen", room: created.code });
    expect(state.conns.get(100)).toMatchObject({ kind: "phone", player: null });

    expect(effects).toEqual([
      { do: "send", conn: 100, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 100 },
      { do: "send", conn: 102, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 102 },
      { do: "send", conn: 2, msg: { type: "room", room: created.code, tok: created.screenToken } },
      { do: "send", conn: 2, msg: { type: "players", list: [] } },
    ]);

    // The old Rejoin_Tokens and the old Screen_Token are cancelled.
    expect(rejectOf(rejoin(state, 300, code, playerTok, 1501))).toBe("bad-token");
    const again = screenRejoin(state, 3, oldTok, 1502, bytes(8));
    expect(theRoom(again.state, created.code)).toBe(created);
    expect(again.state.rooms.size).toBe(2);
    // The closed connections reach `drop` later: no Grace_Period starts.
    expect(drop(state, 100, 1501).effects).toEqual([]);
  });

  it("frees a Room slot first, so a new Room is made even at MAX_ROOMS", () => {
    const { state: s0, code } = lobbyWithRoom();
    let s = s0;
    for (let i = 1; i < MAX_ROOMS; i++) s = createRoom(s, 1000 + i, 0, bytes(i + 10)).state;
    expect(s.rooms.size).toBe(MAX_ROOMS);
    const tok = theRoom(s, code).screenToken;
    const away = screenDrop(s, SCREEN, 0).state;

    const r = screenRejoin(away, 2, tok, GRACE_MS, bytes(99));
    expect(r.state.rooms.size).toBe(MAX_ROOMS);
    expect(r.state.rooms.has(code)).toBe(false);
    const last = r.effects[r.effects.length - 1];
    expect(last).toMatchObject({ do: "send", conn: 2, msg: { type: "players", list: [] } });
  });

  it("creates a new Room for an unknown token and deletes nothing", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = screenDrop(fillRoom(s0, code, 1), SCREEN, 5).state;

    const { state, effects } = screenRejoin(s1, 2, "A".repeat(22), 6, bytes(7));

    expect(state.rooms.size).toBe(2);
    expect(theRoom(state, code)).toBe(theRoom(s1, code));
    const created = [...state.rooms.values()].find((r) => r.code !== code)!;
    expect(effects).toEqual([
      { do: "send", conn: 2, msg: { type: "room", room: created.code, tok: created.screenToken } },
      { do: "send", conn: 2, msg: { type: "players", list: [] } },
    ]);
  });

  it("rejects with server-full for an unknown token at MAX_ROOMS", () => {
    let s = emptyLobby();
    for (let i = 0; i < MAX_ROOMS; i++) s = createRoom(s, 1000 + i, 0, bytes(i + 1)).state;
    const r = screenRejoin(s, 2, "A".repeat(22), 1, bytes(500));
    expect(r.effects).toEqual([{ do: "send", conn: 2, msg: { type: "reject", r: "server-full" } }]);
    expect(r.state.rooms).toBe(s.rooms);
    expect(r.state.screenTokens).toBe(s.screenTokens);
  });

  it("throws RangeError on the fallback path with too few random bytes", () => {
    expect(() => screenRejoin(emptyLobby(), 2, "A".repeat(22), 1, new Uint8Array(3))).toThrow(RangeError);
  });
});

// --- closeRoom -------------------------------------------------------------

/**
 * Room A (screen 1, Players P1..P3 on connections 100..102) and Room B
 * (screen 2, Player Bob on connection 200).
 */
function twoRooms(): { state: LobbyState; codeA: string; codeB: string; tokA: string; tokB: string } {
  const { state: a, code: codeA } = lobbyWithRoom();
  const withB = createRoom(a, 2, 0, bytes(2)).state;
  const codeB = [...withB.rooms.keys()].find((c) => c !== codeA)!;
  const state = join(fillRoom(withB, codeA, 3), 200, codeB, "Bob", 0, bytes(50)).state;
  return {
    state,
    codeA,
    codeB,
    tokA: theRoom(state, codeA).screenToken,
    tokB: theRoom(state, codeB).screenToken,
  };
}

describe("closeRoom", () => {
  // Feature: lobby-sync, Property 17 (example test)
  it("deletes only the Room of the token, tells its Players, and creates a new Room for the sender", () => {
    const { state: s0, codeA, codeB, tokA, tokB } = twoRooms();
    const roomB = theRoom(s0, codeB);
    const oldPlayerToks = theRoom(s0, codeA).players.map((p) => p.token);
    const bobTok = roomB.players[0]!.token;

    const { state, effects } = closeRoom(s0, SCREEN, tokA, 50, bytes(3));

    expect(state.screenTokens.has(tokA)).toBe(false);
    for (const t of oldPlayerToks) expect(state.rejoinTokens.has(t)).toBe(false);
    expect(state.rooms.size).toBe(2);
    expect(state.rooms.get(codeB)).toBe(roomB);
    expect(state.screenTokens.get(tokB)).toBe(codeB);
    expect(state.rejoinTokens.get(bobTok)).toEqual({ room: codeB, id: roomB.players[0]!.id });

    const created = [...state.rooms.values()].find((r) => r.code !== codeB)!;
    expect(created.code).not.toBe(codeA);
    expect(created.screen).toEqual({ st: "connected", conn: SCREEN });
    expect(created.players).toEqual([]);
    expect(created.screenToken).not.toBe(tokA);
    expect(state.conns.get(SCREEN)).toEqual({ kind: "screen", room: created.code });
    for (const c of [100, 101, 102]) expect(state.conns.get(c)).toMatchObject({ kind: "phone", player: null });

    expect(effects).toEqual([
      { do: "send", conn: 100, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 100 },
      { do: "send", conn: 101, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 101 },
      { do: "send", conn: 102, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 102 },
      { do: "send", conn: SCREEN, msg: { type: "room", room: created.code, tok: created.screenToken } },
      { do: "send", conn: SCREEN, msg: { type: "players", list: [] } },
    ]);
  });

  // Feature: lobby-sync, Property 17 (example test)
  it("cancels the old tokens and frees the old Room_Code and the Room place", () => {
    const { state: s0, codeA, tokA } = twoRooms();
    const playerTok = playerInSlot(s0, codeA, 1).token;
    const { state } = closeRoom(s0, SCREEN, tokA, 50, bytes(3));

    expect(rejectOf(rejoin(state, 300, codeA, playerTok, 51))).toBe("bad-token");
    expect(rejectOf(join(state, 301, codeA, "Zed", 51, bytes(4)))).toBe("no-such-room");
    // The old Screen_Token is unknown now: a screen rejoin with it makes a new Room.
    const again = screenRejoin(state, 3, tokA, 52, bytes(5));
    expect(again.state.rooms.size).toBe(3);
    // The closed connections reach `drop` later: no Grace_Period starts.
    expect(drop(state, 100, 51).effects).toEqual([]);
  });

  // Feature: lobby-sync, Property 17 (example test): close-room from a duplicated tab
  it("closes the Room from a duplicated tab: the original screen gets room-closed + close", () => {
    const { state: s0, codeA, codeB, tokA } = twoRooms();
    const roomB = theRoom(s0, codeB);
    const DUPLICATE = 3; // a new connection that copied sessionStorage, linked to no Room

    const { state, effects } = closeRoom(s0, DUPLICATE, tokA, 50, bytes(3));

    const created = [...state.rooms.values()].find((r) => r.code !== codeB)!;
    expect(state.rooms.size).toBe(2);
    expect(state.rooms.get(codeB)).toBe(roomB);
    expect(state.rooms.has(codeA)).toBe(false);
    expect(created.screen).toEqual({ st: "connected", conn: DUPLICATE });
    expect(state.conns.get(DUPLICATE)).toEqual({ kind: "screen", room: created.code });
    expect(state.conns.get(SCREEN)).toEqual({ kind: "screen", room: null });

    expect(effects.slice(0, 6).every((e) => e.conn >= 100 && e.conn <= 102)).toBe(true);
    expect(effects.slice(6)).toEqual([
      { do: "send", conn: SCREEN, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: SCREEN },
      { do: "send", conn: DUPLICATE, msg: { type: "room", room: created.code, tok: created.screenToken } },
      { do: "send", conn: DUPLICATE, msg: { type: "players", list: [] } },
    ]);

    // The original tab's socket closes later: no Grace_Period, no change.
    const closed = screenDrop(state, SCREEN, 51);
    expect(closed.effects).toEqual([]);
    expect(closed.state.rooms).toBe(state.rooms);
    expect(theRoom(closed.state, created.code).screen).toEqual({ st: "connected", conn: DUPLICATE });
  });

  // Feature: lobby-sync, Property 17 (example test)
  it("sends no notice to a screen that is already away", () => {
    const { state: base, tokA } = twoRooms();
    const s0 = screenDrop(base, SCREEN, 10).state;
    const { effects } = closeRoom(s0, 3, tokA, 20, bytes(3));
    expect(effects.some((e) => e.conn === SCREEN)).toBe(false);
    expect(effects.filter((e) => e.do === "close").map((e) => e.conn)).toEqual([100, 101, 102]);
    expect(effects[effects.length - 2]).toMatchObject({ do: "send", conn: 3, msg: { type: "room" } });
  });

  // Feature: lobby-sync, Property 17 (example test)
  it("with a token that matches no Room deletes nothing and creates a Room", () => {
    const { state: s0, codeA, codeB } = twoRooms();
    const { state, effects } = closeRoom(s0, 3, "A".repeat(22), 50, bytes(3));
    expect(state.rooms.size).toBe(3);
    expect(state.rooms.get(codeA)).toBe(theRoom(s0, codeA));
    expect(state.rooms.get(codeB)).toBe(theRoom(s0, codeB));
    expect(state.rejoinTokens).toBe(s0.rejoinTokens);
    const created = [...state.rooms.values()].find((r) => r.code !== codeA && r.code !== codeB)!;
    expect(effects).toEqual([
      { do: "send", conn: 3, msg: { type: "room", room: created.code, tok: created.screenToken } },
      { do: "send", conn: 3, msg: { type: "players", list: [] } },
    ]);
  });

  // Feature: lobby-sync, Property 17 (example test)
  it("at MAX_ROOMS the deleted Room frees a place for the new one; an unknown token gets server-full", () => {
    const { state: s0, code } = lobbyWithRoom();
    let s = s0;
    for (let i = 1; i < MAX_ROOMS; i++) s = createRoom(s, 1000 + i, 0, bytes(i + 10)).state;
    expect(s.rooms.size).toBe(MAX_ROOMS);

    const closed = closeRoom(s, SCREEN, theRoom(s, code).screenToken, 5, bytes(99));
    expect(closed.state.rooms.size).toBe(MAX_ROOMS);
    expect(closed.state.rooms.has(code)).toBe(false);
    expect(closed.effects[0]).toMatchObject({ do: "send", conn: SCREEN, msg: { type: "room" } });

    const full = closeRoom(s, 3, "A".repeat(22), 5, bytes(98));
    expect(full.effects).toEqual([{ do: "send", conn: 3, msg: { type: "reject", r: "server-full" } }]);
    expect(full.state.rooms).toBe(s.rooms);
    expect(full.state.screenTokens).toBe(s.screenTokens);
  });

  it("ignores a phone connection", () => {
    const { state: s0, tokA } = twoRooms();
    expect(closeRoom(s0, 100, tokA, 5, bytes(3))).toEqual({ state: s0, effects: [] });
  });

  it("throws RangeError with too few random bytes", () => {
    const { state: s0, tokA } = twoRooms();
    expect(() => closeRoom(s0, 3, tokA, 5, new Uint8Array(3))).toThrow(RangeError);
  });

  // Feature: lobby-sync, Property 10 (example test): dropped close-room case
  it("drops a request from a connection linked to a Room with another token and changes no state", () => {
    const { state: s0, tokA, tokB } = twoRooms();

    // Screen 2 is linked to Room B and sends the token of Room A.
    const foreign = closeRoom(s0, 2, tokA, 50, bytes(3));
    expect(foreign.effects).toEqual([]);
    expect(foreign.state).toBe(s0);
    expect(foreign.state.rooms).toBe(s0.rooms);
    expect(foreign.state.screenTokens).toBe(s0.screenTokens);
    expect(foreign.state.rejoinTokens).toBe(s0.rejoinTokens);

    // Screen 1 is linked to Room A and sends the token of Room B, or one that was never issued.
    for (const tok of [tokB, "A".repeat(22)]) {
      const r = closeRoom(s0, SCREEN, tok, 50, bytes(3));
      expect(r.effects).toEqual([]);
      expect(r.state).toBe(s0);
      expect(hasToken(r.effects)).toBe(false);
    }
  });
});

// --- tick ----------------------------------------------------------------

describe("tick: dropped Players", () => {
  function withGrace(s: LobbyState, graceMs: number): LobbyState {
    return { ...s, graceMs };
  }

  // Feature: lobby-sync, Property 14 (example test)
  it("removes a dropped Player at exactly graceMs and not one ms earlier", () => {
    const { state: base, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(withGrace(base, 1000), code, 3), 101, 500).state; // P2 dropped at 500
    const target = playerInSlot(s1, code, 2);

    const early = tick(s1, 1499);
    expect(early.state).toBe(s1);
    expect(early.effects).toEqual([]);

    const { state, effects } = tick(s1, 1500);
    expect(theRoom(state, code).players.map((p) => p.name)).toEqual(["P1", "P3"]);
    expect(state.rejoinTokens.has(target.token)).toBe(false);
    expect(state.rejoinTokens.size).toBe(2);
    expect(effects).toEqual([
      {
        do: "send",
        conn: SCREEN,
        msg: {
          type: "players",
          list: [
            { id: 1, name: "P1", slot: 1, st: "connected" },
            { id: 3, name: "P3", slot: 3, st: "connected" },
          ],
        },
      },
    ]);

    expect(rejectOf(rejoin(state, 300, code, target.token, 1500))).toBe("bad-token");
    const again = join(state, 50, code, "P2", 1500, bytes(77));
    expect(rejectOf(again)).toBeNull();
    expect(playerInSlot(again.state, code, 2).name).toBe("P2");
  });

  it("sends one players effect per Room, also when several Players expire", () => {
    const { state: base, code } = lobbyWithRoom();
    const s1 = fillRoom(withGrace(base, 1000), code, 4);
    const s2 = drop(drop(s1, 100, 10).state, 102, 20).state;

    const { state, effects } = tick(s2, 1020);
    expect(theRoom(state, code).players.map((p) => p.name)).toEqual(["P2", "P4"]);
    expect(effects).toHaveLength(1);
    expect(effects[0]).toMatchObject({ do: "send", conn: SCREEN, msg: { type: "players" } });
  });

  it("keeps connected Players and sends nothing when the screen is away", () => {
    const { state: base, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(withGrace(base, 1000), code, 2), 100, 10).state;
    const s2 = withRoom(s1, { ...theRoom(s1, code), screen: { st: "dropped", since: 900 } });

    const { state, effects } = tick(s2, 1010);
    expect(effects).toEqual([]);
    expect(theRoom(state, code).players.map((p) => p.name)).toEqual(["P2"]);
    expect(theRoom(state, code).screen).toEqual({ st: "dropped", since: 900 });
  });

  it("changes nothing when no Player or Room expired", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 2), 100, 10).state;
    const r = tick(s1, 10 + GRACE_MS - 1);
    expect(r.state).toBe(s1);
    expect(r.effects).toEqual([]);
    expect(tick(emptyLobby(), 5)).toEqual({ state: emptyLobby(), effects: [] });
  });
});

describe("tick: Rooms whose screen dropped", () => {
  // Feature: lobby-sync, Property 14 (example test)
  it("deletes the Room at exactly graceMs, closes connected Players and cancels every token", () => {
    const { state: base, code } = lobbyWithRoom();
    const s0 = { ...base, graceMs: 1000 };
    const s1 = drop(fillRoom(s0, code, 3), 101, 600).state; // P2 dropped, not expired at 1500
    const screenTok = theRoom(s1, code).screenToken;
    const playerToks = theRoom(s1, code).players.map((p) => p.token);
    const s2 = screenDrop(s1, SCREEN, 500).state;

    const early = tick(s2, 1499);
    expect(early.state).toBe(s2);
    expect(early.effects).toEqual([]);

    const { state, effects } = tick(s2, 1500);
    expect(state.rooms.size).toBe(0);
    expect(state.screenTokens.size).toBe(0);
    expect(state.rejoinTokens.size).toBe(0);
    expect(state.conns.get(100)).toMatchObject({ kind: "phone", player: null });
    expect(state.conns.get(102)).toMatchObject({ kind: "phone", player: null });
    expect(effects).toEqual([
      { do: "send", conn: 100, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 100 },
      { do: "send", conn: 102, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 102 },
    ]);

    // Tokens are cancelled, the Room_Code is free, the Room place is free.
    expect(rejectOf(rejoin(state, 300, code, playerToks[0]!, 1500))).toBe("bad-token");
    expect(rejectOf(join(state, 301, code, "Zed", 1500, bytes(4)))).toBe("no-such-room");
    expect(screenRejoin(state, 2, screenTok, 1500, bytes(5)).state.rooms.size).toBe(1);
    const reused = createRoom(state, 2, 1500, Uint8Array.from(bytes(1)));
    expect(reused.state.rooms.has(code)).toBe(true);
    // The closed connections reach `drop` later: no Grace_Period starts.
    expect(drop(state, 100, 1501).effects).toEqual([]);
  });

  it("keeps a Room with a connected screen however long it lives", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const r = tick(s1, 10 * GRACE_MS);
    expect(r.state).toBe(s1);
    expect(r.effects).toEqual([]);
  });

  it("deletes only the expired Room and counts it out of the Room limit", () => {
    const { state: s0, codeA, codeB } = twoRooms();
    const s1 = screenDrop(s0, SCREEN, 0).state;
    const s2 = screenDrop(s1, 2, GRACE_MS - 1000).state;

    const r = tick(s2, GRACE_MS);
    expect(r.state.rooms.has(codeA)).toBe(false);
    expect(r.state.rooms.get(codeB)).toBe(theRoom(s2, codeB));
    expect(r.state.rejoinTokens.size).toBe(1);
    expect(r.effects.filter((e) => e.do === "close").map((e) => e.conn)).toEqual([100, 101, 102]);
  });

  it("deletes a Room whose screen is away even when it also has expired Players, with no players effect", () => {
    const { state: base, code } = lobbyWithRoom();
    const s0 = { ...base, graceMs: 1000 };
    const s1 = drop(fillRoom(s0, code, 2), 100, 10).state;
    const s2 = screenDrop(s1, SCREEN, 20).state;
    const { state, effects } = tick(s2, 1020);
    expect(state.rooms.size).toBe(0);
    expect(effects).toEqual([
      { do: "send", conn: 101, msg: { type: "notice", n: "room-closed" } },
      { do: "close", conn: 101 },
    ]);
  });
});

// --- route queries ---------------------------------------------------------

describe("inputRoute", () => {
  it("routes a connected Player's input to the Room's screen with the Player_Id", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    expect(inputRoute(s1, 100)).toEqual({ ok: true, screen: SCREEN, from: 1 });
    expect(inputRoute(s1, 101)).toEqual({ ok: true, screen: SCREEN, from: 2 });
  });

  it("follows the screen to its new connection and the Player to its new connection", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const s2 = screenRejoin(s1, 2, theRoom(s1, code).screenToken, 5, bytes(9)).state;
    expect(inputRoute(s2, 100)).toEqual({ ok: true, screen: 2, from: 1 });

    const s3 = rejoin(s2, 300, code, playerInSlot(s2, code, 1).token, 6).state;
    expect(inputRoute(s3, 300)).toEqual({ ok: true, screen: 2, from: 1 });
    expect(inputRoute(s3, 100)).toEqual({ ok: false }); // replaced connection
  });

  // Feature: lobby-sync, Requirement 11.8
  it("fails while the screen is away", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = screenDrop(fillRoom(s0, code, 1), SCREEN, 5).state;
    expect(inputRoute(s1, 100)).toEqual({ ok: false });
  });

  it("fails for unlinked phones, screens and unknown connections", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = join(fillRoom(s0, code, 2), 10, "ZZZZ", "Ann", 0, bytes(2)).state; // 10: rejected phone
    expect(inputRoute(s1, 10)).toEqual({ ok: false });
    expect(inputRoute(s1, SCREEN)).toEqual({ ok: false });
    expect(inputRoute(s1, 999)).toEqual({ ok: false });
    const kicked = kick(s1, SCREEN, 1).state;
    expect(inputRoute(kicked, 100)).toEqual({ ok: false });
    const left = leave(s1, 101).state;
    expect(inputRoute(left, 101)).toEqual({ ok: false });
  });

  it("changes no state", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    const before = structuredClone({ rooms: [...s1.rooms], conns: [...s1.conns] });
    inputRoute(s1, 100);
    inputRoute(s1, 999);
    expect({ rooms: [...s1.rooms], conns: [...s1.conns] }).toEqual(before);
  });
});

describe("targetRoute", () => {
  it("returns the connection of a connected Player", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 3);
    expect(targetRoute(s1, SCREEN, 2)).toEqual({ ok: true, conn: 101 });
  });

  it("returns no-such-player for an id that was never issued, was kicked, or is in another Room", () => {
    const { state: s0, codeA, codeB } = twoRooms();
    expect(targetRoute(s0, SCREEN, 42)).toEqual({ ok: false, why: "no-such-player" });
    const bobId = theRoom(s0, codeB).players[0]!.id;
    expect(targetRoute(s0, SCREEN, bobId)).toEqual({ ok: false, why: "no-such-player" });
    const kicked = kick(s0, SCREEN, 1).state;
    expect(targetRoute(kicked, SCREEN, 1)).toEqual({ ok: false, why: "no-such-player" });
  });

  it("returns player-away for a dropped Player", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = drop(fillRoom(s0, code, 2), 100, 5).state;
    expect(targetRoute(s1, SCREEN, 1)).toEqual({ ok: false, why: "player-away" });
    expect(targetRoute(s1, SCREEN, 2)).toEqual({ ok: true, conn: 101 });
  });

  it("returns not-linked for phones, unknown connections and a screen that is not a Room's screen", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 1);
    expect(targetRoute(s1, 100, 1)).toEqual({ ok: false, why: "not-linked" });
    expect(targetRoute(s1, 999, 1)).toEqual({ ok: false, why: "not-linked" });
    const away = screenDrop(s1, SCREEN, 5).state;
    expect(targetRoute(away, SCREEN, 1)).toEqual({ ok: false, why: "not-linked" });
    const replaced = screenRejoin(s1, 2, theRoom(s1, code).screenToken, 5, bytes(9)).state;
    expect(targetRoute(replaced, SCREEN, 1)).toEqual({ ok: false, why: "not-linked" });
    expect(targetRoute(replaced, 2, 1)).toEqual({ ok: true, conn: 100 });
  });
});

describe("broadcastRoute", () => {
  it("lists the connected Players of the screen's Room in Slot order, no dropped Player, no other Room", () => {
    const { state: s0 } = twoRooms();
    const s1 = drop(s0, 101, 5).state;
    expect(broadcastRoute(s1, SCREEN)).toEqual([100, 102]);
    expect(broadcastRoute(s1, 2)).toEqual([200]);
  });

  it("is empty for a Room with no connected Players", () => {
    const { state: s0, code } = lobbyWithRoom();
    expect(broadcastRoute(s0, SCREEN)).toEqual([]);
    const s1 = drop(fillRoom(s0, code, 1), 100, 5).state;
    expect(broadcastRoute(s1, SCREEN)).toEqual([]);
  });

  it("is empty for phones, unknown connections and a screen that is not a Room's screen", () => {
    const { state: s0, code } = lobbyWithRoom();
    const s1 = fillRoom(s0, code, 2);
    expect(broadcastRoute(s1, 100)).toEqual([]);
    expect(broadcastRoute(s1, 999)).toEqual([]);
    expect(broadcastRoute(screenDrop(s1, SCREEN, 5).state, SCREEN)).toEqual([]);
  });
});

// --- Room invariants and determinism (step sequences) -------------------

const PLAYER_ENTRY_KEYS = ["id", "name", "slot", "st"];

/** Fail (with expect) when `s` breaks a room invariant of Requirements 1.10, 4.2, 12.6, 12.7, 15.2 to 15.4. */
function expectRoomInvariants(s: LobbyState): void {
  // 1.10, 15.2: at most MAX_ROOMS Rooms.
  expect(s.rooms.size).toBeLessThanOrEqual(MAX_ROOMS);

  const codePattern = new RegExp(`^[${CODE_ALPHABET}]{4}$`);
  const allPlayerIds = new Set<number>();
  let playerCount = 0;

  for (const [code, room] of s.rooms) {
    // Room_Codes are unique (Map keys) and each Room sits under its own code.
    expect(room.code).toBe(code);
    expect(code).toMatch(codePattern);

    // 15.3: at most MAX_PLAYERS Players, dropped ones included.
    expect(room.players.length).toBeLessThanOrEqual(MAX_PLAYERS);

    // Slots unique, in 1..MAX_PLAYERS, and the list is sorted by Slot.
    const slots = room.players.map((p) => p.slot);
    expect(new Set(slots).size).toBe(slots.length);
    for (const slot of slots) {
      expect(Number.isInteger(slot)).toBe(true);
      expect(slot).toBeGreaterThanOrEqual(1);
      expect(slot).toBeLessThanOrEqual(MAX_PLAYERS);
    }
    expect(slots).toEqual([...slots].sort((a, b) => a - b));

    // 15.4: name keys unique, and each key is the lower-case name.
    const keys = room.players.map((p) => p.nameKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const p of room.players) expect(p.nameKey).toBe(p.name.toLowerCase());

    // Screen_Token has exactly one index entry, pointing back at this Room.
    expect(s.screenTokens.get(room.screenToken)).toBe(code);

    // Screen link, both directions.
    if (room.screen.st === "connected") {
      const rec = s.conns.get(room.screen.conn);
      expect(rec).toEqual({ kind: "screen", room: code });
    }

    for (const p of room.players) {
      // Player ids are unique across the lobby and below nextPlayerId.
      expect(allPlayerIds.has(p.id)).toBe(false);
      allPlayerIds.add(p.id);
      expect(p.id).toBeLessThan(s.nextPlayerId);
      playerCount += 1;

      // Rejoin_Token has exactly one index entry, pointing back at this Player.
      expect(s.rejoinTokens.get(p.token)).toEqual({ room: code, id: p.id });

      // Phone link, both directions.
      if (p.link.st === "connected") {
        const rec = s.conns.get(p.link.conn);
        expect(rec?.kind).toBe("phone");
        if (rec?.kind === "phone") expect(rec.player).toEqual({ room: code, id: p.id });
      }
    }
  }

  // 12.6, 12.7: no index entry outlives its Room or Player. The sizes match
  // (every Room and Player has one entry, checked above) and every entry
  // points at an existing Room or Player.
  expect(s.screenTokens.size).toBe(s.rooms.size);
  for (const [tok, code] of s.screenTokens) {
    expect(s.rooms.get(code)?.screenToken).toBe(tok);
  }
  expect(s.rejoinTokens.size).toBe(playerCount);
  for (const [tok, entry] of s.rejoinTokens) {
    const player = s.rooms.get(entry.room)?.players.find((p) => p.id === entry.id);
    expect(player?.token).toBe(tok);
  }

  // Connection records point at live links.
  for (const [conn, rec] of s.conns) {
    if (rec.kind === "screen") {
      if (rec.room === null) continue;
      const room = s.rooms.get(rec.room);
      expect(room).toBeDefined();
      expect(room?.screen).toEqual({ st: "connected", conn });
    } else if (rec.player !== null) {
      const player = s.rooms.get(rec.player.room)?.players.find((p) => p.id === rec.player?.id);
      expect(player).toBeDefined();
      expect(player?.link).toEqual({ st: "connected", conn });
    }
  }
}

/** 4.2: every `players` effect has entries with exactly the keys id, name, slot, st. */
function expectPlayersEffectsClean(effects: readonly Effect[]): void {
  for (const effect of effects) {
    if (effect.do !== "send" || effect.msg.type !== "players") continue;
    for (const entry of effect.msg.list) {
      expect(Object.keys(entry).sort()).toEqual(PLAYER_ENTRY_KEYS);
    }
  }
}

describe("room invariants", () => {
  // Feature: lobby-sync, Property 8: Room invariants hold after every step
  // **Validates: Requirements 1.10, 4.2, 12.6, 12.7, 15.2, 15.3, 15.4**
  it("Property 8: Room invariants hold after every step", () => {
    fc.assert(
      fc.property(stepSequenceArb(), (steps) => {
        const run = runSteps(steps);
        expect(run.trace).toHaveLength(steps.length);
        expectRoomInvariants(emptyLobby());
        for (const record of run.trace) {
          expectRoomInvariants(record.after);
          expectPlayersEffectsClean(record.effects);
        }
      }),
      { numRuns: 100 },
    );
  });

});

describe("determinism", () => {
  // Feature: lobby-sync, Property 18 (example test)
  it("Property 18: the same steps, times and bytes give equal states and effects", () => {
    // Fixed seed: the same 25 step sequences on every run.
    const sequences = fc.sample(stepSequenceArb({ minLength: 20 }), { numRuns: 25, seed: 18 });
    let effectCount = 0;

    for (const steps of sequences) {
      const first = runSteps(steps);
      // A deep copy of the steps (fresh arrays and byte buffers) must not change anything.
      const copy = steps.map((step) => ({ ...step, rand: Uint8Array.from(step.rand) }));
      const second = runSteps(copy);

      expect(second.state).toEqual(first.state);
      expect(second.now).toBe(first.now);
      expect(second.trace.map((r) => r.effects)).toEqual(first.trace.map((r) => r.effects));
      expect(second.trace.map((r) => r.after)).toEqual(first.trace.map((r) => r.after));
      effectCount += first.trace.reduce((n, r) => n + r.effects.length, 0);
    }

    // The sequences really do something.
    expect(effectCount).toBeGreaterThan(0);
  });
});

describe("drop then rejoin", () => {
  type Cycle = {
    pick: number; // which connected Player (index modulo the count)
    dropAfter: number; // ms between the previous step and the drop
    rejoinAfter: number; // ms between the drop and the rejoin, always < graceMs
    lockRoom: boolean; // lock the Room before the rejoin
    lowerCode: boolean; // send the Room_Code in lower case
  };

  const cycleArb: fc.Arbitrary<Cycle> = fc.record({
    pick: fc.nat({ max: 50 }),
    dropAfter: fc.integer({ min: 0, max: 30_000 }),
    rejoinAfter: fc.oneof(
      { weight: 4, arbitrary: fc.integer({ min: 0, max: GRACE_MS - 1 }) },
      { weight: 1, arbitrary: fc.constantFrom(0, 1, GRACE_MS - 2, GRACE_MS - 1) },
    ),
    lockRoom: fc.boolean(),
    lowerCode: fc.boolean(),
  });

  // Feature: lobby-sync, Property 13: Drop then rejoin restores the Player
  // **Validates: Requirements 10.1, 10.2, 10.3, 15.5**
  it("Property 13: Drop then rejoin restores the Player", () => {
    let cyclesChecked = 0;
    let lockedChecked = 0;

    fc.assert(
      fc.property(
        stepSequenceArb({ minLength: 15 }),
        fc.array(cycleArb, { minLength: 1, maxLength: 4 }),
        (steps, cycles) => {
          const run = runSteps(steps);
          let state = run.state;
          let now = run.now;
          let newConn = 1000; // never used by the step generator (ConnIds 1..10)

          for (const cycle of cycles) {
            const connected = [...state.rooms.values()].flatMap((room) =>
              room.players.filter((p) => p.link.st === "connected").map((player) => ({ room, player })),
            );
            if (connected.length === 0) return; // nothing to drop in this state
            const { room, player } = connected[cycle.pick % connected.length]!;
            const oldConn = (player.link as { st: "connected"; conn: number }).conn;

            // Drop.
            now += cycle.dropAfter;
            const dropped = drop(state, oldConn, now);
            const afterDrop = theRoom(dropped.state, room.code).players.find((p) => p.id === player.id);
            expect(afterDrop).toEqual({ ...player, link: { st: "dropped", since: now } });
            expectRoomInvariants(dropped.state);
            state = dropped.state;
            const droppedAt = now;

            if (cycle.lockRoom) {
              state = withRoom(state, { ...theRoom(state, room.code), state: "locked" });
            }
            const wasLocked = theRoom(state, room.code).state === "locked";

            // Rejoin on a new connection, less than graceMs after the drop.
            now = droppedAt + cycle.rejoinAfter;
            const conn = newConn++;
            const code = cycle.lowerCode ? room.code.toLowerCase() : room.code;
            const result = rejoin(state, conn, code, player.token, now);

            // Accepted: same id, name, Slot and token.
            expect(joinedOf(result.effects)).toEqual({
              type: "joined",
              room: room.code,
              id: player.id,
              name: player.name,
              slot: player.slot,
              tok: player.token,
            });
            expect(result.effects.some((e) => e.do === "send" && e.msg.type === "reject")).toBe(false);

            const after = theRoom(result.state, room.code);
            expect(after.players.find((p) => p.id === player.id)).toEqual({
              ...player,
              link: { st: "connected", conn },
            });
            expect(after.players.map((p) => p.id)).toEqual(room.players.map((p) => p.id));
            expect(after.state).toBe(theRoom(state, room.code).state); // rejoin never changes lock state
            expect(result.state.rejoinTokens.get(player.token)).toEqual({ room: room.code, id: player.id });
            expect(result.state.conns.get(conn)).toMatchObject({
              kind: "phone",
              player: { room: room.code, id: player.id },
            });

            // The player list shows the Player as connected again.
            if (after.screen.st === "connected") {
              const list = result.effects.flatMap((e) =>
                e.do === "send" && e.conn === (after.screen as { conn: number }).conn && e.msg.type === "players"
                  ? [e.msg.list]
                  : [],
              );
              expect(list).toHaveLength(1);
              expect(list[0]!.find((entry) => entry.id === player.id)).toEqual({
                id: player.id,
                name: player.name,
                slot: player.slot,
                st: "connected",
              });
            }

            expectRoomInvariants(result.state);
            state = result.state;
            cyclesChecked += 1;
            if (wasLocked) lockedChecked += 1;
          }
        },
      ),
      { numRuns: 100 },
    );

    // The runs really did drop and rejoin Players, also in locked Rooms.
    expect(cyclesChecked).toBeGreaterThan(0);
    expect(lockedChecked).toBeGreaterThan(0);
  });
});

describe("Grace_Period expiry", () => {
  const MAX_LATE_MS = 150_000;

  type PlayerCase = {
    pick: number; // which connected Player (index modulo the count)
    dropAfter: number; // ms between the end of the step sequence and the drop
    early: number; // ms after the drop for the "before the deadline" check, always < GRACE_MS
    late: number; // ms after the deadline (drop + GRACE_MS) for the "expired" check
  };

  const playerCaseArb: fc.Arbitrary<PlayerCase> = fc.record({
    pick: fc.nat({ max: 50 }),
    dropAfter: fc.integer({ min: 0, max: 30_000 }),
    early: fc.oneof(
      { weight: 4, arbitrary: fc.integer({ min: 0, max: GRACE_MS - 1 }) },
      { weight: 1, arbitrary: fc.constantFrom(0, 1, GRACE_MS - 2, GRACE_MS - 1) },
    ),
    late: fc.oneof(
      { weight: 3, arbitrary: fc.integer({ min: 0, max: MAX_LATE_MS }) },
      { weight: 1, arbitrary: fc.constantFrom(0, 1) },
    ),
  });

  type RoomCase = {
    pick: number; // which Room with a connected screen (index modulo the count)
    dropAfter: number; // ms between the end of the step sequence and the screen drop
    offset: number; // ms between the screen drop and the tick
  };

  const roomCaseArb: fc.Arbitrary<RoomCase> = fc.record({
    pick: fc.nat({ max: 50 }),
    dropAfter: fc.integer({ min: 0, max: 30_000 }),
    offset: fc.oneof(
      { weight: 3, arbitrary: fc.integer({ min: 0, max: GRACE_MS - 1 }) },
      { weight: 3, arbitrary: fc.integer({ min: GRACE_MS, max: GRACE_MS + MAX_LATE_MS }) },
      { weight: 2, arbitrary: fc.constantFrom(0, GRACE_MS - 1, GRACE_MS, GRACE_MS + 1) },
    ),
  });

  // Feature: lobby-sync, Property 14: Grace_Period expiry
  // **Validates: Requirements 10.4, 12.1, 12.2, 15.6**
  it("Property 14: Grace_Period expiry (dropped Player)", () => {
    let keptChecked = 0;
    let expiredChecked = 0;
    let expiredInLiveRoom = 0;

    fc.assert(
      fc.property(stepSequenceArb({ minLength: 15 }), playerCaseArb, (steps, c) => {
        const run = runSteps(steps);
        const connected = [...run.state.rooms.values()].flatMap((room) =>
          room.players.flatMap((player) =>
            player.link.st === "connected" ? [{ room, player, conn: player.link.conn }] : [],
          ),
        );
        if (connected.length === 0) return; // nothing to drop in this state
        const { room, player, conn } = connected[c.pick % connected.length]!;

        const since = run.now + c.dropAfter;
        const state = drop(run.state, conn, since).state;
        expect(theRoom(state, room.code).players.find((p) => p.id === player.id)?.link).toEqual({
          st: "dropped",
          since,
        });

        // Before the deadline nothing of this Player expires, unless its whole Room does.
        const early = since + c.early;
        const roomSurvives = room.screen.st === "connected" || early - room.screen.since < GRACE_MS;
        if (roomSurvives) {
          const ticked = tick(state, early);
          const kept = theRoom(ticked.state, room.code).players.find((p) => p.id === player.id);
          expect(kept).toEqual({ ...player, link: { st: "dropped", since } });
          expect(ticked.state.rejoinTokens.get(player.token)).toEqual({ room: room.code, id: player.id });
          keptChecked += 1;
        }

        // From the deadline on: rejoin is refused, and tick removes Player, Slot and token.
        const late = since + GRACE_MS + c.late;
        expect(rejectOf(rejoin(state, 1000, room.code, player.token, late))).toBe("bad-token");

        const ticked = tick(state, late);
        expect(ticked.state.rejoinTokens.has(player.token)).toBe(false);
        const after = ticked.state.rooms.get(room.code);
        if (after !== undefined) {
          expect(after.players.some((p) => p.id === player.id)).toBe(false);
          expect(after.players.some((p) => p.slot === player.slot)).toBe(false);
          expect(after.players.some((p) => p.nameKey === player.nameKey)).toBe(false);
          if (after.screen.st === "connected") {
            const screenConn = after.screen.conn;
            const lists = ticked.effects.flatMap((e) =>
              e.do === "send" && e.conn === screenConn && e.msg.type === "players" ? [e.msg.list] : [],
            );
            expect(lists).toHaveLength(1);
            expect(lists[0]!.some((entry) => entry.id === player.id)).toBe(false);
          }
          expiredInLiveRoom += 1;
        }
        expectRoomInvariants(ticked.state);
        expiredChecked += 1;
      }),
      { numRuns: 100 },
    );

    // The runs really did check both sides of the deadline.
    expect(keptChecked).toBeGreaterThan(0);
    expect(expiredChecked).toBeGreaterThan(0);
    expect(expiredInLiveRoom).toBeGreaterThan(0);
  });

  // Feature: lobby-sync, Property 14: Grace_Period expiry
  // **Validates: Requirements 10.4, 12.1, 12.2, 15.6**
  it("Property 14: Grace_Period expiry (Room whose screen dropped)", () => {
    let keptChecked = 0;
    let deletedChecked = 0;

    fc.assert(
      fc.property(stepSequenceArb({ minLength: 15 }), roomCaseArb, (steps, c) => {
        const run = runSteps(steps);
        const withScreen = [...run.state.rooms.values()].flatMap((room) =>
          room.screen.st === "connected" ? [{ room, conn: room.screen.conn }] : [],
        );
        if (withScreen.length === 0) return; // no screen to drop in this state
        const { room, conn } = withScreen[c.pick % withScreen.length]!;
        const connectedConns = room.players.flatMap((p) => (p.link.st === "connected" ? [p.link.conn] : []));

        const since = run.now + c.dropAfter;
        const state = screenDrop(run.state, conn, since).state;
        expect(theRoom(state, room.code).screen).toEqual({ st: "dropped", since });

        const now = since + c.offset;
        const { state: after, effects } = tick(state, now);
        const closedConns = effects.flatMap((e) =>
          e.do === "send" && e.msg.type === "notice" && e.msg.n === "room-closed" ? [e.conn] : [],
        );

        if (c.offset < GRACE_MS) {
          // The Room and its tokens are still there.
          expect(after.rooms.has(room.code)).toBe(true);
          expect(after.rooms.get(room.code)!.screen).toEqual({ st: "dropped", since });
          expect(after.screenTokens.get(room.screenToken)).toBe(room.code);
          for (const player of room.players) {
            const expired = player.link.st === "dropped" && now - player.link.since >= GRACE_MS;
            expect(after.rejoinTokens.has(player.token)).toBe(!expired);
          }
          for (const c2 of connectedConns) expect(closedConns).not.toContain(c2);
          keptChecked += 1;
        } else {
          // The Room, all its tokens and its Room_Code are gone; connected Players are told, then closed.
          expect(after.rooms.has(room.code)).toBe(false);
          expect(after.screenTokens.has(room.screenToken)).toBe(false);
          for (const player of room.players) expect(after.rejoinTokens.has(player.token)).toBe(false);
          for (const c2 of connectedConns) {
            const at = effects.findIndex(
              (e) => e.do === "send" && e.conn === c2 && e.msg.type === "notice" && e.msg.n === "room-closed",
            );
            expect(at).toBeGreaterThanOrEqual(0);
            expect(effects[at + 1]).toEqual({ do: "close", conn: c2 });
          }
          expect(rejectOf(join(after, 2000, room.code, "Zed", now, bytes(1)))).toBe("no-such-room");
          deletedChecked += 1;
        }
        expectRoomInvariants(after);
      }),
      { numRuns: 100 },
    );

    // The runs really did check both sides of the deadline.
    expect(keptChecked).toBeGreaterThan(0);
    expect(deletedChecked).toBeGreaterThan(0);
  });
});
