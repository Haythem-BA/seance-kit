// @vitest-environment happy-dom
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";
import { describe, expect, it } from "vitest";
import { mountGhostRunScreen } from "./screen.ts";
import type { ShellPart } from "./screen.ts";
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
    onStatus: () => () => {},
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

// The shell draws the room code and QR code in the lobby. These tests do not use the lobby drawing.
const shell: ShellPart = {
  drawQr: () => {},
  info: () => ({ room: null }),
  onInfo: () => () => {},
};

type WindowSize = { innerWidth: number; innerHeight: number; devicePixelRatio: number };
const DEFAULT_WINDOW: WindowSize = { innerWidth: 960, innerHeight: 540, devicePixelRatio: 1 };

// The screen only needs setInterval, clearInterval, performance and the frame and window members
// below. The test calls the Tick by hand, so a round runs without real waiting. The tests do not
// run animation frames, so the play loop never draws in Node.
function manualWindow(size: WindowSize = DEFAULT_WINDOW): { win: Window; tick(): void } {
  const timers = new Map<number, () => void>();
  const frames = new Map<number, () => void>();
  let next = 1;
  const win = {
    performance,
    innerWidth: size.innerWidth,
    innerHeight: size.innerHeight,
    devicePixelRatio: size.devicePixelRatio,
    location: { search: "" },
    setInterval: (fn: () => void) => {
      const id = next++;
      timers.set(id, fn);
      return id;
    },
    clearInterval: (id: number) => {
      timers.delete(id);
    },
    requestAnimationFrame: (fn: () => void) => {
      const id = next++;
      frames.set(id, fn);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      frames.delete(id);
    },
    addEventListener: () => {},
    removeEventListener: () => {},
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

function buttonByLabel(app: HTMLElement, label: string): HTMLButtonElement {
  const found = [...app.querySelectorAll("button")].find((b) => b.textContent === label);
  if (found === undefined) throw new Error(`No button labelled ${label}`);
  return found;
}

describe("mountGhostRunScreen", () => {
  it("the lobby waits for a Phone, then enables Start when one connects", () => {
    const link = makeLink();
    const { win } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, shell, wsUrl: "ws://test/ws" });

    const start = app.querySelector("button");
    expect(start?.textContent).toBe("Waiting for a phone...");
    expect(start?.disabled).toBe(true);
    link.join(1);
    expect(app.querySelector("button")?.textContent).toBe("Start");
    expect(app.querySelector("button")?.disabled).toBe(false);
    screen.dispose();
  });

  it("the playing view has no stub text and no Another run button", () => {
    const link = makeLink();
    const { win } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, shell, wsUrl: "ws://test/ws" });

    for (let id = 1; id <= 4; id += 1) link.join(id);
    app.querySelector("button")?.click();

    // The HUD draws the clock, gap and distance on the canvas, so the page shows no text lines.
    expect(app.textContent).toBe("");
    expect(buttonLabels(app)).not.toContain("Another run");
    screen.dispose();
  });

  it("the ended view shows the outcome and the Another run button", () => {
    const link = makeLink();
    const { win, tick } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, shell, wsUrl: "ws://test/ws" });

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
    expect(app.textContent).toMatch(/Escaped!|Caught!/);
    expect(app.textContent).toContain("clean waves");
    expect(app.textContent).toContain("snags");
    screen.dispose();
  });

  it("the playing canvas covers the whole window at the top left, at device pixel size", () => {
    const link = makeLink();
    const { win } = manualWindow({ innerWidth: 1200, innerHeight: 800, devicePixelRatio: 2 });
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, shell, wsUrl: "ws://test/ws" });

    for (let id = 1; id <= 4; id += 1) link.join(id);
    buttonByLabel(app, "Start").click();

    const canvas = app.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas?.style.width).toBe("1200px");
    expect(canvas?.style.height).toBe("800px");
    expect(canvas?.style.left).toBe("0px");
    expect(canvas?.style.top).toBe("0px");
    expect(canvas?.width).toBe(2400);
    expect(canvas?.height).toBe(1600);
    screen.dispose();
  });

  it("the playing view has one canvas, and Start and Another run call host.start() and host.playAgain()", () => {
    const link = makeLink();
    const { win, tick } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, shell, wsUrl: "ws://test/ws" });

    for (let id = 1; id <= 4; id += 1) link.join(id);
    // With four humans the round deals at once, so the phase moves to playing.
    buttonByLabel(app, "Start").click();
    expect(app.querySelectorAll("canvas")).toHaveLength(1);
    expect(app.textContent).toBe("");

    // No jumps are sent, so the round ends by the ticks alone.
    const cap = 10_000;
    let ticks = 0;
    while (!buttonLabels(app).includes("Another run") && ticks < cap) {
      tick();
      ticks += 1;
    }
    expect(ticks).toBeLessThan(cap);

    buttonByLabel(app, "Another run").click();
    expect(app.textContent).toContain("Ghost Run");
    expect(buttonByLabel(app, "Start").disabled).toBe(false);
    screen.dispose();
  });
});

describe("gr-lobby page class (Requirement 3.3, 3.4)", () => {
  it("is on the page in the lobby and gone once a round is playing", () => {
    const link = makeLink();
    const { win } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, shell, wsUrl: "ws://test/ws" });

    expect(document.documentElement.classList.contains("gr-lobby")).toBe(true);

    for (let id = 1; id <= 4; id += 1) link.join(id);
    buttonByLabel(app, "Start").click();
    expect(document.documentElement.classList.contains("gr-lobby")).toBe(false);
    screen.dispose();
  });

  it("is removed when the screen is disposed from the lobby", () => {
    const link = makeLink();
    const { win } = manualWindow();
    const app = document.createElement("div");
    const screen = mountGhostRunScreen({ doc: document, win, app, link, shell, wsUrl: "ws://test/ws" });

    screen.dispose();
    expect(document.documentElement.classList.contains("gr-lobby")).toBe(false);
  });
});
