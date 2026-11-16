// The Game_Screen: the Round_Host, the lobby layer (DOM), the scene canvas and the
// animation-frame loop. The page entry passes in the Screen_Shell parts. This file
// shows no Clue text and nothing that ties a Player to a Role.
//
// The Screen_Link handlers and the Round_Host report handler only store state. One
// requestAnimationFrame loop reads the window size, calls `stepFrame`, draws the scene with the
// `draw-*.ts` modules, updates the DOM and starts the frame's sounds (Requirements 22.1, 22.2).
import type { AudioOut, SoundLoop } from "../../kit/outputs/audio.ts";
import { Phantom } from "../../kit/phantoms/phantom.ts";
import { drawBoard } from "./draw-board.ts";
import type { BoardCtx } from "./draw-board.ts";
import { drawCandle } from "./draw-candle.ts";
import type { Ctx2D } from "./draw-candle.ts";
import { drawBlackout, drawRedEdge } from "./draw-effects.ts";
import { drawEnds, drawScare } from "./draw-ends.ts";
import { drawHeart } from "./draw-heart.ts";
import { drawPlanchette } from "./draw-planchette.ts";
import { drawRoom } from "./draw-room.ts";
import { SCREEN_CSS, themeVars } from "./look.ts";
import { loadThemeFonts } from "./fonts.ts";
import { createRoundHost } from "./round-host.ts";
import type { HostLink } from "./round-host.ts";
import type { Report, SeatMode } from "./rules.ts";
import { initialFrameState, stepFrame } from "./screen-frame.ts";
import type { FrameState, SceneFrame, ShellInfo } from "./screen-frame.ts";
import { SOUND_RAMP_MS } from "./motion.ts";
import { AMBIENCE, SCREEN_SOUNDS } from "./screen-sounds.ts";
import type { ScreenSoundName } from "./screen-sounds.ts";

export const TITLE_TEXT = "Spirit Board";
export const TASK_TEXT = "A spirit is here. Find its name before the candle dies.";
export const START_TEXT = "Start";
export const PLAY_AGAIN_TEXT = "Play again";
export const JOIN_FAILED_TEXT = "The Phantoms could not join. Press Start to try again.";
/** The Screen_Shell's status, warnings and Room_Code reach the frame in a later task; until then it sees none. */
const SHELL_INFO: ShellInfo = { status: "", retry: false, room: null, serverFull: false };

export const SEAT_OPTIONS: readonly { mode: SeatMode; label: string }[] = [
  { mode: "share", label: "share roles" },
  { mode: "fill", label: "fill with Phantoms" },
];

export type ScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: HostLink;
  /** Filled by the Screen_Shell. */
  lobby: { status: HTMLElement; room: HTMLElement; players: HTMLElement };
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
  loadThemeFonts(doc, async (path) => {
    const res = await fetch(path, { credentials: "same-origin" });
    if (!res.ok) throw new Error(`font fetch failed: ${res.status}`);
    return res.arrayBuffer();
  });
}

