// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { CanvasHost } from "../host/canvas-host.ts";
import { createPaintView } from "../screen/paint-view.ts";
import type { PaintHost } from "../screen/paint-view.ts";
import type { PickShell } from "../screen/pick-view.ts";
import { LOBBY_ART_PATH } from "../theme.ts";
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

describe("Haunted Canvas screen look (Requirements 4.1 to 4.5, 5.4)", () => {
  it("styles the Pick stage lobby with the Lobby_Art picture", () => {
    const css = screenStyleText();
    expect(css).toContain(".hc-stage-lobby");
    expect(css).toContain(`url("${LOBBY_ART_PATH}")`);
    expect(css).toContain("html:has(.hc-stage-lobby)");
  });

  it("does not put hc-stage-lobby on the Paint stage", () => {
    const paint = createPaintView({ doc: document, shell, host });
    expect(paint.element.classList.contains("hc-stage-paint")).toBe(true);
    expect(paint.element.classList.contains("hc-stage-lobby")).toBe(false);
  });
});
