// Ghost Run Game_Screen. It runs a Round_Host and shows the state. The lobby is the DOM view in
// screen/lobby-view.ts, and the end screen is the DOM view in screen/end-view.ts. The play view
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
import { loadGhostRunArt } from "./screen/art.ts";
import type { GhostRunArt } from "./screen/art.ts";
import { drawGhosts, drawThread } from "./screen/draw-ghosts.ts";
import { drawHud, drawObstacles, drawSnagTint } from "./screen/draw-hud.ts";
import { drawBigShroud } from "./screen/draw-shroud.ts";
import { frameDeltaMs, scrollStep, smoothStep, snagOf } from "./screen/frame.ts";
import { createEndView } from "./screen/end-view.ts";
import { createLobbyView } from "./screen/lobby-view.ts";
import { phantomsOption } from "./screen/phantoms-param.ts";
import { fitScene, viewRect } from "./screen/stage.ts";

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
    phantoms: phantomsOption(win.location.search),
  });

  const canvas = doc.createElement("canvas");
  canvas.style.position = "fixed";
  const felt = makeFeltTile(doc);

  // The scene fit and the View_Rect of the play view. fitCanvas sets both on every resize.
  // (`viewBox` is named so it does not clash with `view`, the host view that frame reads.)
  let fit = fitScene(win.innerWidth, win.innerHeight);
  let viewBox = viewRect(win.innerWidth, win.innerHeight);

  const lobby = createLobbyView({ doc, win, shell: parts.shell, host });
  const end = createEndView({ doc, win, host });

  /**
   * Fits the canvas to the window: it covers the whole window, at the top left corner. The 960 x 540
   * scene is scaled to fit and centred in it (`fit`), and `viewBox` is the part of the scene the
   * window shows. The pixel size follows the device pixel ratio.
   */
  function fitCanvas(): void {
    fit = fitScene(win.innerWidth, win.innerHeight);
    viewBox = viewRect(win.innerWidth, win.innerHeight);
    canvas.style.width = `${String(win.innerWidth)}px`;
    canvas.style.height = `${String(win.innerHeight)}px`;
    canvas.style.left = "0px";
    canvas.style.top = "0px";
    const dpr = win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
    const pw = Math.round(win.innerWidth * dpr);
    const ph = Math.round(win.innerHeight * dpr);
    if (pw > 0 && ph > 0 && (canvas.width !== pw || canvas.height !== ph)) {
      canvas.width = pw;
      canvas.height = ph;
    }
  }

  // The name of each ghost, taken once when the phase becomes `playing` (design, Decision 1).
  let ghostNameList: readonly string[] = [];
  // The phase the DOM shows. app.replaceChildren runs only when this changes.
  let shownPhase: HostPhase | null = null;

  function render(v: HostView): void {
    if (v.phase !== shownPhase) {
      shownPhase = v.phase;
      // The page picture shows only behind the lobby (design section 2, Requirement 3.4).
      doc.documentElement.classList.toggle("gr-lobby", v.phase === "lobby");
      if (v.phase === "playing") {
        ghostNameList = v.names;
        fitCanvas();
        app.replaceChildren(canvas);
      } else if (v.phase === "lobby") {
        app.replaceChildren(lobby.element);
      } else {
        app.replaceChildren(end.element);
      }
    }

    if (v.phase === "lobby") {
      lobby.update(v);
    } else if (v.phase === "ended" && v.state !== null && v.state.result !== null) {
      end.update(v.state.result, v.state.ghostCount, art);
    }
  }

  // The Art_Set: null until every picture decodes, and it stays null if any load fails. The load
  // starts once here; `disposed` stops a late result from being stored after the Screen is gone.
  let art: GhostRunArt | null = null;
  let disposed = false;
  void loadGhostRunArt({
    ImageCtor: Image,
    fetchText: (url) => fetch(url).then((r) => r.text()),
  }).then((loaded) => {
    if (!disposed) art = loaded;
  });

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
      // The canvas covers the window, so the transform maps the scene to its fitted, centred place.
      // kx and ky turn window CSS pixels into canvas pixels. Everything below is in scene units.
      const kx = canvas.width / win.innerWidth;
      const ky = canvas.height / win.innerHeight;
      ctx.setTransform(kx * fit.scale, 0, 0, ky * fit.scale, kx * fit.left, ky * fit.top);
      // Scene layers in the order of Requirement 2.1. The big Shroud comes before the ghosts, so
      // it chases them from behind. The HUD and the Snag_Flash tint come last. The scene carries
      // lastJump, so the ghosts and the thread both show the hop.
      const scene = { ...s, lastJump: view.lastJump };
      drawBackdrop(ctx, felt, { groundPx, ghostCount: s.ghostCount }, art, viewBox);
      drawBigShroud(ctx, nextGap, art);
      drawGhosts(ctx, scene, ghostNameList, art);
      drawObstacles(ctx, s, art);
      drawThread(ctx, scene);
      drawSnagTint(ctx, flashLevel(flashStarts, ts));
      drawHud(ctx, { state: s, drawnGap: nextGap, drawnDistance: nextDistance }, art);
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
      disposed = true;
      stopLoop();
      cancel();
      win.removeEventListener("resize", onResize);
      lobby.dispose();
      end.dispose();
      host.dispose();
      app.replaceChildren();
      doc.documentElement.classList.remove("gr-lobby");
    },
  };
}
