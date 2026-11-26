// The Game_Screen: the Round_Host, the lobby layer (DOM), the scene canvas and the
// animation-frame loop. The page entry passes in the Screen_Shell parts. This file
// shows no Clue text and nothing that ties a Player to a Role.
//
// The Screen_Link handlers and the Round_Host report handler only store state. One
// requestAnimationFrame loop reads the window size, calls `stepFrame`, draws the scene with the
// `draw-*.ts` modules, updates the DOM and starts the frame's sounds (Requirements 22.1, 22.2).
import type { AudioOut, SoundLoop } from "../../kit/outputs/audio.ts";
import { Phantom } from "../../kit/phantoms/phantom.ts";
import { JUMP_SCARE_MS, LOBBY_ART_PATH, SCARE_IMAGE_PATH } from "./constants.ts";
import { loadSpiritBoardArt } from "./screen/art.ts";
import type { SpiritBoardArt } from "./screen/art.ts";
import { drawBoard } from "./screen/draw/draw-board.ts";
import type { BoardCtx } from "./screen/draw/draw-board.ts";
import { drawCandle } from "./screen/draw/draw-candle.ts";
import type { Ctx2D } from "./screen/draw/draw-candle.ts";
import { drawBlackout, drawRedEdge } from "./screen/draw/draw-effects.ts";
import { drawEnds, drawScare } from "./screen/draw/draw-ends.ts";
import { drawHeart } from "./screen/draw/draw-heart.ts";
import { drawPlanchette } from "./screen/draw/draw-planchette.ts";
import { drawRoom } from "./screen/draw/draw-room.ts";
import type { RoomCtx } from "./screen/draw/draw-room.ts";
import { SCREEN_CSS, themeVars } from "./look/look.ts";
import { loadScreenFont } from "./look/fonts.ts";
import { createLobbyView } from "./screen/lobby-view.ts";
import { createRoundView, PLAY_AGAIN_LABEL } from "./screen/round-view.ts";
import { createRoundHost } from "./host/round-host.ts";
import type { HostLink } from "./host/round-host.ts";
import type { GuideCount, Report, SeatMode } from "./rules/rules.ts";
import { initialFrameState, stepFrame } from "./screen/screen-frame.ts";
import type { FrameState, SceneFrame, ShellInfo } from "./screen/screen-frame.ts";
import { SOUND_RAMP_MS } from "./look/motion.ts";
import { AMBIENCE, SCREEN_SOUNDS } from "./screen/screen-sounds.ts";
import type { ScreenSoundName } from "./screen/screen-sounds.ts";

export { LOBBY_TASK_TEXT as TASK_TEXT, LOBBY_TITLE_TEXT as TITLE_TEXT, START_LABEL as START_TEXT } from "./screen/lobby-view.ts";
export const PLAY_AGAIN_TEXT = PLAY_AGAIN_LABEL;
export { JOIN_FAILED_MESSAGE as JOIN_FAILED_TEXT } from "./screen/lobby-view.ts";

export const SEAT_OPTIONS: readonly { mode: SeatMode; label: string }[] = [
  { mode: "share", label: "share roles" },
  { mode: "fill", label: "fill with Phantoms" },
];

export const GUIDE_OPTIONS: readonly { count: GuideCount; label: string }[] = [
  { count: 1, label: "1 player" },
  { count: 2, label: "2 players" },
  { count: 3, label: "3 players" },
];

export type ScreenShellParts = {
  info(): ShellInfo;
  onInfo(fn: () => void): () => void;
  drawQr(canvas: HTMLCanvasElement, text: string): void;
  retry(): void;
};

export type ScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: HostLink;
  /** The Screen_Shell parts the game uses (a `Pick` of the page's `ScreenShell`; games never import from `clients/`). */
  shell: ScreenShellParts;
  wsUrl: string;
  audio: AudioOut;
};

/**
 * Sets every Theme variable on <html>, adds the one <style> with SCREEN_CSS and starts the
 * Theme font load (same-origin fetch). The page entry calls it before the Screen_Shell starts.
 */
export function installScreenLook(doc: Document): void {
  const root = doc.documentElement;
  for (const [name, value] of Object.entries(themeVars())) root.style.setProperty(name, value);
  const style = doc.createElement("style");
  style.textContent = SCREEN_CSS;
  (doc.head ?? root).append(style);
  loadScreenFont(doc, async (path) => {
    const res = await fetch(path, { credentials: "same-origin" });
    if (!res.ok) throw new Error(`font fetch failed: ${res.status}`);
    return res.arrayBuffer();
  });
}

