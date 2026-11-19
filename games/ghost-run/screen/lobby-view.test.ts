// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createLobbyView } from "./lobby-view.ts";
import type { LobbyShell } from "./lobby-view.ts";

const NAMES = ["Ann", "Phantom", "Phantom", "Phantom"];

// A shell with no room yet, or with the given room. drawQr is a spy, so no QR is encoded.
function shellWith(room: { code: string; url: string } | null): LobbyShell {
  return {
    drawQr: vi.fn(),
    info: () => ({ room }),
    onInfo: () => () => {},
  };
}

function startButton(element: HTMLElement): HTMLButtonElement {
  const button = element.querySelector("button");
  if (button === null) throw new Error("The lobby has no Start button");
  return button;
}

describe("lobby Start button", () => {
  it("is disabled with the waiting text when no human phone is connected", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ phantoms: 0, humans: 0, waiting: false, joinFailed: false }, NAMES);

    expect(startButton(lobby.element).disabled).toBe(true);
    expect(startButton(lobby.element).textContent).toBe("Waiting for a phone...");
    lobby.dispose();
  });

  it("calls host.start() when enabled", () => {
    const start = vi.fn(() => "started" as const);
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start },
    });
    lobby.update({ phantoms: 0, humans: 1, waiting: false, joinFailed: false }, NAMES);

    startButton(lobby.element).click();
    expect(start).toHaveBeenCalledTimes(1);
    lobby.dispose();
  });
});

describe("lobby notices", () => {
  it("shows the waiting text when waiting is set", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "waiting" as const) },
    });
    lobby.update({ phantoms: 0, humans: 1, waiting: true, joinFailed: false }, NAMES);

    expect(lobby.element.textContent).toContain("The ghosts are joining...");
    lobby.dispose();
  });

  it("shows the join-failed text when joinFailed is set", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ phantoms: 0, humans: 1, waiting: false, joinFailed: true }, NAMES);

    expect(lobby.element.textContent).toContain(
      "The ghosts could not join. Press Start to try again.",
    );
    lobby.dispose();
  });
});

describe("lobby decoration", () => {
  it("draws no x-stitch stars", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ phantoms: 0, humans: 0, waiting: false, joinFailed: false }, NAMES);

    const starPaths = lobby.element.querySelectorAll('path[d="M1,1 L13,13 M13,1 L1,13"]');
    expect(starPaths.length).toBe(0);
    lobby.dispose();
  });
});

describe("lobby room code", () => {
  it("reads Room and the room code", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith({ code: "ABCD", url: "http://localhost/ghost-run/phone/?room=ABCD" }),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ phantoms: 0, humans: 0, waiting: false, joinFailed: false }, NAMES);

    expect(lobby.element.textContent).toContain("Room ABCD");
    lobby.dispose();
  });
});
