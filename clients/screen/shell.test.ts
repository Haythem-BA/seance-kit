import { describe, expect, it } from "vitest";
import { createInfoStore, createStore, readStoredGame, roomInfo, startModeFor } from "./shell.ts";
import type { ShellInfo } from "./shell.ts";
import { STORE_KEY } from "../../kit/sync/end-stored-room.ts";
import { HTTPS_WARNING, LOCALHOST_WARNING } from "./room-view.ts";

const EMPTY: ShellInfo = { status: "", retry: false, room: null, serverFull: false };
const LOC = { protocol: "http:", hostname: "localhost" };

/** A Web Storage stand-in (Node has no sessionStorage). Holds the same three methods the shell uses. */
function memoryStorage(seed?: string): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } {
  const data = new Map<string, string>();
  if (seed !== undefined) data.set(STORE_KEY, seed);
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe("stored room per game", () => {
  // Requirement 1.1 (example test)
  it("set writes the Game_Id as the game field, and get still returns only tok and room", () => {
    const storage = memoryStorage();
    const store = createStore(storage, "ghost-run");
    store.set({ tok: "T1", room: "ABCD" });
    expect(JSON.parse(storage.getItem(STORE_KEY) ?? "null")).toEqual({ tok: "T1", room: "ABCD", game: "ghost-run" });
    expect(store.get()).toEqual({ tok: "T1", room: "ABCD" });
  });

  // Requirement 1.1 (example test)
  it("readStoredGame returns the stored game after a set", () => {
    const storage = memoryStorage();
    createStore(storage, "spirit-board").set({ tok: "T1", room: "ABCD" });
    expect(readStoredGame(storage)).toBe("spirit-board");
  });

  // Requirement 1.2 (example test)
  it("readStoredGame is null when there is no stored room", () => {
    expect(readStoredGame(memoryStorage())).toBeNull();
  });

  // Requirement 1.2 (example test)
  it("a stored room with no game field reads as no game, and get still returns the room", () => {
    const storage = memoryStorage(JSON.stringify({ tok: "T1", room: "ABCD" }));
    expect(readStoredGame(storage)).toBeNull();
    expect(createStore(storage, "demo").get()).toEqual({ tok: "T1", room: "ABCD" });
  });

  // Requirement 1.2 (example test)
  it("a broken stored value reads as no game and no room", () => {
    const storage = memoryStorage("{not json");
    expect(readStoredGame(storage)).toBeNull();
    expect(createStore(storage, "demo").get()).toBeNull();
  });

  // Requirement 1.3 (example test)
  it("a stored room of the same game starts in auto mode, so the room is rejoined", () => {
    const storage = memoryStorage(JSON.stringify({ tok: "T1", room: "ABCD", game: "ghost-run" }));
    expect(startModeFor(readStoredGame(storage), "ghost-run")).toBe("auto");
  });

  // Requirement 1.2 (example test)
  it("a stored room of another game starts in new mode, so the old room is closed", () => {
    const storage = memoryStorage(JSON.stringify({ tok: "T1", room: "ABCD", game: "spirit-board" }));
    expect(startModeFor(readStoredGame(storage), "ghost-run")).toBe("new");
  });

  // Requirement 1.2 (example test)
  it("a stored room with no game field starts in new mode", () => {
    const storage = memoryStorage(JSON.stringify({ tok: "T1", room: "ABCD" }));
    expect(startModeFor(readStoredGame(storage), "ghost-run")).toBe("new");
  });

  // Requirement 1.2 (example test)
  it("with no stored room, the start is new", () => {
    expect(startModeFor(readStoredGame(memoryStorage()), "demo")).toBe("new");
  });
});

describe("roomInfo", () => {
  // Feature: spirit-board-look, Requirements 6.3, 6.13 (example test)
  it("holds the code, URL and warnings after a Room_Code", () => {
    expect(roomInfo({ code: "ABCD", base: null }, true, "http://localhost:3000", LOC, "/spirit-board/phone/")).toEqual({
      code: "ABCD",
      url: "http://localhost:3000/spirit-board/phone/?room=ABCD",
      warnings: [LOCALHOST_WARNING, HTTPS_WARNING],
    });
  });
  // Feature: spirit-board-look, Requirement 6.13 (example test)
  it("is null before a Room_Code and after \"server full\"", () => {
    expect(roomInfo(null, false, "http://o", LOC, "/phone/")).toBeNull();
    expect(roomInfo({ code: "ABCD", base: null }, false, "http://o", LOC, "/phone/")).toBeNull();
  });
});

describe("createInfoStore", () => {
  // Feature: spirit-board-look, Requirement 23.6 (example test)
  it("calls listeners on a change only, and stops after cancel", () => {
    const store = createInfoStore(EMPTY);
    let calls = 0;
    const cancel = store.on(() => calls++);
    store.set({ ...EMPTY });
    expect(calls).toBe(0);
    store.set({ ...EMPTY, serverFull: true });
    expect(calls).toBe(1);
    expect(store.get().serverFull).toBe(true);
    cancel();
    store.set(EMPTY);
    expect(calls).toBe(1);
  });
});
