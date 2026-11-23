// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { CANVAS_H, CANVAS_W } from "../constants.ts";
import type { CanvasView } from "../host/canvas-host.ts";
import type { Brush } from "../rules/brush.ts";
import { createPaintView } from "./paint-view.ts";
import type { PaintHost } from "./paint-view.ts";
import type { PickShell } from "./pick-view.ts";

// A shell with no room. drawQr is a spy, so no QR is encoded.
function shellWithoutRoom(): PickShell {
  return {
    drawQr: vi.fn(),
    info: () => ({ room: null }),
    onInfo: () => () => {},
  };
}

// A fake host with one player (id 1, slot 0). `brush` is the latest Brush: the host reads it
// through `brush(id)` each frame, and `view.players` carries the same value for `sync()`.
function fakeHost(initial: Brush): { host: PaintHost; setBrush(b: Brush): void } {
  let current = initial;
  const view: CanvasView = {
    phase: "paint",
    voteId: 1,
    secondsLeft: null,
    pic: 0,
    players: [{ id: 1, name: "Ann", slot: 0, brush: current, vote: null }],
    clears: 0,
  };
  const host: PaintHost = {
    view,
    brush: (id: number) => (id === 1 ? current : null),
    newPicture: vi.fn(),
    clearAll: vi.fn(),
  };
  return {
    host,
    setBrush(b: Brush) {
      current = b;
      view.players = [{ id: 1, name: "Ann", slot: 0, brush: b, vote: null }];
    },
  };
}

function dotOf(root: HTMLElement): HTMLElement {
  const dot = root.querySelector<HTMLElement>(".hc-player-dot");
  if (dot === null) throw new Error("no dot");
  return dot;
}

describe("Paint view screen dot", () => {
  it("puts the dot on the Brush position after sync and one frame", () => {
    const { host } = fakeHost({ x: 0.25, y: 0.5, down: false, colour: 0, size: 1 });
    const view = createPaintView({ doc: document, shell: shellWithoutRoom(), host });

    view.sync();
    view.frame(0);

    const dot = dotOf(view.element);
    expect(parseFloat(dot.style.left)).toBeCloseTo(0.25 * CANVAS_W, 6);
    expect(parseFloat(dot.style.top)).toBeCloseTo(0.5 * CANVAS_H, 6);
    view.dispose();
  });

  it("moves the dot to the new Brush position in the next frame, not part of the way", () => {
    const fake = fakeHost({ x: 0.25, y: 0.5, down: false, colour: 0, size: 1 });
    const view = createPaintView({ doc: document, shell: shellWithoutRoom(), host: fake.host });

    view.sync();
    view.frame(0);

    fake.setBrush({ x: 0.6, y: 0.3, down: false, colour: 0, size: 1 });
    view.sync();
    view.frame(16);

    const dot = dotOf(view.element);
    expect(parseFloat(dot.style.left)).toBeCloseTo(0.6 * CANVAS_W, 6);
    expect(parseFloat(dot.style.top)).toBeCloseTo(0.3 * CANVAS_H, 6);
    view.dispose();
  });
});
