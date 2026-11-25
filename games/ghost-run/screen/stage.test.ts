import { describe, expect, it } from "vitest";
import { createStage } from "./stage.ts";
import { LOBBY_ART, PALETTE } from "../theme.ts";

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
