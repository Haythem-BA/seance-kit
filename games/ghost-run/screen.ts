// Ghost Run Game_Screen stub. It runs a Round_Host and shows the state as text and buttons only.
// It creates no <canvas> and calls no canvas API. The shell draws the room code and QR code.
// This is the only file in games/ghost-run/ that imports kit/phantoms (as a value).

import { Phantom } from "../../kit/phantoms/phantom.ts";
import { createRoundHost } from "./host/round-host.ts";
import type { HostLink, HostView } from "./host/round-host.ts";

export type GhostRunScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: HostLink;
  wsUrl: string;
};

export function mountGhostRunScreen(parts: GhostRunScreenParts): { dispose(): void } {
  const { doc, win, app, link } = parts;

  const host = createRoundHost({
    link,
    now: () => win.performance.now(),
    every: (ms, fn) => {
      const id = win.setInterval(fn, ms);
      return () => win.clearInterval(id);
    },
    random: Math.random,
    newPhantom: () => new Phantom({ url: parts.wsUrl }),
  });

  const text = (line: string): HTMLElement => {
    const p = doc.createElement("p");
    p.textContent = line;
    return p;
  };

  const button = (label: string, onPress: () => void): HTMLButtonElement => {
    const b = doc.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", onPress);
    return b;
  };

  function render(v: HostView): void {
    const nodes: HTMLElement[] = [];
    if (v.phase === "lobby") {
      nodes.push(text(`Phones connected: ${v.humans}`));
      nodes.push(button("Start", () => void host.start()));
      if (v.waiting) nodes.push(text("Waiting for the ghosts to join."));
      if (v.joinFailed) nodes.push(text("The ghosts could not join. Press Start to try again."));
    } else if (v.phase === "playing" && v.state !== null) {
      const s = v.state;
      nodes.push(text(`Round clock: ${s.time.toFixed(2)} s`));
      nodes.push(text(`Gap: ${s.gap.toFixed(1)} m`));
      nodes.push(text(`Distance: ${s.distance.toFixed(1)} m`));
    } else if (v.phase === "ended" && v.state !== null && v.state.result !== null) {
      const r = v.state.result;
      nodes.push(text(`Outcome: ${r.outcome}`));
      nodes.push(text(`Distance: ${r.distance.toFixed(1)} m`));
      nodes.push(text(`Clean waves: ${r.cleanWaves}`));
      nodes.push(text(`Snags: ${r.snags}`));
      nodes.push(button("Another run", () => host.playAgain()));
    }
    app.replaceChildren(...nodes);
  }

  render(host.view);
  const cancel = host.onChange(() => render(host.view));

  return {
    dispose() {
      cancel();
      host.dispose();
      app.replaceChildren();
    },
  };
}
