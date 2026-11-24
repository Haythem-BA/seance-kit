// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { HostPlayer } from "../host/canvas-host.ts";
import { COLOURS } from "../rules/brush.ts";
import { PICTURES } from "../rules/pictures.ts";
import { createPickView } from "./pick-view.ts";
import type { PickShell, PickViewState } from "./pick-view.ts";

// A shell with no room. drawQr is a spy, so no QR is encoded.
function shellWithoutRoom(): PickShell {
  return {
    drawQr: vi.fn(),
    info: () => ({ room: null }),
    onInfo: () => () => {},
  };
}

// A connected player. `vote` is the Choice index, or null. `colour` is the Brush colour, or null.
function player(slot: number, vote: number | null, colour: number | null = null): HostPlayer {
  const brush =
    colour === null ? null : { x: 0.5, y: 0.5, down: false, colour, size: 1 };
  return { id: slot + 1, name: `P${String(slot)}`, slot, brush, vote };
}

function mount(): { root: HTMLElement; update(v: PickViewState): void } {
  const view = createPickView({ doc: document, shell: shellWithoutRoom() });
  document.body.replaceChildren(view.element);
  return { root: view.element, update: (v) => view.update(v) };
}

function cards(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(".hc-card")];
}

function dotsOf(card: HTMLElement): HTMLElement[] {
  return [...card.querySelectorAll<HTMLElement>(".hc-dot")];
}

// The colour as the DOM stores it, so the test compares like with like.
function storedColour(hex: string): string {
  const probe = document.createElement("span");
  probe.style.backgroundColor = hex;
  return probe.style.backgroundColor;
}

describe("Pick view", () => {
  it("shows the 7 Picture cards in list order", () => {
    const { root, update } = mount();
    update({ secondsLeft: null, players: [] });

    const list = cards(root);
    expect(list).toHaveLength(PICTURES.length);
    expect(list.map((c) => c.querySelector(".hc-card-name")?.textContent)).toEqual(
      PICTURES.map((p) => p.name),
    );
  });

  it("shows one vote dot per counted vote, in the voter's colour", () => {
    const { root, update } = mount();
    update({
      secondsLeft: 9,
      players: [player(0, 2, 3), player(1, 2, 5), player(2, 4, null), player(3, null, 1)],
    });

    const list = cards(root);
    expect(dotsOf(list[2]!)).toHaveLength(2);
    expect(dotsOf(list[2]!).map((d) => d.style.backgroundColor)).toEqual([
      storedColour(COLOURS[3].hex),
      storedColour(COLOURS[5].hex),
    ]);
    // A voter with no Brush yet uses the colour of its slot (slot 2 gives colour 2).
    expect(dotsOf(list[4]!).map((d) => d.style.backgroundColor)).toEqual([
      storedColour(COLOURS[2].hex),
    ]);
    // A player who has not voted adds no dot.
    expect(list.reduce((n, c) => n + dotsOf(c).length, 0)).toBe(3);
  });

  it("marks the lead cards with the lead class", () => {
    const { root, update } = mount();
    update({
      secondsLeft: 5,
      players: [player(0, 0), player(1, 0), player(2, 4), player(3, 4), player(4, 6)],
    });

    const lead = cards(root)
      .map((c, i) => ({ i, lead: c.classList.contains("lead") }))
      .filter((x) => x.lead)
      .map((x) => x.i);
    expect(lead).toEqual([0, 4]);
  });

  it("shows Waiting for a vote with no number before the first vote", () => {
    const { root, update } = mount();
    update({ secondsLeft: null, players: [] });

    expect(root.querySelector(".hc-count-label")?.textContent).toBe("Waiting for a vote");
    const num = root.querySelector<HTMLElement>(".hc-count-num");
    expect(num?.hidden).toBe(true);
    expect(num?.textContent).toBe("");
  });

  it("shows Voting ends in and the whole seconds left after the first vote", () => {
    const { root, update } = mount();
    update({ secondsLeft: 7, players: [player(0, 1)] });

    expect(root.querySelector(".hc-count-label")?.textContent).toBe("Voting ends in");
    const num = root.querySelector<HTMLElement>(".hc-count-num");
    expect(num?.hidden).toBe(false);
    expect(num?.textContent).toBe("7");
  });

  it("puts the Pick stage in the hc-stage-lobby class", () => {
    const { root } = mount();
    expect(root.classList.contains("hc-stage")).toBe(true);
    expect(root.classList.contains("hc-stage-lobby")).toBe(true);
  });
});
