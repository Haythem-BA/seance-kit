import { createPhoneLink } from "../../kit/sync/phone-link.ts";
import type { SocketLike, TokenStore } from "../../kit/sync/phone-link.ts";
import { createJoinForm, roomFromSearch } from "./join-form.ts";
import { keepWakeLock, startTap } from "./start-tap.ts";
import type { Grant } from "./start-tap.ts";
import { createTestPad } from "./test-pad.ts";
import type { TestPad } from "./test-pad.ts";

export const TOKEN_PREFIX = "seance-tok-";
export const START_TEXT = "Touch to start";
export const JOINING_TEXT = "Joining\u2026";
export const RECONNECTING_TEXT = "Reconnecting\u2026";
export const SCREEN_AWAY_TEXT = "The screen is away. Waiting for it to come back\u2026";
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
  const motionEl = document.createElement("p");
  const wakeEl = document.createElement("p");
  grantsEl.append(motionEl, wakeEl);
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
  const overlay = document.createElement("div");
  overlay.className = "screen-away-overlay";
  overlay.hidden = true;
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;" +
    "background:rgba(0,0,0,0.85);color:#fff;text-align:center;padding:1rem;touch-action:none";
  const overlayText = document.createElement("p");
  overlayText.textContent = SCREEN_AWAY_TEXT;
  overlay.append(overlayText);
  for (const type of ["pointerdown", "click"]) {
    overlay.addEventListener(type, (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
  }
  document.body.append(overlay);

  function setAway(away: boolean): void {
    overlay.hidden = !away;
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

  let motion: Grant = "not supported";
  let pad: TestPad | null = null;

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
    pad?.dispose();
    pad = createTestPad(document, {
      motion,
      setInput: (v) => link.setInput(v),
      sendEvent: (p) => link.sendEvent(p),
    });
    const who = document.createElement("p");
    who.textContent = `${name} \u2014 slot ${slot + 1}`;
    sections.joined.replaceChildren(who, pad.element);
    show("joined");
  }

  /** Final view for kicked, replaced and room-closed. The token is already handled by the link. */
  function showEnded(text: string, room: string | undefined): void {
    setAway(false);
    pad?.dispose();
    pad = null;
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
      case "status":
        if (ev.status === "joining") show("joining");
        else if (ev.status === "reconnecting") {
          setAway(false);
          show("reconnecting");
        } else if (ev.status === "screen-away") setAway(true);
        else if (ev.status === "connected") setAway(false);
        return;
      case "ended":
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

  /** Room to rejoin: the `?room=` value, else the first stored token (storage permitting). */
  function storedRoom(): string {
    if (initialRoom !== "") return initialRoom;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k !== null && k.startsWith(TOKEN_PREFIX)) return k.slice(TOKEN_PREFIX.length);
      }
    } catch {
      // storage blocked: no rejoin
    }
    return "";
  }

  let started = false;
  startBtn.addEventListener("click", () => {
    if (started) return;
    started = true;
    startBtn.disabled = true;
    // startTap() starts both requests before any await, inside this handler.
    void startTap().then((g) => {
      motion = g.motion;
      motionEl.textContent = grantLine("Motion", g.motion);
      wakeEl.textContent = grantLine("Wake lock", g.wakeLock);
      grantsEl.hidden = false;
      keepWakeLock((w) => {
        wakeEl.textContent = grantLine("Wake lock", w);
      });
      const room = storedRoom();
      if (room !== "" && link.rejoin(room)) return; // status "joining" shows the joining view
      showJoin();
    });
  });

  window.addEventListener("pagehide", () => link.dispose());
  // A page restored from the back/forward cache has a disposed link, which cannot restart.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });

  show("start");
}

main();
