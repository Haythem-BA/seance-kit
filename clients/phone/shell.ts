import { createPhoneLink } from "../../kit/sync/phone-link.ts";
import type { PhoneLink, SocketLike, TokenStore } from "../../kit/sync/phone-link.ts";
import type { Cancel, Ms } from "../../kit/sync/messages.ts";
import { createAwayOverlay } from "./away-overlay.ts";
import { createJoinForm, roomFromSearch } from "./join-form.ts";
import { keepWakeLock, startTap } from "./start-tap.ts";
import type { StartGrants } from "./start-tap.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";
import { createAudioOut } from "../../kit/outputs/audio.ts";
import type { AudioContextLike, AudioOut } from "../../kit/outputs/audio.ts";
import { createClips } from "../../kit/outputs/clips.ts";
import type { Clips } from "../../kit/outputs/clips.ts";
import { createFlash, mountFlash } from "../../kit/outputs/flash.ts";
import type { FlashView, Timer } from "../../kit/outputs/flash.ts";
import type { SoundSpec } from "../../kit/outputs/sounds.ts";
import { createTapHaptic, mountSwitchHaptic } from "../../kit/outputs/haptic.ts";
import { createSignalOutput } from "../../kit/outputs/signal-output.ts";
import { createSoundStatus } from "../../kit/outputs/sound-status.ts";
import type { SoundStatus } from "../../kit/outputs/sound-status.ts";
import { createTapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import { createFeedback } from "../../kit/outputs/feedback.ts";
import type { Feedback } from "../../kit/outputs/feedback.ts";
import { createGatedAudio, createMute } from "../../kit/outputs/mute.ts";
import type { Mute } from "../../kit/outputs/mute.ts";
import { mountMuteToggle } from "./mute-toggle.ts";
import type { MuteToggle } from "./mute-toggle.ts";
import { createUprightNote } from "./upright-note.ts";
import { renderReadySteps } from "./ready-steps.ts";

export const TOKEN_PREFIX = "seance-tok-";
export const START_TEXT = "Touch to start";
export const JOINING_TEXT = "Joining\u2026";
export const RECONNECTING_TEXT = "Reconnecting\u2026";
export const KICKED_TEXT = "You were removed by the screen.";
export const REPLACED_TEXT = "You are now playing from another tab or device.";
export const ROOM_CLOSED_TEXT = "The game ended";
export const JOIN_AGAIN_TEXT = "Join again";
export const FRONT_PAGE_TEXT = "Back to the front page";

/** Where the ended view's button leads: back to the front page, or to the join form. */
export type EndedNext = "front-page" | "join-again";

/** True when the `debug` query value is "1". Shows the grant lines (the debug view). */
export function isDebugOn(search: string): boolean {
  return new URLSearchParams(search).get("debug") === "1";
}

type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** In-memory stand-in used when localStorage is blocked. Rejoin after a reload is then not possible. */
function createMemoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

/** The page's localStorage, or null when the browser blocks it. */
function storageOrNull(win: Window): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    return win.localStorage;
  } catch {
    return null;
  }
}

/** Reading `localStorage` can throw when storage is blocked. */
function pickStorage(win: Window): KeyValueStorage {
  try {
    return win.localStorage;
  } catch {
    return createMemoryStorage();
  }
}

/** Token store over `localStorage` under `seance-tok-<ROOM>`. Any storage error falls back to memory. */
export function createTokenStore(primary: KeyValueStorage): TokenStore {
  const memory = createMemoryStorage();
  let broken = false;
  const key = (room: string): string => TOKEN_PREFIX + room.toUpperCase();
  function use<T>(op: (s: KeyValueStorage) => T): T {
    if (!broken) {
      try {
        return op(primary);
      } catch {
        broken = true;
      }
    }
    return op(memory);
  }
  return {
    get(room) {
      const v = use((s) => s.getItem(key(room)));
      return v === null || v === "" ? null : v;
    },
    set(room, tok) {
      use((s) => {
        s.setItem(key(room), tok);
      });
    },
    delete(room) {
      use((s) => {
        s.removeItem(key(room));
      });
    },
  };
}

function wsUrl(loc: Location): string {
  return `${loc.protocol === "https:" ? "wss:" : "ws:"}//${loc.host}/ws`;
}

function grantLine(label: string, g: Grant): string {
  return `${label}: ${g}`;
}

