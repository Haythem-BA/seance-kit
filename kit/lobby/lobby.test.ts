import { describe, expect, it } from "vitest";
import type { Room } from "./lobby.ts";
import { GRACE_MS, MAX_PLAYERS, MAX_ROOMS, RANDOM_BYTES, connKind, emptyLobby, playersEffects } from "./lobby.ts";

describe("lobby data model", () => {
  it("has the documented constants", () => {
    expect([GRACE_MS, MAX_ROOMS, MAX_PLAYERS, RANDOM_BYTES]).toEqual([120_000, 100, 8, 20]);
  });

  it("emptyLobby starts empty with the default or a given grace period", () => {
    const s = emptyLobby();
    expect(s.rooms.size + s.screenTokens.size + s.rejoinTokens.size + s.conns.size).toBe(0);
    expect(s.nextPlayerId).toBe(1);
    expect(s.graceMs).toBe(GRACE_MS);
    expect(emptyLobby({ graceMs: 5000 }).graceMs).toBe(5000);
  });

  it("connKind is none for an unknown connection", () => {
    expect(connKind(emptyLobby(), 7)).toBe("none");
  });

  describe("playersEffects", () => {
    const room: Room = {
      code: "ABCD",
      screenToken: "screen-secret",
      screen: { st: "connected", conn: 1 },
      state: "open",
      players: [
        { id: 1, name: "Ann", nameKey: "ann", slot: 1, token: "tok-1", link: { st: "connected", conn: 2 } },
        { id: 2, name: "Bo", nameKey: "bo", slot: 2, token: "tok-2", link: { st: "dropped", since: 10 } },
      ],
    };

    it("sends id, name, slot and st only, to the screen", () => {
      const effects = playersEffects(room);
      expect(effects).toEqual([
        {
          do: "send",
          conn: 1,
          msg: {
            type: "players",
            list: [
              { id: 1, name: "Ann", slot: 1, st: "connected" },
              { id: 2, name: "Bo", slot: 2, st: "dropped" },
            ],
          },
        },
      ]);
      expect(JSON.stringify(effects)).not.toContain("tok-");
    });

    it("produces nothing while the screen is away", () => {
      expect(playersEffects({ ...room, screen: { st: "dropped", since: 5 } })).toEqual([]);
    });
  });
});
