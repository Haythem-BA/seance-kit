// The Screen part of Haunted Canvas. It runs the Canvas_Host and shows the view of the phase: the
// Pick view in phase "vote", and the Paint view in phase "paint". The frame loop runs only in phase
// "paint". The shell draws the Room_Code and QR code in both views.

import { createCanvasHost } from "./host/canvas-host.ts";
import type { HostLink } from "./host/canvas-host.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectScreenStyle } from "./look/screen-style.ts";
import { createPaintView } from "./screen/paint-view.ts";
import { createPickView } from "./screen/pick-view.ts";
import type { PickShell } from "./screen/pick-view.ts";
import { applyFit, fitStage } from "./screen/stage.ts";

/** The part of the Screen_Shell this game uses. A structural copy of the shell's own type. */
export type ShellPart = PickShell;

// The fields match the page entry (clients/screen/haunted-canvas.ts), like GhostRunScreenParts.
export type HauntedCanvasScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: HostLink;
  wsUrl: string;
  shell: ShellPart;
};

export function mountHauntedCanvasScreen(parts: HauntedCanvasScreenParts): { dispose(): void } {
  const { doc, win, app, link, shell } = parts;

  injectScreenStyle(doc);
  void ensureFonts(doc);

  const host = createCanvasHost({
    link,
    now: () => win.performance.now(),
    every: (ms, fn) => {
      const id = win.setInterval(fn, ms);
      return () => win.clearInterval(id);
    },
    random: Math.random,
  });

  const pick = createPickView({ doc, shell });
  const paint = createPaintView({ doc, shell, host });

  // The stage shown now. The fit is applied to it on each phase change and each resize.
  let shown: HTMLElement | null = null;
  let shownPhase: "vote" | "paint" | null = null;
  let lastClears = host.view.clears;
  let loopId: number | null = null;

  function fit(): void {
    if (shown === null) return;
    applyFit(shown, fitStage(win.innerWidth, win.innerHeight));
  }

  // One animation frame per call, and the next frame is requested only while the loop runs.
  function step(time: number): void {
    paint.frame(time);
    loopId = win.requestAnimationFrame(step);
  }

  function startLoop(): void {
    if (loopId !== null) return;
    paint.resetTracking();
    loopId = win.requestAnimationFrame(step);
  }

  function stopLoop(): void {
    if (loopId === null) return;
    win.cancelAnimationFrame(loopId);
    loopId = null;
  }

  // The phase decides which stage is attached and whether the frame loop runs.
  function render(): void {
    const view = host.view;
    if (view.phase !== shownPhase) {
      shownPhase = view.phase;
      if (view.phase === "vote") {
        shown = pick.element;
        stopLoop();
      } else {
        shown = paint.element;
        startLoop();
      }
      app.replaceChildren(shown);
      fit();
    }
    // Clear all and New picture both raise `clears`, so the Paint_Layer is emptied on each.
    if (view.clears !== lastClears) {
      lastClears = view.clears;
      paint.clear();
    }
    if (view.phase === "vote") pick.update(view);
    else paint.sync();
  }

  const stopChange = host.onChange(render);
  win.addEventListener("resize", fit);
  render();

  return {
    dispose() {
      stopLoop();
      win.removeEventListener("resize", fit);
      stopChange();
      pick.dispose();
      paint.dispose();
      host.dispose();
    },
  };
}