/** The Grant_Dots a game supplies: one element, and one `set` per grant. Structural, so `games/` needs no type from here. */
export type GrantDotsView = { element: HTMLElement; set(k: keyof StartGrants, g: Grant): void };

/** What the shell hands to a game after the Start_Tap. */
export type PhoneShellParts = {
  doc: Document;
  win: Window;
  link: PhoneLink;
  /** The "joined" view: the game fills it. */
  view: HTMLElement;
  grants: StartGrants;
  feedback: TapFeedback;
  /** Buzz and sound for game moments. Silent while muted. */
  moments: Feedback;
  /** The page's Mute state. Games read it; the Mute_Toggle changes it. */
  mute: Mute;
  soundStatus: SoundStatus;
  /** The page's AudioOut, silenced while muted. */
  audio: AudioOut;
  /** Recorded clips (ghost voices, wind), played on the page's gated audio. Loaded after the Start_Tap. */
  clips: Clips;
  /** Tells `fn` true when the Flash layer shows and false when it hides. */
  onFlash: (fn: (lit: boolean) => void) => Cancel;
  /** Runs the Signal_Output with the given sound and applies `signal-not-running` to the Sound_Status. */
  signal: (sound?: SoundSpec | null) => void;
  now: () => Ms;
  setTimer: Timer;
};

