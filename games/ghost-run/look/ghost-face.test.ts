// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { GHOST_FACE, GHOST_OUTLINE, ghostFaceSvg } from "./ghost-face.ts";
import { GHOST_BODY_PATH, PALETTE } from "../theme.ts";

describe("ghostFaceSvg", () => {
  it("returns the nine SVG children of one ghost in order", () => {
    const els = ghostFaceSvg(document, "#ff6b6b", GHOST_OUTLINE.seat);
    // Body, highlight, two eyes (ellipse and dot each), smile, two cheeks.
    expect(els.map((el) => el.tagName)).toEqual([
      "path",
      "path",
      "ellipse",
      "circle",
      "ellipse",
      "circle",
      "path",
      "circle",
      "circle",
    ]);
  });

  it("passes the body fill and outline width through to the body path", () => {
    const [body] = ghostFaceSvg(document, "#4fd8a8", 2.8);
    expect(body.getAttribute("d")).toBe(GHOST_BODY_PATH);
    expect(body.getAttribute("fill")).toBe("#4fd8a8");
    expect(body.getAttribute("stroke")).toBe(PALETTE.ink);
    expect(body.getAttribute("stroke-width")).toBe("2.8");
    expect(body.getAttribute("stroke-linejoin")).toBe("round");
  });

  it("draws the eyes and cheeks from GHOST_FACE", () => {
    const els = ghostFaceSvg(document, "#ffffff", GHOST_OUTLINE.run);
    const [, , eyeA, dotA, eyeB, , , cheekA] = els;
    expect(eyeA.getAttribute("cx")).toBe(String(GHOST_FACE.eyeX[0]));
    expect(eyeA.getAttribute("cy")).toBe(String(GHOST_FACE.eyeY));
    expect(eyeA.getAttribute("rx")).toBe(String(GHOST_FACE.eyeRx));
    expect(eyeB.getAttribute("cx")).toBe(String(GHOST_FACE.eyeX[1]));
    expect(dotA.getAttribute("r")).toBe(String(GHOST_FACE.dotR));
    expect(cheekA.getAttribute("cx")).toBe(String(GHOST_FACE.cheeks[0][0]));
    expect(cheekA.getAttribute("opacity")).toBe("0.7");
  });

  it("uses GHOST_OUTLINE.badge when the phone badge asks for it", () => {
    const [body] = ghostFaceSvg(document, PALETTE.linen, GHOST_OUTLINE.badge);
    expect(body.getAttribute("stroke-width")).toBe("3");
  });
});
