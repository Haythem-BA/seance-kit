import { createPhoneLink } from "../../kit/sync/phone-link.ts";
import type { SocketLike, TokenStore } from "../../kit/sync/phone-link.ts";
import { createAwayOverlay } from "./away-overlay.ts";
import { createJoinForm, roomFromSearch } from "./join-form.ts";
import { keepWakeLock, startTap } from "./start-tap.ts";
import type { StartGrants } from "./start-tap.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";
import { createAudioOut } from "../../kit/outputs/audio.ts";
import type { AudioContextLike } from "../../kit/outputs/audio.ts";
import { createFlash, mountFlash } from "../../kit/outputs/flash.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import { createTapHaptic, mountSwitchHaptic } from "../../kit/outputs/haptic.ts";
import { createSignalOutput } from "../../kit/outputs/signal-output.ts";
import { createSoundStatus } from "../../kit/outputs/sound-status.ts";
import type { SoundStatus } from "../../kit/outputs/sound-status.ts";
import { createTapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import { createUprightNote } from "./upright-note.ts";
import { createDemoController } from "./demo-controller.ts";
import type { DemoController } from "./demo-controller.ts";

export const TOKEN_PREFIX = "seance-tok-";
export const START_TEXT = "Touch to start";
export const JOINING_TEXT = "Joining\u2026";
export const RECONNECTING_TEXT = "Reconnecting\u2026";
export const KICKED_TEXT = "You were removed by the screen.";
export const REPLACED_TEXT = "You are now playing from another tab or device.";
export const ROOM_CLOSED_TEXT = "The room was closed.";
export const JOIN_AGAIN_TEXT = "Join again";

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

/** Reading `localStorage` can throw when storage is blocked. */
function pickStorage(): KeyValueStorage {
  try {
    return localStorage;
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

function main(): void {
  const app = document.getElementById("app");
  if (app === null) return;

  const sections = {
    start: document.createElement("section"),
    join: document.createElement("section"),
    joining: document.createElement("section"),
    joined: document.createElement("section"),
    reconnecting: document.createElement("section"),
    ended: document.createElement("section"),
  };
  type ViewName = keyof typeof sections;
  const grantsEl = document.createElement("div");
  grantsEl.className = "grants";
  grantsEl.hidden = true;
  const tiltEl = document.createElement("p");
  const shakeEl = document.createElement("p");
  const wakeEl = document.createElement("p");
  const soundEl = document.createElement("p");
  grantsEl.append(tiltEl, shakeEl, wakeEl, soundEl);
  app.append(
    sections.start,
    sections.join,
    sections.joining,
    sections.joined,
    sections.reconnecting,
    sections.ended,
    grantsEl,
  );

  // Screen-away overlay: covers the page and swallows taps (11.12).
  const awayOverlay = createAwayOverlay(document);
  document.body.append(awayOverlay.element);

  // Upright_Note: one per page, an in-flow line at the top of #app (10.7, 10.8, 10.9).
  const uprightNote = createUprightNote(document, window);
  app.prepend(uprightNote.element);

  function setAway(away: boolean): void {
    awayOverlay.setAway(away);
  }

  function show(name: ViewName): void {
    for (const [k, s] of Object.entries(sections)) s.hidden = k !== name;
  }

  const storage = pickStorage();
  const link = createPhoneLink({
    url: wsUrl(location),
    openSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    now: () => performance.now(),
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
        if (document.visibilityState === "visible") fn();
      };
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("online", fn);
      return () => {
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("online", fn);
      };
    },
    tokens: createTokenStore(storage),
  });

  // One AudioOut per page, created here so the start tap can unlock it.
  const AudioCtor: (new () => AudioContextLike) | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
  const audio = createAudioOut(AudioCtor === undefined ? null : () => new AudioCtor());

  const setTimer: Timer = (ms, fn) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  };

  // Once per page: the Flash layer and the hidden haptic switch (7.3, 8.7).
  const flashLayer = mountFlash(document);
  document.body.append(flashLayer.element);
  const flash = createFlash(flashLayer.view, setTimer);
  const switchHaptic = mountSwitchHaptic(document);
  const tapHaptic = createTapHaptic({
    vibrate: typeof navigator.vibrate === "function" ? navigator.vibrate.bind(navigator) : null,
    clickSwitch: () => switchHaptic.clickSwitch(),
  });

  // Created after the start tap, from the page's one set of Grants.
  let grants: StartGrants | null = null;
  let soundStatus: SoundStatus | null = null;
  let feedback: TapFeedback | null = null;
  let signalOutput: ReturnType<typeof createSignalOutput> | null = null;
  let controller: DemoController | null = null;

  function disposeController(): void {
    controller?.dispose();
    controller = null;
  }

  // Start view
  const startBtn = document.createElement("button");
  startBtn.type = "button";
  startBtn.textContent = START_TEXT;
  sections.start.append(startBtn);

  // Joining view
  const joiningText = document.createElement("p");
  joiningText.textContent = JOINING_TEXT;
  sections.joining.append(joiningText);

  // Reconnecting view
  const reconnectingText = document.createElement("p");
  reconnectingText.textContent = RECONNECTING_TEXT;
  sections.reconnecting.append(reconnectingText);

  // Join view. The Join button stays disabled from the tap until the reply.
  const params = location.search;
  const initialRoom = roomFromSearch(params);
  const form = createJoinForm(document, {
    initialRoom,
    onJoin: (room, name) => {
      if (joinBtn.disabled) return;
      joinBtn.disabled = true;
      form.clearMessage();
      link.join(room, name);
    },
  });
  const joinBtn = form.element.querySelector("button") as HTMLButtonElement;
  sections.join.append(form.element);

  function showJoin(): void {
    setAway(false);
    joinBtn.disabled = false;
    show("join");
  }

  function showJoined(name: string, slot: number): void {
    controller?.dispose();
    controller = null;
    if (grants !== null && soundStatus !== null && feedback !== null) {
      controller = createDemoController({
        doc: document,
        win: window,
        player: { name, slot },
        grants,
        now: () => performance.now(),
        setTimer,
        link,
        feedback,
        soundStatus,
      });
      sections.joined.replaceChildren(controller.element);
    } else {
      sections.joined.replaceChildren();
    }
    show("joined");
  }

  /** Final view for kicked, replaced and room-closed. The token is already handled by the link. */
  function showEnded(text: string, room: string | undefined): void {
    setAway(false);
    disposeController();
    const msg = document.createElement("p");
    msg.textContent = text;
    const again = document.createElement("button");
    again.type = "button";
    again.textContent = JOIN_AGAIN_TEXT;
    again.addEventListener("click", () => {
      if (room !== undefined) form.setRoom(room);
      form.clearMessage();
      showJoin();
    });
    sections.ended.replaceChildren(msg, again);
    show("ended");
  }

  link.on((ev) => {
    switch (ev.e) {
      case "joined":
        joinBtn.disabled = false;
        setAway(false);
        showJoined(ev.name, ev.slot);
        return;
      case "reject":
        showJoin();
        form.showReject(ev.r);
        return;
      case "delay":
        controller?.showDelay(ev.ms);
        return;
      case "private":
      case "broadcast":
        if (controller?.command(ev.e, ev.p) === "signal" && signalOutput !== null) {
          if (signalOutput.signal() === "not running") soundStatus?.apply({ k: "signal-not-running" });
        }
        return;
      case "status":
        if (ev.status === "joining") {
          disposeController();
          show("joining");
        } else if (ev.status === "reconnecting") {
          disposeController();
          setAway(false);
          show("reconnecting");
        } else if (ev.status === "screen-away") setAway(true);
        else if (ev.status === "connected") setAway(false);
        return;
      case "ended":
        disposeController();
        if (ev.why === "kicked") showEnded(KICKED_TEXT, link.player?.room);
        else if (ev.why === "replaced") showEnded(REPLACED_TEXT, link.player?.room);
        else if (ev.why === "room-closed") showEnded(ROOM_CLOSED_TEXT, undefined);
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
  startBtn.addEventListener("click", () => {
    if (started) return;
    started = true;
    startBtn.disabled = true;
    // startTap() starts all four requests before any await, inside this handler.
    void startTap(audio).then((g) => {
      grants = g;
      soundStatus = createSoundStatus(g.sound);
      feedback = createTapFeedback({ haptic: tapHaptic, audio, soundStatus });
      signalOutput = createSignalOutput({ audio, flash });
      tiltEl.textContent = grantLine("Tilt", g.tilt);
      shakeEl.textContent = grantLine("Shake", g.shake);
      soundEl.textContent = grantLine("Sound", g.sound);
      wakeEl.textContent = grantLine("Wake lock", g.wakeLock);
      grantsEl.hidden = false;
      keepWakeLock((w) => {
        wakeEl.textContent = grantLine("Wake lock", w);
      });
      if (initialRoom !== "" && link.rejoin(initialRoom)) return; // status "joining" shows the joining view
      showJoin();
    });
  });

  window.addEventListener("pagehide", () => {
    uprightNote.dispose();
    disposeController();
    flash.dispose();
    link.dispose();
  });
  // A page restored from the back/forward cache has a disposed link, which cannot restart.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });

  show("start");
}

main();
