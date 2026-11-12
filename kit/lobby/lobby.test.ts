import { describe, expect, it } from "vitest";
import { createRoom, connKind, emptyLobby, MAX_ROOMS, RANDOM_BYTES } from "./lobby.ts";
import type { LobbyState } from "./lobby.ts";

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
