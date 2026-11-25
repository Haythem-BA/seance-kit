// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createLobbyView } from "./lobby-view.ts";
import type { LobbyShell, LobbyViewState } from "./lobby-view.ts";

// The human names only, in slot order (Requirement 4.x: the view lists humans, not Phantoms).
const NAMES = ["Ann"];

// A lobby view with no humans, no Phantoms, and no notices. A test overrides the fields it needs.
const BASE_VIEW: LobbyViewState = {
  names: NAMES,
  humans: 0,
  phantoms: 0,
  waiting: false,
  joinFailed: false,
};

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

/** The text of the name tag on seat k, or null when the seat has no label. */
function labelOf(element: HTMLElement, k: number): string | null {
  const tag = element.querySelector<HTMLElement>(`[data-seat-label="${String(k)}"]`);
  return tag === null ? null : (tag.textContent ?? "");
}

/** True when the ghost on seat k is drawn as a dashed outline (an empty or Phantom seat). */
function isDashed(element: HTMLElement, k: number): boolean {
  const path = element.querySelector(`[data-seat="${String(k)}"] path`);
  if (path === null) throw new Error(`Seat ${String(k)} has no ghost`);
  return path.hasAttribute("stroke-dasharray");
}

describe("lobby Start button", () => {
  it("is disabled with the waiting text when no human phone is connected", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 0, phantoms: 0 });

    expect(startButton(lobby.element).disabled).toBe(true);
    expect(startButton(lobby.element).textContent).toBe("Waiting for a phone...");
    lobby.dispose();
  });

  it("is enabled with the Start label when Phantoms are on and no phone is connected", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 0, phantoms: 3 });

    expect(startButton(lobby.element).disabled).toBe(false);
    expect(startButton(lobby.element).textContent).toBe("Start");
    lobby.dispose();
  });

  it("is enabled with the Start label when a human phone is connected", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 1, phantoms: 0 });

    expect(startButton(lobby.element).disabled).toBe(false);
    expect(startButton(lobby.element).textContent).toBe("Start");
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
    lobby.update({ ...BASE_VIEW, humans: 1, phantoms: 0 });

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
    lobby.update({ ...BASE_VIEW, humans: 1, waiting: true });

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
    lobby.update({ ...BASE_VIEW, humans: 1, joinFailed: true });

    expect(lobby.element.textContent).toContain(
      "The ghosts could not join. Press Start to try again.",
    );
    lobby.dispose();
  });
});

describe("lobby hint", () => {
  it("reads the fixed hint with no Phantoms option", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, phantoms: 0 });

    expect(lobby.element.textContent).toContain("1-4 players. Play solo to practise.");
    expect(lobby.element.textContent).not.toContain("Empty seats run as Phantoms");
    lobby.dispose();
  });

  it("reads the same fixed hint with the Phantoms option set", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, phantoms: 3 });

    expect(lobby.element.textContent).toContain("1-4 players. Play solo to practise.");
    expect(lobby.element.textContent).not.toContain("Empty seats run as Phantoms");
    lobby.dispose();
  });
});

describe("lobby seat row", () => {
  it("draws a seat row of 4 seats", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 1, phantoms: 2 });

    expect(lobby.element.querySelectorAll('svg[viewBox="0 0 60 72"]').length).toBe(4);
    lobby.dispose();
  });

  it("labels no seat Phantom when the Phantoms option is absent", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 1, phantoms: 0 });

    expect(lobby.element.textContent).not.toContain("Phantom");
    expect(labelOf(lobby.element, 0)).toBe("Ann");
    expect(labelOf(lobby.element, 1)).toBeNull();
    expect(labelOf(lobby.element, 2)).toBeNull();
    expect(labelOf(lobby.element, 3)).toBeNull();
    lobby.dispose();
  });

  it("labels the Phantom seats after the humans with phantoms 2 and humans 1", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 1, phantoms: 2 });

    expect(labelOf(lobby.element, 0)).toBe("Ann");
    expect(labelOf(lobby.element, 1)).toBe("Phantom");
    expect(labelOf(lobby.element, 2)).toBe("Phantom");
    expect(labelOf(lobby.element, 3)).toBeNull();
    lobby.dispose();
  });

  it("draws the human seat solid and the other seats dashed", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 1, phantoms: 2 });

    expect(isDashed(lobby.element, 0)).toBe(false);
    expect(isDashed(lobby.element, 1)).toBe(true);
    expect(isDashed(lobby.element, 2)).toBe(true);
    expect(isDashed(lobby.element, 3)).toBe(true);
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
    lobby.update({ ...BASE_VIEW });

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
    lobby.update({ ...BASE_VIEW });

    expect(lobby.element.textContent).toContain("Room ABCD");
    lobby.dispose();
  });
});

describe("lobby picture (Requirements 3.1, 3.5)", () => {
  it("has a transparent stage, so the page draws the Lobby_Art once (task 6)", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    const background = lobby.element.style.background;

    expect(background).toBe("transparent");
    expect(background).not.toContain("/lobby/ghost-run.jpg");
    lobby.dispose();
  });
});

describe("lobby look (design section 5)", () => {
  it("hides the notice when there is no notice text", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 1 });

    const notice = [...lobby.element.querySelectorAll<HTMLElement>("div")].find((d) =>
      d.style.font.includes("600 18px"),
    );
    expect(notice?.hidden).toBe(true);
    lobby.update({ ...BASE_VIEW, humans: 1, waiting: true });
    expect(lobby.element.textContent).toContain("The ghosts are joining...");
    lobby.dispose();
  });

  it("draws the rule panel and no dashed red QR border", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW });

    const panel = [...lobby.element.querySelectorAll<HTMLElement>("div")].find(
      (d) => d.style.width === "578px",
    );
    expect(panel?.style.height).toBe("184px");
    expect(lobby.element.innerHTML).not.toContain("dashed");
    lobby.dispose();
  });

  it("gives the Start button no inner span and the enabled pumpkin look", () => {
    const lobby = createLobbyView({
      doc: document,
      win: window,
      shell: shellWith(null),
      host: { start: vi.fn(() => "started" as const) },
    });
    lobby.update({ ...BASE_VIEW, humans: 1 });

    const button = startButton(lobby.element);
    expect(button.querySelector("span")).toBeNull();
    expect(button.style.borderRadius).toBe("999px");
    expect(button.style.background).toBe("#ff8a2a");
    lobby.dispose();
  });
});