export function mountSpiritBoardScreen(parts: ScreenParts): { dispose(): void } {
  const { doc, win, app, link, lobby, audio } = parts;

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

  const title = el("h1", "title");
  title.textContent = TITLE_TEXT;
  const task = el("p", "task");
  task.textContent = TASK_TEXT;

  // The Seat_Mode choice. The radios are made once, so the selection stays while the
  // choice is hidden. "share roles" is first and selected at the start.
  let mode: SeatMode = "share";
  const seatChoice = el("div", "seat-choice");
  const radios: { mode: SeatMode; input: HTMLInputElement }[] = [];
  for (const opt of SEAT_OPTIONS) {
    const label = el("label", "seat-option");
    const input = el("input");
    input.type = "radio";
    input.name = "seat-mode";
    input.value = opt.mode;
    input.checked = opt.mode === mode;
    input.addEventListener("change", () => {
      if (input.checked) mode = opt.mode;
      syncRadios();
    });
    const text = el("span");
    text.textContent = opt.label;
    label.append(input, text);
    seatChoice.append(label);
    radios.push({ mode: opt.mode, input });
  }
  function syncRadios(): void {
    for (const r of radios) r.input.checked = r.mode === mode;
  }

  const startBtn = el("button", "start");
  startBtn.type = "button";
  startBtn.textContent = START_TEXT;
  const joinFailed = el("p", "join-failed");
  joinFailed.textContent = JOIN_FAILED_TEXT;

  const canvas = el("canvas", "board");
  const playAgainBtn = el("button", "play-again");
  playAgainBtn.type = "button";
  playAgainBtn.textContent = PLAY_AGAIN_TEXT;

  // The jump scare canvas covers the whole page (CSS: fixed, full viewport) and is shown
  // only while the jump scare runs.
  const scareCanvas = el("canvas", "scare");
  scareCanvas.hidden = true;

  const own: HTMLElement[] = [title, task, seatChoice, startBtn, joinFailed, canvas, playAgainBtn, scareCanvas];
  // Order on the page: status, title, task, room, Seat_Mode choice, Start, Player list, Board.
  app.append(
    lobby.status,
    title,
    task,
    lobby.room,
    seatChoice,
    startBtn,
    joinFailed,
    lobby.players,
    canvas,
    playAgainBtn,
    scareCanvas,
  );

  // ---- state of the frame loop ----
  // The link handlers and the report handler only store state; the next frame reads it.
  let frameState: FrameState = initialFrameState();
  let reports: Report[] = [];
  let disposed = false;
  let rafId: number | null = null;
  let ambience: SoundLoop | null = null;
  let ambienceLevel = 0;

  const cancelReports = host.onReport((r) => {
    reports.push(r);
  });

  // Before the first frame: only the Lobby parts that need no data show.
  startBtn.disabled = true;
  seatChoice.hidden = true;
  joinFailed.hidden = true;
  playAgainBtn.hidden = true;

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
    host.start(mode);
  }

  function onPlayAgain(): void {
    host.playAgain();
    playAgainBtn.hidden = true; // the frame shows it again for a later Round's end
  }

  startBtn.addEventListener("click", onStart);
  playAgainBtn.addEventListener("click", onPlayAgain);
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
   * is shown with the pale face. It is drawn in the frame that started the "scare" sound.
   */
  function drawScareCanvas(on: boolean): void {
    scareCanvas.hidden = !on; // shown first, so its CSS size can be measured
    if (!on) return;
    const ctx = scareCanvas.getContext("2d");
    if (ctx === null) return;
    fitScareCanvas(scareCanvas);
    const dpr = win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
    drawScare(ctx as Ctx2D, scareCanvas.width / dpr, scareCanvas.height / dpr, dpr);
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
    drawRoom(c, scene);
    drawBoard(c, scene, { dpr, fontEpoch: fontEpoch() });
    drawPlanchette(c, scene);
    drawRedEdge(c, scene, dpr);
    drawHeart(c, scene);
    drawCandle(c, scene);
    drawEnds(c, scene);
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
      shell: SHELL_INFO,
      phantoms: host.phantoms(),
      players: link.players,
      humans: host.humans().length,
    });
    frameState = out.state;

    // DOM: the Lobby parts show only in the Lobby (Requirement 5.1).
    const lob = out.dom.lobby;
    const inLobby = lob !== null;
    title.hidden = !inLobby;
    task.hidden = !inLobby;
    startBtn.hidden = !inLobby;
    startBtn.disabled = lob === null || !lob.startEnabled;
    seatChoice.hidden = lob === null || !lob.showSeatChoice;
    joinFailed.hidden = lob === null || !lob.joinFailed;
    lobby.players.hidden = !inLobby;
    lobby.room.hidden = !inLobby;
    playAgainBtn.hidden = !(out.dom.round !== null && out.dom.round.playAgain);

    drawScene(out.scene, w, h, dpr);
    drawScareCanvas(out.scene.parts.has("scare"));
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
      startBtn.removeEventListener("click", onStart);
      playAgainBtn.removeEventListener("click", onPlayAgain);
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