export function mountSpiritBoardScreen(parts: ScreenParts): { dispose(): void } {
  const { doc, win, app, link, shell, audio } = parts;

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

  // ---- DOM ----
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (className !== undefined) e.className = className;
    return e;
  };


  // The Lobby_Screen DOM (lobby-view.ts). It keeps the Seat_Mode selection while the Option_Row is hidden.
  const lobbyView = createLobbyView<SeatMode>({
    doc,
    shell,
    options: SEAT_OPTIONS,
    guideOptions: GUIDE_OPTIONS,
    onStart,
  });
  lobbyView.update(null);

  const canvas = el("canvas", "board");
  // The Round_Screen DOM (round-view.ts): the corners, the status line and "Play again".
  const roundView = createRoundView({ doc, onPlayAgain: () => host.playAgain() });

  // The jump scare canvas covers the whole page (CSS: fixed, full viewport) and is shown
  // only while the jump scare runs.
  const scareCanvas = el("canvas", "scare");
  scareCanvas.hidden = true;

  const own: HTMLElement[] = [lobbyView.root, canvas, roundView.root, scareCanvas];
  app.append(...own);

  // ---- state of the frame loop ----
  // The link handlers and the report handler only store state; the next frame reads it.
  let frameState: FrameState = initialFrameState();
  let reports: Report[] = [];
  let disposed = false;
  let rafId: number | null = null;
  let ambience: SoundLoop | null = null;
  let ambienceLevel = 0;

  // The Scare_Image and the Lobby_Art: one same-origin load each when the Game_Screen starts. Each
  // stays null until it decodes, and stays null if it fails.
  let scareImage: HTMLImageElement | null = null;
  let lobbyArtImage: HTMLImageElement | null = null;
  const ImageCtor = (win as unknown as { Image?: new () => HTMLImageElement }).Image;
  const loadPicture = (path: string, onReady: (img: HTMLImageElement) => void): void => {
    if (ImageCtor === undefined) return;
    try {
      const img = new ImageCtor();
      img.src = path;
      img.decode().then(
        () => {
          if (!disposed) onReady(img);
        },
        () => {},
      );
    } catch {
      // keep the fallback (the fallback face, or no picture)
    }
  };
  loadPicture(SCARE_IMAGE_PATH, (img) => {
    scareImage = img;
  });
  loadPicture(LOBBY_ART_PATH, (img) => {
    lobbyArtImage = img;
  });
  // The Spirit Board art: one load at mount. `art` stays null (the Fallback is drawn) until every picture decoded.
  let art: SpiritBoardArt | null = null;
  if (ImageCtor !== undefined) {
    void loadSpiritBoardArt(ImageCtor).then((loaded) => {
      if (!disposed) art = loaded;
    });
  }

  const cancelReports = host.onReport((r) => {
    reports.push(r);
  });

  // The Screen_Shell's info is read in each frame; a change only marks the frame dirty (Requirement 22.2).
  let infoDirty = false;
  const cancelInfo = shell.onInfo(() => {
    infoDirty = true;
  });

  function onStart(): void {
    // Presses are ignored with no connected Human_Player and outside the Lobby.
    if (host.view.phase !== "lobby" || host.humans().length === 0) return;
    // Audio_Unlock first, inside the press handler and before anything is awaited. A
    // missing or failing audio context must not stop the Start press (Requirement 2.11).
    let unlocked = true;
    try {
      void Promise.resolve(audio.unlock()).catch(() => {});
    } catch {
      unlocked = false; // go on without Screen sound
    }
    // One Ambience per page: later Starts and Play again add none (Requirements 19.1, 19.2).
    if (ambience === null && unlocked) {
      try {
        ambience = audio.loop(AMBIENCE); // starts at level 0; the frame loop sets the level
        ambienceLevel = 0;
      } catch {
        // go on without the Ambience; the other sounds are not affected (Requirement 19.7)
      }
    }
    host.start(lobbyView.mode(), lobbyView.guides());
  }

  /** Fit the jump scare canvas to its CSS size (in device pixels). */
  function fitScareCanvas(c: HTMLCanvasElement): void {
    const dpr = win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(c.clientHeight * dpr);
    if (w > 0 && h > 0 && (c.width !== w || c.height !== h)) {
      c.width = w;
      c.height = h;
    }
  }

  /**
   * The jump scare: while the Phase is Lost and `now < scareUntil`, the page-sized canvas
   * is shown with the Scare_Image (or the fallback face), redrawn in every frame while it shows.
   * `sinceMs` is the time since the scare started.
   */
  function drawScareCanvas(on: boolean, sinceMs: number): void {
    scareCanvas.hidden = !on; // shown first, so its CSS size can be measured
    if (!on) return;
    const ctx = scareCanvas.getContext("2d");
    if (ctx === null) return;
    fitScareCanvas(scareCanvas);
    const dpr = win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
    drawScare(ctx as Ctx2D, scareCanvas.width / dpr, scareCanvas.height / dpr, dpr, sinceMs, scareImage);
  }

  /**
   * Start the sounds of one frame. Only while the audio context runs, and a failing
   * sound never stops the drawing (Requirements 2.11, 5.13, 19.5).
   */
  function playSounds(names: readonly ScreenSoundName[], heartLevel: number): void {
    if (names.length === 0) return;
    try {
      if (!audio.isRunning()) return;
    } catch {
      return;
    }
    for (const name of names) {
      for (const spec of SCREEN_SOUNDS[name]) {
        try {
          if (name === "heart") audio.play(spec, heartLevel);
          else audio.play(spec);
        } catch {
          // go on without this sound
        }
      }
    }
  }

  /** The count of fonts added to the page; it rises when a Theme font finishes loading. */
  function fontEpoch(): number {
    const fonts = (doc as { fonts?: { size?: number } }).fonts;
    return fonts !== undefined && typeof fonts.size === "number" ? fonts.size : 0;
  }

  /** Draw the scene on the full-window canvas, back to front (design: "Drawing modules"). */
  function drawScene(scene: SceneFrame, w: number, h: number, dpr: number): void {
    const ctx = canvas.getContext("2d");
    if (ctx === null) return;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (pw > 0 && ph > 0 && (canvas.width !== pw || canvas.height !== ph)) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const c = ctx as unknown as BoardCtx;
    // The Lobby_Art is passed only after it decoded; drawRoom draws it only in the Lobby.
    drawRoom(c as unknown as RoomCtx, scene, lobbyArtImage ?? undefined, art);
    drawBoard(c, scene, { dpr, fontEpoch: fontEpoch() }, art);
    drawPlanchette(c, scene, art);
    drawRedEdge(c, scene, dpr);
    drawHeart(c, scene, art);
    drawCandle(c, scene, art);
    drawEnds(c, scene, art);
    drawBlackout(c, scene, dpr);
  }

  function frame(): void {
    const now = win.performance.now();
    const w = win.innerWidth;
    const h = win.innerHeight;
    const dpr = win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
    const drained = reports;
    reports = [];
    const out = stepFrame(frameState, {
      now,
      win: { w, h },
      view: host.view,
      reports: drained,
      shell: shell.info(),
      phantoms: host.phantoms(),
      players: link.players,
      humans: host.humans().length,
    });
    frameState = out.state;
    infoDirty = false;

    // DOM: the Lobby_Screen shows only in the Lobby (Requirement 5.1).
    lobbyView.update(out.dom.lobby);
    roundView.update(out.dom.round, out.dom.layout);

    drawScene(out.scene, w, h, dpr);
    drawScareCanvas(out.scene.parts.has("scare"), now - (out.state.fx.scareUntil - JUMP_SCARE_MS));
    playSounds(out.sounds, out.levels.heart);
    if (ambience !== null && Math.abs(out.levels.ambience - ambienceLevel) >= 0.005) {
      try {
        ambience.setLevel(out.levels.ambience, SOUND_RAMP_MS);
        ambienceLevel = out.levels.ambience;
      } catch {
        // go on without this level change
      }
    }
  }

  function loop(): void {
    if (disposed) return;
    try {
      frame();
    } finally {
      if (!disposed) rafId = win.requestAnimationFrame(loop);
    }
  }

  rafId = win.requestAnimationFrame(loop);

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      if (rafId !== null) win.cancelAnimationFrame(rafId);
      cancelReports();
      cancelInfo();
      try {
        ambience?.stop(SOUND_RAMP_MS);
      } catch {
        // nothing to stop
      }
      host.dispose();
      for (const e of own) e.remove();
    },
  };
}
