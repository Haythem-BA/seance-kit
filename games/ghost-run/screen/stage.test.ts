import { describe, expect, it } from "vitest";
import { createStage } from "./stage.ts";
import { LOBBY_ART, PALETTE } from "../theme.ts";

// A stub document that only makes elements with a plain style object. happy-dom's CSS parser drops
// the 8-digit hex shade and the multi-layer denim gradient, so the tests read the exact text.
const stubDoc = {
  createElement: () => ({ style: { background: "" } as Record<string, string> }),
} as unknown as Document;

describe("createStage (Requirement 3.4)", () => {
  it("keeps the denim background with no picture when no option is given", () => {
    const background = createStage(stubDoc).style.background;

    expect(background).toContain(PALETTE.denim);
    expect(background).not.toContain("url(");
  });

  it("draws the shade over the picture, covering the stage, with the art option", () => {
    const background = createStage(stubDoc, { art: LOBBY_ART }).style.background;

    expect(background).toBe(
      `linear-gradient(${LOBBY_ART.shade}, ${LOBBY_ART.shade}), url("${LOBBY_ART.path}") center / cover no-repeat`,
    );
    expect(background).not.toContain(PALETTE.denim);
  });
});
