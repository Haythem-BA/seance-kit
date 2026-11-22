// The Screen part of Haunted Canvas. It runs the Canvas_Host and shows the view of the phase: the
// Pick view in phase "vote", and an empty stage in phase "paint" until the Paint view (task 3.2).
// The shell draws the Room_Code and QR code in the Pick view.

import { createCanvasHost } from "./host/canvas-host.ts";
import type { HostLink } from "./host/canvas-host.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectScreenStyle } from "./look/screen-style.ts";
import { createPickView } from "./screen/pick-view.ts";
import type { PickShell } from "./screen/pick-view.ts";
import { applyFit, createStageElement, fitStage } from "./screen/stage.ts";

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
  let paintStage: HTMLElement | null = null;
  // The stage shown now. The fit is applied to it on each phase change and each resize.
  let shown: HTMLElement | null = null;
  let shownPhase: "vote" | "paint" | null = null;

  function fit(): void {
    if (shown === null) return;
    applyFit(shown, fitStage(win.innerWidth, win.innerHeight));
  }

  // The phase decides which stage is attached. The DOM changes only when the phase changes.
  function render(): void {
    const view = host.view;
    if (view.phase !== shownPhase) {
      shownPhase = view.phase;
      if (view.phase === "vote") {
        shown = pick.element;
      } else {
        paintStage ??= createStageElement(doc);
        shown = paintStage;
      }
      app.replaceChildren(shown);
      fit();
    }
    if (view.phase === "vote") pick.update(view);
  }

  const stopChange = host.onChange(render);
  win.addEventListener("resize", fit);
  render();

  return {
    dispose() {
      win.removeEventListener("resize", fit);
      stopChange();
      pick.dispose();
      host.dispose();
    },
  };
}
