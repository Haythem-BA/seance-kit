import { describe, expect, it } from "vitest";
import { createStage, viewRect } from "./stage.ts";
import { LOBBY_ART, PALETTE, SCENE } from "../theme.ts";

// A stub document that only makes elements with a plain style object. happy-dom's CSS parser drops
// the 8-digit hex shade and the multi-layer gradient, so the tests read the exact text.
const stubDoc = {
  createElement: () => ({ style: { background: "" } as Record<string, string> }),
} as unknown as Document;

describe("createStage", () => {
  it("keeps the denim background with no picture when no option is given", () => {
    const background = createStage(stubDoc).style.background;

    expect(background).toContain(PALETTE.denim);
    expect(background).not.toContain("url(");
  });

  it("paints six star dots over the denim sky for the end stage (design section 2)", () => {
    const background = createStage(stubDoc).style.background;

    expect(background.split(PALETTE.star)).toHaveLength(7);
    expect(background).toContain("radial-gradient(2px 2px at 12% 18%");
    expect(background.endsWith(`, ${PALETTE.denim}`)).toBe(true);
  });

  it("has no felt dot pattern any more", () => {
    const background = createStage(stubDoc).style.background;

    expect(background).not.toContain("7px 7px");
    expect(background).not.toContain("rgba(255, 255, 255, 0.06)");
    expect(background).not.toContain("rgba(0, 0, 0, 0.08)");
  });

  it("is transparent with the art option, so the page draws the picture once", () => {
    const background = createStage(stubDoc, { art: LOBBY_ART }).style.background;

    expect(background).toBe("transparent");
    expect(background).not.toContain("url(");
    expect(background).not.toContain(PALETTE.denim);
  });
});

describe("viewRect", () => {
  // toBeCloseTo: the fit maths can leave a -0 or a rounding step, which is the same place.
  it("is the Scene for a 16:9 window", () => {
    const v = viewRect(1920, 1080);

    expect(v.x0).toBeCloseTo(0);
    expect(v.y0).toBeCloseTo(0);
    expect(v.x1).toBeCloseTo(SCENE.width);
    expect(v.y1).toBeCloseTo(SCENE.height);
  });

  it("grows in x only, centred, for a wide window", () => {
    const v = viewRect(2560, 1080);

    expect(v.x0).toBeLessThan(0);
    expect(v.x1).toBeGreaterThan(SCENE.width);
    expect(v.y0).toBeCloseTo(0);
    expect(v.y1).toBeCloseTo(SCENE.height);
    expect(v.x0).toBeCloseTo(SCENE.width - v.x1);
  });

  it("grows in y only for a tall window", () => {
    const v = viewRect(1000, 1000);

    expect(v.x0).toBeCloseTo(0);
    expect(v.x1).toBeCloseTo(SCENE.width);
    expect(v.y0).toBeLessThan(0);
    expect(v.y1).toBeGreaterThan(SCENE.height);
    expect(v.y0).toBeCloseTo(SCENE.height - v.y1);
  });

  it("always contains the Scene", () => {
    for (const [w, h] of [
      [1920, 1080],
      [2560, 1080],
      [1000, 1000],
      [800, 1200],
      [390, 844],
    ] as const) {
      const v = viewRect(w, h);

      expect(v.x0).toBeLessThanOrEqual(1e-6);
      expect(v.y0).toBeLessThanOrEqual(1e-6);
      expect(v.x1).toBeGreaterThanOrEqual(SCENE.width - 1e-6);
      expect(v.y1).toBeGreaterThanOrEqual(SCENE.height - 1e-6);
    }
  });
});
