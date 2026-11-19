// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { PALETTE, SEAT_COLOURS, SEAT_NAMES } from "../theme.ts";
import { showEnd, showPlay, showReady, showSnagged, showWatch } from "./views.ts";
import type { GhostIndex, RoundEnd } from "./text.ts";

const POSITIONS = ["1st in the row", "2nd in the row", "3rd in the row", "4th in the row"];

function newView(): HTMLElement {
  return document.createElement("div");
}

describe("showReady", () => {
  it("shows the ghost text and the I'M READY badge, and no button", () => {
    const view = newView();
    showReady(view);
    expect(view.textContent).toContain("YOU ARE A GHOST");
    expect(view.textContent).toContain("I'M READY");
    expect(view.querySelectorAll("button")).toHaveLength(0);
  });

  it("shows an inline SVG ghost badge in linen", () => {
    const view = newView();
    showReady(view);
    const path = view.querySelector("svg.ghost-badge path");
    expect(path).not.toBeNull();
    expect(path?.getAttribute("fill")).toBe(PALETTE.linen);
  });

  it("draws two ink eyes with two linen dots each in the badge", () => {
    const view = newView();
    showReady(view);
    const eyes = view.querySelector("svg.ghost-badge g");
    expect(eyes).not.toBeNull();
    const circles = Array.from(eyes?.querySelectorAll("circle") ?? []).map((c) => ({
      cx: Number(c.getAttribute("cx")),
      cy: Number(c.getAttribute("cy")),
      r: Number(c.getAttribute("r")),
      fill: c.getAttribute("fill"),
    }));
    expect(circles).toEqual([
      { cx: 21, cy: 29, r: 5.6, fill: PALETTE.ink },
      { cx: 19.3, cy: 29, r: 1, fill: PALETTE.linen },
      { cx: 22.7, cy: 29, r: 1, fill: PALETTE.linen },
      { cx: 39, cy: 29, r: 5.6, fill: PALETTE.ink },
      { cx: 37.3, cy: 29, r: 1, fill: PALETTE.linen },
      { cx: 40.7, cy: 29, r: 1, fill: PALETTE.linen },
    ]);
  });
});

describe("showPlay", () => {
  it.each([0, 1, 2, 3] as const)("shows the position text for ghost %i", (ghost: GhostIndex) => {
    const view = newView();
    showPlay(view, ghost, "tap");
    expect(view.querySelector("h2")?.textContent).toBe(POSITIONS[ghost]);
  });

  it.each([0, 1, 2, 3] as const)("fills the ghost badge with the seat colour for ghost %i", (ghost: GhostIndex) => {
    const view = newView();
    showPlay(view, ghost, "flick");
    expect(view.querySelector("svg.ghost-badge path")?.getAttribute("fill")).toBe(SEAT_COLOURS[ghost]);
  });

  it("in flick mode shows the flick text and a linen up-arrow", () => {
    const view = newView();
    showPlay(view, 0, "flick");
    expect(view.textContent).toContain("FLICK UP to jump");
    expect(view.textContent).not.toContain("TAP TO JUMP");
    const arrow = view.querySelector("svg.flick-arrow polygon");
    expect(arrow).not.toBeNull();
    expect(arrow?.getAttribute("fill")).toBe(PALETTE.linen);
  });

  it("in tap mode shows TAP TO JUMP and no arrow or flick text", () => {
    const view = newView();
    showPlay(view, 0, "tap");
    expect(view.textContent).toContain("TAP TO JUMP");
    expect(view.textContent).not.toContain("FLICK UP");
    expect(view.querySelector("svg.flick-arrow")).toBeNull();
  });

  it("replaces the previous view content instead of adding to it", () => {
    const view = newView();
    showReady(view);
    showPlay(view, 2, "tap");
    expect(view.textContent).not.toContain("YOU ARE A GHOST");
    expect(view.querySelectorAll("svg.ghost-badge")).toHaveLength(1);
  });
});

describe("showSnagged", () => {
  it("shows SNAGGED! and the hauling text", () => {
    const view = newView();
    showSnagged(view);
    expect(view.querySelector("h2")?.textContent).toBe("SNAGGED!");
    expect(view.querySelector("p")?.textContent).toBe("The team is hauling you over");
  });

  it("shows an inline SVG knot in linen and ink", () => {
    const view = newView();
    showSnagged(view);
    const knot = view.querySelector("svg.snag-knot");
    expect(knot).not.toBeNull();
    const colours = Array.from(knot?.querySelectorAll("path") ?? []).map((p) => p.getAttribute("stroke"));
    expect(colours).toEqual([PALETTE.ink, PALETTE.linen]);
  });

  it("shows no seat name and no buttons", () => {
    const view = newView();
    showSnagged(view);
    for (const name of SEAT_NAMES) expect(view.textContent).not.toContain(name);
    expect(view.querySelectorAll("button")).toHaveLength(0);
  });

  it("replaces the Play view content", () => {
    const view = newView();
    showPlay(view, 0, "tap");
    showSnagged(view);
    expect(view.textContent).not.toContain("TAP TO JUMP");
    expect(view.querySelectorAll("svg.ghost-badge")).toHaveLength(0);
  });
});

describe("message text is never set through innerHTML", () => {
  it("showReady and showPlay set text with textContent only", () => {
    const view = newView();
    const spy = vi.spyOn(view, "innerHTML", "set");
    showReady(view);
    showPlay(view, 1, "flick");
    showPlay(view, 3, "tap");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("showWatch", () => {
  it("shows the watch text", () => {
    const view = newView();
    showWatch(view);
    expect(view.textContent).toBe("You are watching this round");
  });
});

describe("showEnd", () => {
  const escaped: RoundEnd = { title: "ESCAPED!", distance: "42", snags: "3" };
  const caught: RoundEnd = { title: "CAUGHT!", distance: "7", snags: "0" };

  it("shows the ESCAPED title", () => {
    const view = newView();
    showEnd(view, escaped);
    expect(view.querySelector("h2")?.textContent).toBe("ESCAPED!");
  });

  it("shows the CAUGHT title", () => {
    const view = newView();
    showEnd(view, caught);
    expect(view.querySelector("h2")?.textContent).toBe("CAUGHT!");
  });

  it("shows the distance with the m run label and the snags with the snags label", () => {
    const view = newView();
    showEnd(view, escaped);
    expect(view.querySelector(".end-distance")?.textContent).toBe("42 m run");
    expect(view.querySelector(".end-snags")?.textContent).toBe("3 snags");
  });

  it("with a null title (an unknown outcome) leaves the current view as it is", () => {
    const view = newView();
    showPlay(view, 0, "tap");
    const before = view.innerHTML;
    showEnd(view, { title: null, distance: "1", snags: "1" });
    expect(view.innerHTML).toBe(before);
  });

  it("shows markup in the formatted strings as literal text and creates no elements", () => {
    const view = newView();
    showEnd(view, { title: "ESCAPED!", distance: "<b>9</b>", snags: "<img src=x>" });
    expect(view.querySelector(".end-distance")?.textContent).toBe("<b>9</b> m run");
    expect(view.querySelector(".end-snags")?.textContent).toBe("<img src=x> snags");
    expect(view.querySelectorAll("b, img")).toHaveLength(0);
  });
});
