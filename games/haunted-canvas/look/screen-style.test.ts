// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { CanvasHost } from "../host/canvas-host.ts";
import { createPaintView } from "../screen/paint-view.ts";
import type { PaintHost } from "../screen/paint-view.ts";
import type { PickShell } from "../screen/pick-view.ts";
import { LOBBY_ART_PATH, PALETTE } from "../theme.ts";
import { screenStyleText } from "./screen-style.ts";

const shell: PickShell = {
  drawQr: vi.fn(),
  info: () => ({ room: null }),
  onInfo: () => () => {},
};

// The paint view only reads the host when a button is clicked or a frame runs, so the
// creation test needs no working host.
const host: PaintHost = {
  view: vi.fn() as unknown as CanvasHost["view"],
  brush: vi.fn(),
  newPicture: vi.fn(),
  clearAll: vi.fn(),
};

/** The body of the CSS rule whose selector line starts with `selector`, or "" when there is none. */
function ruleBody(css: string, selector: string): string {
  const padded = `\n${css}`;
  const start = padded.indexOf(`\n${selector} {`);
  if (start === -1) return "";
  const open = padded.indexOf("{", start);
  const close = padded.indexOf("}", open);
  return padded.slice(open + 1, close);
}

describe("Haunted Canvas screen look (Requirements 4.1 to 4.5, 5.4)", () => {
  it("styles the Pick stage lobby with the Lobby_Art picture", () => {
    const css = screenStyleText();
    expect(css).toContain(".hc-stage-lobby");
    expect(css).toContain(`url("${LOBBY_ART_PATH}")`);
    expect(css).toContain("html:has(.hc-stage-lobby)");
  });

  it("draws the picture once, on the page, and the stage is transparent (task 6)", () => {
    const css = screenStyleText();
    const pageRule = ruleBody(css, "html:has(.hc-stage-lobby)");
    const stageRule = ruleBody(css, ".hc-stage.hc-stage-lobby");

    expect(pageRule).toContain(`url("${LOBBY_ART_PATH}")`);
    expect(stageRule.trim()).toBe("background: transparent;");
    expect(css.split(LOBBY_ART_PATH).length - 1).toBe(1);
  });

  it("does not put hc-stage-lobby on the Paint stage", () => {
    const paint = createPaintView({ doc: document, shell, host });
    expect(paint.element.classList.contains("hc-stage-paint")).toBe(true);
    expect(paint.element.classList.contains("hc-stage-lobby")).toBe(false);
  });
});

describe("Haunted Canvas screen CSS (Requirements 2.4, 3.1 to 3.9, 5.2, 5.4)", () => {
  it("keeps the first page rules and the Lobby_Art rules", () => {
    const css = screenStyleText();
    expect(ruleBody(css, "html, body")).toContain("height: 100%;");
    expect(ruleBody(css, "html")).toContain(`background: ${PALETTE.page};`);
    expect(ruleBody(css, "html:has(.hc-stage-paint)")).toContain(`background: ${PALETTE.paintBg};`);
    expect(ruleBody(css, "[hidden]")).toContain("display: none !important;");
    expect(ruleBody(css, ".hc-stage")).toContain("position: fixed;");
    expect(ruleBody(css, "html:has(.hc-stage-lobby)")).toContain(PALETTE.lobbyShade);
  });

  it("gives the Lead_Card the moon ring and the tint background", () => {
    const lead = ruleBody(screenStyleText(), ".hc-card.lead");
    expect(lead).toContain(`border-color: ${PALETTE.moon};`);
    expect(lead).toContain(`background: ${PALETTE.tint};`);
  });

  it("colours the six Vote_Card icons by position", () => {
    const css = screenStyleText();
    const icons = [
      PALETTE.picPumpkin,
      PALETTE.picGhost,
      PALETTE.picBat,
      PALETTE.picHouse,
      PALETTE.picCat,
      PALETTE.picHat,
    ];
    icons.forEach((colour, index) => {
      expect(ruleBody(css, `.hc-card:nth-child(${index + 1}) svg`)).toContain(`stroke: ${colour};`);
    });
  });

  it("draws the Canvas_Area outline in ink", () => {
    const area = ruleBody(screenStyleText(), ".hc-canvas-area");
    expect(area).toContain(`box-shadow: 0 0 0 5px ${PALETTE.ink},`);
  });

  it("starts the ui font stack with Fredoka", () => {
    const body = ruleBody(screenStyleText(), "html, body");
    expect(body).toContain("font-family: 'Fredoka', 'Trebuchet MS', sans-serif;");
  });

  it("has no weight 800, because Fredoka has none", () => {
    expect(screenStyleText()).not.toMatch(/font-weight:\s*800/);
  });

  it("has no motion: no animation, transition or keyframes", () => {
    const css = screenStyleText();
    expect(css).not.toMatch(/animation/);
    expect(css).not.toMatch(/transition/);
    expect(css).not.toMatch(/@keyframes/);
  });

  it("uses only theme colours: every hex and rgba() value is a PALETTE value", () => {
    const css = screenStyleText();
    const colours = [...css.matchAll(/#[0-9a-fA-F]{6}\b|rgba\([^)]*\)/g)].map((m) => m[0]);
    const palette: readonly string[] = Object.values(PALETTE);
    expect(colours.length).toBeGreaterThan(0);
    for (const colour of colours) {
      expect(palette).toContain(colour);
    }
  });
});
