// Reload check for the Room lock (Requirements 5.4, 5.5). A screen locks its
// Room, reloads (its connection closes and a new one rejoins with the
// Screen_Token), and the lock must still hold. A phone join is refused while
// locked and accepted after the rejoined screen unlocks the Room. These tests
// call the pure functions in kit/lobby/lobby.ts directly.

import { describe, expect, it } from "vitest";
import {
  createRoom,
  emptyLobby,
  join,
  lock,
  RANDOM_BYTES,
  screenDrop,
  screenRejoin,
  unlock,
} from "../kit/lobby/lobby.ts";
import type { LobbyState } from "../kit/lobby/lobby.ts";
import { TOKEN_BYTES } from "../kit/lobby/token.ts";

const SCREEN_OLD = 1;
const SCREEN_NEW = 2;
const PHONE = 3;
const NOW = 0;

function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** Create a Room for SCREEN_OLD and return its state, Room_Code and Screen_Token. */
function openRoom(): { state: LobbyState; code: string; tok: string } {
  const created = createRoom(emptyLobby(), SCREEN_OLD, NOW, randomBytes(RANDOM_BYTES));
  const first = created.effects[0];
  if (first?.do !== "send" || first.msg.type !== "room") throw new Error("no room reply");
  return { state: created.state, code: first.msg.room, tok: first.msg.tok };
}

describe("Room lock survives a screen reload", () => {
  it("refuses a phone join after the screen reloads while the Room is locked", () => {
    const opened = openRoom();
    const locked = lock(opened.state, SCREEN_OLD);
    const dropped = screenDrop(locked.state, SCREEN_OLD, NOW + 1_000);
    const rejoined = screenRejoin(dropped.state, SCREEN_NEW, opened.tok, NOW + 2_000, randomBytes(RANDOM_BYTES));

    const res = join(rejoined.state, PHONE, opened.code, "Ann", NOW + 3_000, randomBytes(TOKEN_BYTES));

    expect(res.effects).toEqual([{ do: "send", conn: PHONE, msg: { type: "reject", r: "room-locked" } }]);
    expect(res.state.rooms.get(opened.code)?.players).toEqual([]);
  });

  it("accepts the same phone join once the rejoined screen unlocks the Room", () => {
    const opened = openRoom();
    const locked = lock(opened.state, SCREEN_OLD);
    const dropped = screenDrop(locked.state, SCREEN_OLD, NOW + 1_000);
    const rejoined = screenRejoin(dropped.state, SCREEN_NEW, opened.tok, NOW + 2_000, randomBytes(RANDOM_BYTES));
    const refused = join(rejoined.state, PHONE, opened.code, "Ann", NOW + 3_000, randomBytes(TOKEN_BYTES));
    expect(refused.effects[0]).toMatchObject({ msg: { type: "reject", r: "room-locked" } });

    const unlocked = unlock(refused.state, SCREEN_NEW);
    const res = join(unlocked.state, PHONE, opened.code, "Ann", NOW + 4_000, randomBytes(TOKEN_BYTES));

    expect(res.effects[0]).toMatchObject({ do: "send", conn: PHONE, msg: { type: "joined", room: opened.code, name: "Ann", slot: 1 } });
    expect(res.state.rooms.get(opened.code)?.players.map((p) => p.name)).toEqual(["Ann"]);
  });
});
