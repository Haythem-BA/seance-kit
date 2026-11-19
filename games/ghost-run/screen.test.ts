// @vitest-environment happy-dom
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";
import { describe, expect, it } from "vitest";
import { mountGhostRunScreen } from "./screen.ts";
import type { HostLink } from "./host/round-host.ts";

type FakeLink = HostLink & { readonly players: PlayerEntry[]; join(id: number): void };

// A link with a room and a ready status. Sends and kicks succeed. The test adds Phones with join().
function makeLink(): FakeLink {
  const players: PlayerEntry[] = [];
  const listeners = new Set<(list: readonly PlayerEntry[]) => void>();
  return {
    players,
    room: { code: "ROOM", base: null, lost: false },
    status: "ready",
    onInput: () => () => {},
    onPlayers(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    sendPrivate: () => "sent",
    broadcast: () => "sent",
    lock: () => "sent",
    unlock: () => "sent",
    kick: () => "sent",
    join(id) {
      players.push({ id, name: `Phone ${id}`, slot: id - 1, st: "connected" });
      for (const fn of listeners) fn(players);
    },
  };
}

// The screen only needs setInterval, clearInterval and performance.now from the window.
// The test calls the Tick by hand, so a round runs without real waiting.
function manualWindow(): { win: Window; tick(): void } {
  const timers = new Map<number, () => void>();
  let next = 1;
  const win = {
    performance,
    setInterval: (fn: () => void) => {
      const id = next++;
      timers.set(id, fn);
      return id;
    },
    clearInterval: (id: number) => {
      timers.delete(id);
    },
  };
  return {
    win: win as unknown as Window,
    tick() {
      for (const fn of [...timers.values()]) fn();
    },
  };
}

function buttonLabels(app: HTMLElement): string[] {
  return [...app.querySelectorAll("button")].map((b) => b.textContent);
}

describe("mountGhostRunScreen", () => {
  it("the lobby shows the human Phone count and updates when a Phone connects", () => {
    const link = makeLink();
    const { win } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, wsUrl: "ws://test/ws" });

    expect(app.textContent).toContain("Phones connected: 0");
    link.join(1);
    expect(app.textContent).toContain("Phones connected: 1");
    screen.dispose();
  });

  it("the playing view shows the round clock and has no Another run button", () => {
    const link = makeLink();
    const { win } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, wsUrl: "ws://test/ws" });

    for (let id = 1; id <= 4; id += 1) link.join(id);
    app.querySelector("button")?.click();

    expect(app.textContent).toContain("Round clock: 0.00 s");
    expect(app.textContent).toContain("Gap:");
    expect(app.textContent).toContain("Distance:");
    expect(buttonLabels(app)).not.toContain("Another run");
    screen.dispose();
  });

  it("the ended view shows the outcome and the Another run button", () => {
    const link = makeLink();
    const { win, tick } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, wsUrl: "ws://test/ws" });

    for (let id = 1; id <= 4; id += 1) link.join(id);
    app.querySelector("button")?.click();

    // No jumps are sent, so every Wave is a snag and the gap closes. The round ends well before the cap.
    const cap = 10_000;
    let ticks = 0;
    while (!buttonLabels(app).includes("Another run") && ticks < cap) {
      tick();
      ticks += 1;
    }
    expect(ticks).toBeLessThan(cap);
    expect(app.textContent).toMatch(/Outcome: (ESCAPED|LOST)/);
    expect(app.textContent).toContain("Clean waves:");
    expect(app.textContent).toContain("Snags:");
    screen.dispose();
  });
});
