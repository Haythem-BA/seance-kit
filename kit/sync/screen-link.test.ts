// Smoke tests for the screen link core (task 7.1). Task 7.3 adds the full set.

import { describe, expect, it } from "vitest";
import { encode } from "./messages.ts";
import type { Msg } from "./messages.ts";
import { createScreenLink } from "./screen-link.ts";
import type { ScreenStore } from "./screen-link.ts";
import type { SocketLike } from "./phone-link.ts";

type FakeSocket = SocketLike & { sent: string[] };

function setup(stored: { tok: string; room: string } | null = null) {
  const sockets: FakeSocket[] = [];
  let value = stored;
  const store: ScreenStore = {
    get: () => value,
    set: (v) => {
      value = v;
    },
    clear: () => {
      value = null;
    },
  };
  const link = createScreenLink({
    url: "ws://test/ws",
    openSocket: () => {
      const s: FakeSocket = {
        sent: [],
        send(text) {
          s.sent.push(text);
        },
        close() {},
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
      };
      sockets.push(s);
      return s;
    },
    now: () => 0,
    setTimer: () => () => {},
    store,
  });
  const receive = (s: FakeSocket, msg: Msg) => s.onmessage?.({ data: encode(msg) });
  return { link, sockets, store, receive };
}

describe("screen link core", () => {
  it("sends screen-rejoin, close-room or screen-create on open", () => {
    const tok = { tok: "T", room: "ABCD" };
    for (const [stored, mode, type] of [
      [tok, "auto", "screen-rejoin"],
      [tok, "new", "close-room"],
      [null, "auto", "screen-create"],
      [null, "new", "screen-create"],
    ] as const) {
      const { link, sockets } = setup(stored);
      link.start(mode);
      sockets[0].onopen?.();
      expect(JSON.parse(sockets[0].sent[0]).type).toBe(type);
    }
  });

  it("goes ready on room, stores the token, and echoes before onInput", () => {
    const { link, sockets, store, receive } = setup();
    link.start("auto");
    const s = sockets[0];
    s.onopen?.();
    receive(s, { type: "room", room: "ABCD", tok: "T" });
    expect(link.status).toBe("ready");
    expect(store.get()).toEqual({ tok: "T", room: "ABCD" });

    const order: string[] = [];
    link.onInput(() => order.push(`input after ${s.sent.length} sent`));
    receive(s, { type: "input", seq: 5, t: 1, v: [1], from: 3 });
    expect(JSON.parse(s.sent[1])).toEqual({ type: "echo", to: 3, seq: 5 });
    expect(order).toEqual(["input after 2 sent"]);
  });

  it("drops sends while not ready and ignores messages from an old socket", () => {
    const { link, sockets, receive } = setup();
    link.start("auto");
    sockets[0].onopen?.();
    link.lock();
    expect(sockets[0].sent).toHaveLength(1); // only the lobby request
    link.start("auto"); // replaces the socket
    receive(sockets[0], { type: "room", room: "ABCD", tok: "T" });
    expect(link.status).toBe("connecting");
  });
});