export function startPhoneShell(opts: {
  doc: Document;
  win: Window;
  /** Called once, after the Start_Tap and before the first join or rejoin. */
  createGame: (parts: PhoneShellParts) => { dispose(): void };
  /** Shown after every section instead of the four grant text lines. */
  grantDots?: (doc: Document) => GrantDotsView;
  /** Put before the join form. */
  joinHeader?: (doc: Document) => HTMLElement;
}): void {
  const { doc, win, createGame } = opts;
  const app = doc.getElementById("app");
  if (app === null) return;
  // Room under the Mute_Toggle so no view sits beneath it (2.1).
  app.style.paddingBottom = "64px";

  const sections = {
    start: doc.createElement("section"),
    join: doc.createElement("section"),
    joining: doc.createElement("section"),
    joined: doc.createElement("section"),
    reconnecting: doc.createElement("section"),
    ended: doc.createElement("section"),
  };
  type ViewName = keyof typeof sections;
  const grantsEl = doc.createElement("div");
  grantsEl.className = "grants";
  grantsEl.hidden = true;
  const tiltEl = doc.createElement("p");
  const shakeEl = doc.createElement("p");
  const wakeEl = doc.createElement("p");
  const soundEl = doc.createElement("p");
  grantsEl.append(tiltEl, shakeEl, wakeEl, soundEl);
  const dots = opts.grantDots?.(doc) ?? null;
  if (dots !== null) dots.element.hidden = true;
  app.append(
    sections.start,
    sections.join,
    sections.joining,
    sections.joined,
    sections.reconnecting,
    sections.ended,
    dots === null ? grantsEl : dots.element,
  );

  // Screen-away overlay: covers the page and swallows taps (11.12).
  const awayOverlay = createAwayOverlay(doc);
  doc.body.append(awayOverlay.element);

  // Upright_Note: one per page, an in-flow line at the top of #app (10.7, 10.8, 10.9).
  const uprightNote = createUprightNote(doc, win);
  app.prepend(uprightNote.element);

  function setAway(away: boolean): void {
    awayOverlay.setAway(away);
  }

  function show(name: ViewName): void {
    for (const [k, s] of Object.entries(sections)) s.hidden = k !== name;
  }

  const loc = win.location;
  const storage = pickStorage(win);
  const link = createPhoneLink({
    url: wsUrl(loc),
    openSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    now: () => win.performance.now(),
    setTimer: (ms, fn) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    },
    scheduler: {
      every: (ms, fn) => {
        const id = setInterval(fn, ms);
        return () => clearInterval(id);
      },
    },
    onWake: (fn) => {
      const onVisible = () => {
        if (doc.visibilityState === "visible") fn();
      };
      doc.addEventListener("visibilitychange", onVisible);
      win.addEventListener("online", fn);
      return () => {
        doc.removeEventListener("visibilitychange", onVisible);
        win.removeEventListener("online", fn);
      };
    },
    tokens: createTokenStore(storage),
  });

  // One AudioOut per page, created here so the start tap can unlock it.
  const AudioCtor: (new () => AudioContextLike) | undefined =
    (win as unknown as { AudioContext?: new () => AudioContextLike }).AudioContext ??
    (win as unknown as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
  const rawAudio = createAudioOut(AudioCtor === undefined ? null : () => new AudioCtor());

  // Mute state from localStorage. A blocked or missing storage keeps it in memory (2.5, 2.6).
  const mute = createMute(storageOrNull(win));
  // Every game sound goes through the gate, so muting silences them all.
  const audio = createGatedAudio(rawAudio, mute);
  // One Clips per page, on the gated audio. Each clip is fetched from its path under the page's origin.
  const clips = createClips({
    audio,
    fetchBytes: (path) =>
      fetch(path).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(path)))),
    mute,
    now: () => win.performance.now(),
  });
  const nav = win.navigator;
  const moments = createFeedback({
    vibrate: typeof nav.vibrate === "function" ? nav.vibrate.bind(nav) : null,
    audio,
    muted: () => mute.isMuted(),
  });

  const setTimer: Timer = (ms, fn) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  };

  // Once per page: the Flash layer and the hidden haptic switch (7.3, 8.7).
  const flashLayer = mountFlash(doc);
  doc.body.append(flashLayer.element);
  const flashListeners = new Set<(lit: boolean) => void>();
  let flashLit = false;
  const setLit = (lit: boolean): void => {
    if (lit === flashLit) return;
    flashLit = lit;
    for (const fn of [...flashListeners]) fn(lit);
  };
  const flashView: FlashView = {
    show() {
      flashLayer.view.show();
      setLit(true);
    },
    hide() {
      flashLayer.view.hide();
      setLit(false);
    },
  };
  const onFlash = (fn: (lit: boolean) => void): Cancel => {
    const entry = (lit: boolean): void => fn(lit);
    flashListeners.add(entry);
    return () => {
      flashListeners.delete(entry);
    };
  };
  const flash = createFlash(flashView, setTimer);
  const switchHaptic = mountSwitchHaptic(doc);
  const tapHaptic = createTapHaptic({
    vibrate: typeof nav.vibrate === "function" ? nav.vibrate.bind(nav) : null,
    clickSwitch: () => switchHaptic.clickSwitch(),
  });

  // Created after the start tap.
  let game: { dispose(): void } | null = null;
  // Created with the first Start_Tap result, once per page.
  let muteToggle: MuteToggle | null = null;

  // Start view
  const startBtn = doc.createElement("button");
  startBtn.type = "button";
  startBtn.textContent = START_TEXT;
  if (opts.joinHeader !== undefined) {
    sections.start.className = "start-view";
    sections.start.append(opts.joinHeader(doc));
  }
  sections.start.append(renderReadySteps(doc));
  sections.start.append(startBtn);

  // Joining view
  const joiningText = doc.createElement("p");
  joiningText.textContent = JOINING_TEXT;
  sections.joining.append(joiningText);

  // Reconnecting view
  const reconnectingText = doc.createElement("p");
  reconnectingText.textContent = RECONNECTING_TEXT;
  sections.reconnecting.append(reconnectingText);

  // Join view. The Join button stays disabled from the tap until the reply.
  const params = loc.search;
  const initialRoom = roomFromSearch(params);
  const form = createJoinForm(doc, {
    initialRoom,
    onJoin: (room, name) => {
      if (joinBtn.disabled) return;
      joinBtn.disabled = true;
      form.clearMessage();
      link.join(room, name);
    },
  });
  const joinBtn = form.element.querySelector("button") as HTMLButtonElement;
  if (opts.joinHeader !== undefined) sections.join.append(opts.joinHeader(doc));
  sections.join.append(form.element);

  function showJoin(): void {
    setAway(false);
    joinBtn.disabled = false;
    show("join");
  }

  /** Final view for kicked, replaced and room-closed. The token is already handled by the link. */
  function showEnded(text: string, room: string | undefined, next: EndedNext): void {
    setAway(false);
    const msg = doc.createElement("p");
    msg.textContent = text;
    const button = doc.createElement("button");
    button.type = "button";
    if (next === "front-page") {
      button.textContent = FRONT_PAGE_TEXT;
      button.addEventListener("click", () => {
        loc.href = "/";
      });
    } else {
      button.textContent = JOIN_AGAIN_TEXT;
      button.addEventListener("click", () => {
        if (room !== undefined) form.setRoom(room);
        form.clearMessage();
        showJoin();
      });
    }
    sections.ended.replaceChildren(msg, button);
    show("ended");
  }

  // The game registers its own listener after this one. It shows its view inside `sections.joined`.
  link.on((ev) => {
    switch (ev.e) {
      case "joined":
        joinBtn.disabled = false;
        setAway(false);
        show("joined");
        return;
      case "reject":
        showJoin();
        form.showReject(ev.r);
        return;
      case "status":
        if (ev.status === "joining") {
          show("joining");
        } else if (ev.status === "reconnecting") {
          setAway(false);
          show("reconnecting");
        } else if (ev.status === "screen-away") setAway(true);
        else if (ev.status === "connected") setAway(false);
        return;
      case "ended":
        if (ev.why === "kicked") showEnded(KICKED_TEXT, link.player?.room, "join-again");
        else if (ev.why === "replaced") showEnded(REPLACED_TEXT, link.player?.room, "join-again");
        else if (ev.why === "room-closed") showEnded(ROOM_CLOSED_TEXT, undefined, "front-page");
        else if (ev.why === "join-failed") {
          showJoin();
          form.showJoinFailed();
        } else if (ev.why === "gave-up" || ev.why === "bad-token" || ev.why === "rejoin-failed") {
          const room = link.player?.room;
          if (room !== undefined) form.setRoom(room);
          showJoin();
        }
        return;
      default:
        return;
    }
  });

  let started = false;
  const start = (): void => {
    if (started) return;
    started = true;
    startBtn.disabled = true;
    // startTap() starts all four requests before any await, inside this handler.
    void startTap(audio).then((g) => {
      const soundStatus = createSoundStatus(g.sound);
      const feedback = createTapFeedback({ haptic: tapHaptic, audio, soundStatus });
      const signalOutput = createSignalOutput({ audio, flash });
      // The Start_Tap has created the audio context (Audio_Unlock), so loading can start. Errors are ignored.
      void clips.load().catch(() => {});
      // The Mute_Toggle shows from the Start_Tap on (2.1).
      muteToggle ??= mountMuteToggle(doc, mute);
      if (dots !== null) {
        dots.set("tilt", g.tilt);
        dots.set("shake", g.shake);
        dots.set("wakeLock", g.wakeLock);
        dots.set("sound", g.sound);
        dots.element.hidden = false;
        soundStatus.onChange((s) => dots.set("sound", s));
        keepWakeLock((w) => dots.set("wakeLock", w));
      } else {
        tiltEl.textContent = grantLine("Tilt", g.tilt);
        shakeEl.textContent = grantLine("Shake", g.shake);
        soundEl.textContent = grantLine("Sound", g.sound);
        wakeEl.textContent = grantLine("Wake lock", g.wakeLock);
        grantsEl.hidden = !isDebugOn(loc.search);
        keepWakeLock((w) => {
          wakeEl.textContent = grantLine("Wake lock", w);
        });
      }
      // The game exists before the first join or rejoin, so it sees every `joined`.
      game = createGame({
        doc,
        win,
        link,
        view: sections.joined,
        grants: g,
        feedback,
        moments,
        mute,
        soundStatus,
        audio,
        clips,
        onFlash,
        signal: (sound) => {
          if (signalOutput.signal(sound) === "not running") soundStatus.apply({ k: "signal-not-running" });
        },
        now: () => win.performance.now(),
        setTimer,
      });
      if (initialRoom !== "" && link.rejoin(initialRoom)) return; // status "joining" shows the joining view
      showJoin();
    });
  };
  startBtn.addEventListener("click", start);
  // With a join header the whole start view is the tap target (17.17). The `started` flag keeps it to one Start_Tap.
  if (opts.joinHeader !== undefined) {
    sections.start.addEventListener("click", (ev) => {
      if ((ev as { target?: unknown } | undefined)?.target === startBtn) return;
      start();
    });
  }

  win.addEventListener("pagehide", () => {
    uprightNote.dispose();
    game?.dispose();
    game = null;
    muteToggle?.dispose();
    muteToggle = null;
    flash.dispose();
    link.dispose();
  });
  // A page restored from the back/forward cache has a disposed link, which cannot restart.
  win.addEventListener("pageshow", (event) => {
    if (event.persisted) loc.reload();
  });

  show("start");
}
