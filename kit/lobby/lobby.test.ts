import { describe, expect, it } from "vitest";
import { createRoom, connKind, emptyLobby, join, MAX_PLAYERS, MAX_ROOMS, RANDOM_BYTES } from "./lobby.ts";
import type { Effect, LobbyState, Result, Room } from "./lobby.ts";
import { JOIN_LIMIT } from "./join-limit.ts";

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
