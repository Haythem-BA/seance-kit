// Ghost Run Game_Screen. It runs a Round_Host and shows the state. The lobby is the DOM view in
// screen/lobby-view.ts. The end screen is still text and buttons (a stub until task 8). The play view
// draws the scene on a canvas that is fitted to the window. A requestAnimationFrame loop runs only
// while the phase is `playing`. The shell draws the room code and QR code. This is the only file in
// games/ghost-run/ that imports kit/phantoms (as a value).

import { Phantom } from "../../kit/phantoms/phantom.ts";
import { createRoundHost } from "./host/round-host.ts";
import type { HostLink, HostPhase, HostView } from "./host/round-host.ts";
import type { RoundState } from "./rules/step.ts";
import { ensureFonts } from "./look/fonts.ts";
import { flashLevel, snagStartsFlash } from "./look/flash.ts";
import { injectPageStyle } from "./look/look.ts";
import { drawBackdrop, makeFeltTile } from "./screen/draw-scene.ts";
import { drawGhosts, drawThread } from "./screen/draw-ghosts.ts";
import { drawHud, drawObstacles, drawSnagTint } from "./screen/draw-hud.ts";
import { drawBigShroud } from "./screen/draw-shroud.ts";
import { frameDeltaMs, ghostNames, scrollStep, smoothStep, snagOf } from "./screen/frame.ts";
import { createLobbyView } from "./screen/lobby-view.ts";
import { fitScene } from "./screen/stage.ts";
import { SCENE } from "./theme.ts";

/** The part of the Screen_Shell this game uses. A structural copy of the shell's own type. */
export type ShellPart = {
  drawQr(canvas: HTMLCanvasElement, text: string): void;
  info(): { room: { code: string; url: string } | null };
  onInfo(fn: () => void): () => void;
};

export type GhostRunScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: HostLink;
  wsUrl: string;
  shell: ShellPart;
};

/** True while the Front_Ghost (ghost 0) is in a Snag_Visual at the round time of `s`. */
function frontSnag(s: RoundState): boolean {
  return s.course.some((o, i) => snagOf(s.credits[i] ?? [], 0, o.t0, s.time));
}

