import { describe, expect, it } from "vitest";
import { createInfoStore, roomInfo } from "./shell.ts";
import type { ShellInfo } from "./shell.ts";
import { HTTPS_WARNING, LOCALHOST_WARNING } from "./room-view.ts";

const EMPTY: ShellInfo = { status: "", retry: false, room: null, serverFull: false };
const LOC = { protocol: "http:", hostname: "localhost" };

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
