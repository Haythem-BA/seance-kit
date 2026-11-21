// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { endStoredRoom, STORE_KEY } from "../../kit/sync/end-stored-room.ts";
import type { SocketLike } from "../../kit/sync/phone-link.ts";
import { GAMES } from "./games.ts";
import { renderPicker } from "./picker.ts";

const URL = "ws://example.test/ws";
const STORED = JSON.stringify({ tok: "T", room: "ABCD", game: "spirit-board" });

type FakeSocket = SocketLike & { sent: string[]; closes: number };

// A socket that records what is sent and how often it is closed. Open is
// triggered by the test by calling onopen.
function fakeSocket(): FakeSocket {
  const s: FakeSocket = {
    sent: [],
    closes: 0,
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send(text) {
      s.sent.push(text);
    },
    close() {
      s.closes += 1;
    },
  };
  return s;
}

// A storage with one optional stored value under STORE_KEY.
function memoryStorage(initial: string | null): Pick<Storage, "getItem" | "removeItem"> {
  const data = new Map<string, string>();
  if (initial !== null) data.set(STORE_KEY, initial);
  return {
    getItem: (k) => data.get(k) ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe("endStoredRoom", () => {
  it("removes the stored key before the socket opens", () => {
    const storage = memoryStorage(STORED);
    let keyWhenSocketMade: string | null | undefined;
    endStoredRoom({
      storage,
      url: URL,
      openSocket: () => {
        keyWhenSocketMade = storage.getItem(STORE_KEY);
        return fakeSocket();
      },
    });
    expect(keyWhenSocketMade).toBeNull();
    expect(storage.getItem(STORE_KEY)).toBeNull();
  });

  it("sends close-room with the stored token when the socket opens", () => {
    const storage = memoryStorage(STORED);
    const sock = fakeSocket();
    endStoredRoom({ storage, url: URL, openSocket: () => sock });
    expect(sock.sent).toEqual([]);

    sock.onopen?.();
    expect(sock.sent.map((text) => JSON.parse(text))).toEqual([{ type: "close-room", tok: "T" }]);
  });

  it("closes the socket after sending close-room", () => {
    const storage = memoryStorage(STORED);
    const sock = fakeSocket();
    endStoredRoom({ storage, url: URL, openSocket: () => sock });
    expect(sock.closes).toBe(0);

    sock.onopen?.();
    expect(sock.closes).toBe(1);
  });

  it("shows the game cards when the socket never opens", () => {
    const storage = memoryStorage(STORED);
    const sock = fakeSocket();
    endStoredRoom({ storage, url: URL, openSocket: () => sock });

    // The socket never opens, so no onopen runs. The Picker still renders its cards.
    const root = document.createElement("div");
    renderPicker(document, root, GAMES);
    expect(root.querySelectorAll(".card")).toHaveLength(GAMES.length);
    expect(sock.sent).toEqual([]);
    expect(sock.closes).toBe(0);
  });
});