export function mountGhostRunScreen(parts: GhostRunScreenParts): { dispose(): void } {
  const { doc, win, app, link } = parts;

  injectPageStyle(doc);
  void ensureFonts(doc);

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

  const canvas = doc.createElement("canvas");
  canvas.style.position = "fixed";
  const felt = makeFeltTile(doc);

  const lobby = createLobbyView({ doc, win, shell: parts.shell, host });

  // The overlay holds the lobby and end text and buttons. The play view does not use it.
  const overlay = doc.createElement("div");
  overlay.style.position = "relative";
  overlay.style.zIndex = "1";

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

  /**
   * Fits the canvas to the window. The 960 x 540 scene is scaled to fit, centred, and the rest of
   * the window shows the denim page background. The pixel size follows the device pixel ratio.
   */
  function fitCanvas(): void {
    const fit = fitScene(win.innerWidth, win.innerHeight);
    const cssW = SCENE.width * fit.scale;
    const cssH = SCENE.height * fit.scale;
    canvas.style.width = `${String(cssW)}px`;
    canvas.style.height = `${String(cssH)}px`;
    canvas.style.left = `${String(fit.left)}px`;
    canvas.style.top = `${String(fit.top)}px`;
    const dpr = win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (pw > 0 && ph > 0 && (canvas.width !== pw || canvas.height !== ph)) {
      canvas.width = pw;
      canvas.height = ph;
    }
  }

  /** The end stub nodes for the current view. The end view replaces them in task 8. */
  function stubNodes(v: HostView): HTMLElement[] {
    const nodes: HTMLElement[] = [];
    if (v.phase === "ended" && v.state !== null && v.state.result !== null) {
      const r = v.state.result;
      nodes.push(text(`Outcome: ${r.outcome}`));
      nodes.push(text(`Distance: ${r.distance.toFixed(1)} m`));
      nodes.push(text(`Clean waves: ${r.cleanWaves}`));
      nodes.push(text(`Snags: ${r.snags}`));
      nodes.push(button("Another run", () => host.playAgain()));
    }
    return nodes;
  }

  // The name of each ghost, taken once when the phase becomes `playing` (design, Decision 1).
  let ghostNameList: string[] = [];
  // The phase the DOM shows. app.replaceChildren runs only when this changes.
  let shownPhase: HostPhase | null = null;

  /** The ghost names for the connected Players, one entry per seat (Requirement 6.7). */
  function seatNames(v: HostView): string[] {
    return ghostNames(
      link.players.filter((p) => p.st === "connected"),
      v.humans,
    );
  }

  function render(v: HostView): void {
    if (v.phase !== shownPhase) {
      shownPhase = v.phase;
      if (v.phase === "playing") {
        ghostNameList = seatNames(v);
        overlay.replaceChildren();
        fitCanvas();
        app.replaceChildren(canvas);
      } else if (v.phase === "lobby") {
        app.replaceChildren(lobby.element);
      } else {
        app.replaceChildren(overlay);
      }
    }

    if (v.phase === "lobby") {
      lobby.update(v, seatNames(v));
    } else if (v.phase === "ended") {
      overlay.replaceChildren(...stubNodes(v));
    }
  }

  // Motion state of the play view. resetRound clears it at each round start, so the first frame
  // of a round sets the drawn values directly (Requirement 2.6).
  let rafId: number | null = null;
  let prevTs: number | null = null;
  let drawnDistance: number | null = null;
  let drawnGap: number | null = null;
  let groundPx = 0;
  // Snag_Flash state. flashStarts holds the times when flashes started, in rAF milliseconds.
  // flashedSnags holds the keys i * 4 + k of the (obstacle, ghost) snags that already started one.
  let flashStarts: number[] = [];
  const flashedSnags = new Set<number>();

  function resetRound(): void {
    prevTs = null;
    drawnDistance = null;
    drawnGap = null;
    groundPx = 0;
    flashStarts = [];
    flashedSnags.clear();
  }

  /**
   * Starts a Snag_Flash for each (obstacle, ghost) snag that is new this round and passes the
   * flash cooldown (Requirements 5.6, 8.3). Once one start fails the cooldown, every later snag in
   * the same frame fails too, so the loop stops there. A snag that fails is tried again in a later
   * frame, while its snag is still shown.
   */
  function startSnagFlashes(s: RoundState, nowMs: number): void {
    for (let i = 0; i < s.course.length; i += 1) {
      for (let k = 0; k < s.ghostCount; k += 1) {
        const key = i * 4 + k;
        if (flashedSnags.has(key)) continue;
        if (!snagOf(s.credits[i] ?? [], k, s.course[i].t0, s.time)) continue;
        if (!snagStartsFlash(flashStarts, nowMs)) return;
        flashStarts.push(nowMs);
        flashedSnags.add(key);
      }
    }
  }

  /** One animation frame of the play view. It draws at most once and asks for the next frame. */
  function frame(ts: number): void {
    rafId = null;
    const view = host.view;
    const s = view.state;
    if (view.phase !== "playing" || s === null) return;

    const dt = frameDeltaMs(prevTs, ts);
    prevTs = ts;
    const nextDistance = smoothStep(drawnDistance, s.distance, dt);
    const distanceStep = drawnDistance === null ? 0 : nextDistance - drawnDistance;
    drawnDistance = nextDistance;
    const nextGap = smoothStep(drawnGap, s.gap, dt);
    drawnGap = nextGap;
    groundPx = scrollStep(groundPx, distanceStep, frontSnag(s));
    startSnagFlashes(s, ts);

    const ctx = canvas.getContext("2d");
    if (ctx !== null) {
      ctx.setTransform(canvas.width / SCENE.width, 0, 0, canvas.height / SCENE.height, 0, 0);
      // Scene layers in the order of Requirement 2.1. The big Shroud comes before the ghosts, so
      // it chases them from behind. The HUD and the Snag_Flash tint come last.
      drawBackdrop(ctx, felt, { groundPx, ghostCount: s.ghostCount });
      drawBigShroud(ctx, nextGap);
      drawGhosts(ctx, s, ghostNameList);
      drawObstacles(ctx, s);
      drawThread(ctx, s);
      drawSnagTint(ctx, flashLevel(flashStarts, ts));
      drawHud(ctx, { state: s, drawnGap: nextGap, drawnDistance: nextDistance });
    }
    rafId = win.requestAnimationFrame(frame);
  }

  function stopLoop(): void {
    if (rafId !== null) win.cancelAnimationFrame(rafId);
    rafId = null;
    resetRound();
  }

  const onResize = (): void => {
    if (host.view.phase === "playing") fitCanvas();
  };
  win.addEventListener("resize", onResize);

  render(host.view);
  const cancel = host.onChange(() => {
    render(host.view);
    if (host.view.phase !== "playing") {
      stopLoop();
    } else if (rafId === null) {
      // A new round starts (or the first one does). The loop runs only while the phase is playing.
      resetRound();
      rafId = win.requestAnimationFrame(frame);
    }
  });

  return {
    dispose() {
      stopLoop();
      cancel();
      win.removeEventListener("resize", onResize);
      lobby.dispose();
      host.dispose();
      app.replaceChildren();
    },
  };
}
