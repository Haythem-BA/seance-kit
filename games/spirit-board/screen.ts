// The Game_Screen: the Round_Host, the lobby layer (DOM), the Board canvas and the
// animation-frame loop. The page entry passes in the Screen_Shell parts. This file
// shows no Clue text and nothing that ties a Player to a Role.
import type { AudioOut } from "../../kit/outputs/audio.ts";
import { Phantom } from "../../kit/phantoms/phantom.ts";
import type { Ms } from "../../kit/sync/messages.ts";
import { drawBoard, scareRunning } from "./board-draw.ts";
import type { Ctx2D } from "./board-draw.ts";
import { drawScare } from "./draw-ends.ts";
import { POINTER_START } from "./board.ts";
import { HEART_PULSE_MS, SCREEN_CSS, themeVars } from "./look.ts";
import { loadThemeFonts } from "./fonts.ts";
import { createRoundHost } from "./round-host.ts";
import type { HostLink } from "./round-host.ts";
import type { SeatMode, Vec } from "./rules.ts";
import { fxFrame, fxReport, initialFx, playAgainShown, showSeatChoice, smoothToward } from "./screen-fx.ts";
import type { Fx } from "./screen-fx.ts";
import { SCREEN_SOUNDS } from "./screen-sounds.ts";
import type { ScreenSoundName } from "./screen-sounds.ts";

export const TITLE_TEXT = "Spirit Board";
export const TASK_TEXT = "A spirit is here. Find its name before the candle dies.";
export const START_TEXT = "Start";
export const PLAY_AGAIN_TEXT = "Play again";
export const JOIN_FAILED_TEXT = "The Phantoms could not join. Press Start to try again.";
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
  let fx: Fx = initialFx();
  let drawn: Vec = { x: POINTER_START.x, y: POINTER_START.y };
  // `heartPulse` from fxFrame lasts one frame, so hold it for HEART_PULSE_MS.
  let pulseUntil: Ms = 0;
  let disposed = false;
  let rafId: number | null = null;

  const cancelReports = host.onReport((r) => {
    fx = fxReport(fx, r);
  });

  /** Show and hide the parts by Phase and Player count. */
  function render(now: Ms): void {
    const view = host.view;
    const inLobby = view.phase === "lobby";
    const humans = host.humans().length;

    title.hidden = !inLobby;
    task.hidden = !inLobby;
    startBtn.hidden = !inLobby;
    startBtn.disabled = humans === 0 || view.waiting;
    seatChoice.hidden = !(inLobby && showSeatChoice(humans));
    joinFailed.hidden = !(inLobby && view.joinFailed);
    lobby.players.hidden = view.phase === "playing";
    canvas.hidden = inLobby;
    playAgainBtn.hidden = !playAgainShown(view.phase, fx, now);
  }

  function onStart(): void {
    // Presses are ignored with no connected Human_Player and outside the Lobby.
    if (host.view.phase !== "lobby" || host.humans().length === 0) return;
    // Audio_Unlock first, inside the press handler and before anything is awaited. A
    // missing or failing audio context must not stop the Start press (Requirement 2.11).
    try {
      void Promise.resolve(audio.unlock()).catch(() => {});
    } catch {
      // go on without Screen sound
    }
    host.start(mode);
    render(win.performance.now());
  }

  function onPlayAgain(): void {
    host.playAgain();
    render(win.performance.now());
  }

  startBtn.addEventListener("click", onStart);
  playAgainBtn.addEventListener("click", onPlayAgain);
  const cancelPlayers = link.onPlayers(() => render(win.performance.now()));
  const cancelStatus = link.onStatus(() => render(win.performance.now()));

  /** Fit the canvas to its CSS size (in device pixels). */
  function fitCanvas(c: HTMLCanvasElement): void {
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
    fitCanvas(scareCanvas);
    drawScare(ctx as Ctx2D, scareCanvas.width, scareCanvas.height);
  }

  /**
   * Start the sounds of one frame. Only while the audio context runs, and a failing
   * sound never stops the drawing (Requirements 2.11, 5.13).
   */
  function playSounds(names: readonly ScreenSoundName[]): void {
    if (names.length === 0) return;
    try {
      if (!audio.isRunning()) return;
    } catch {
      return;
    }
    for (const name of names) {
      for (const spec of SCREEN_SOUNDS[name]) {
        try {
          audio.play(spec);
        } catch {
          // go on without this sound
        }
      }
    }
  }

  function frame(): void {
    const now = win.performance.now();
    const state = host.view.state;
    const f = fxFrame(fx, now, state);
    fx = f.fx;
    playSounds(f.sounds);

    if (state !== null) {
      if (f.resetPointer) {
        drawn = { x: state.pointer.x, y: state.pointer.y }; // no smoothing from an earlier Round
        pulseUntil = 0;
      } else {
        drawn = smoothToward(drawn, state.pointer);
      }
      if (f.heartPulse) pulseUntil = now + HEART_PULSE_MS;
    }
    render(now);

    if (state !== null) {
      const ctx = canvas.getContext("2d");
      if (ctx !== null) {
        fitCanvas(canvas);
        drawBoard(ctx as Ctx2D, canvas.width, canvas.height, {
          state,
          now,
          pointer: drawn,
          fx,
          heartPulse: state.phase === "playing" && now < pulseUntil,
        });
      }
    }
    drawScareCanvas(state !== null && state.phase === "lost" && scareRunning(fx, now));
  }

  function loop(): void {
    if (disposed) return;
    try {
      frame();
    } finally {
      if (!disposed) rafId = win.requestAnimationFrame(loop);
    }
  }

  render(win.performance.now());
  rafId = win.requestAnimationFrame(loop);

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      if (rafId !== null) win.cancelAnimationFrame(rafId);
      cancelReports();
      cancelPlayers();
      cancelStatus();
      startBtn.removeEventListener("click", onStart);
      playAgainBtn.removeEventListener("click", onPlayAgain);
      host.dispose();
      for (const e of own) e.remove();
    },
  };
}
