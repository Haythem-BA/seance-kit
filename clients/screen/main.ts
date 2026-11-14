import { createScreenLink } from "../../kit/sync/screen-link.ts";
import type { ScreenStatus, ScreenStore } from "../../kit/sync/screen-link.ts";
import type { SocketLike } from "../../kit/sync/phone-link.ts";
import type { DelayStatsTable } from "../../kit/sync/delay-stats.ts";
import { createDelayPanel, isDebugOn } from "./delay-panel.ts";
import { mountDebugControls } from "./debug-controls.ts";
import type { DebugControls } from "./debug-controls.ts";
import { createPlayerListView } from "./player-list-view.ts";
import { createRoomView } from "./room-view.ts";

export const STORE_KEY = "seance-screen";
export const REPLACED_TEXT = "This room is now shown in another tab or window. Reload this page to show it here again.";
export const ROOM_CLOSED_TEXT = "This room was closed. Press \"New room\" to start another.";
export const ROOM_LOST_TEXT = "Room lost \u2014 start a new room";
export const UNREACHABLE_TEXT = "Could not reach the server \u2014 try again";
export const NEW_ROOM_LOST_TEXT = "Room lost \u2014 everyone scan the new code";
export const RECONNECTING_STATUS_TEXT = "Reconnecting\u2026";
export const NEW_ROOM_LOST_MS = 10_000;

/** sessionStorage-backed token store. A missing or broken value counts as none. */
function createStore(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">): ScreenStore {
  return {
    get() {
      try {
        const raw = storage.getItem(STORE_KEY);
        if (raw === null) return null;
        const v: unknown = JSON.parse(raw);
        if (typeof v !== "object" || v === null) return null;
        const { tok, room } = v as { tok?: unknown; room?: unknown };
        if (typeof tok !== "string" || typeof room !== "string" || tok === "" || room === "") return null;
        return { tok, room };
      } catch {
        return null;
      }
    },
    set(v) {
      try {
        storage.setItem(STORE_KEY, JSON.stringify({ tok: v.tok, room: v.room }));
      } catch {
        // storage unavailable: the link still works for this page load
      }
    },
    clear() {
      try {
        storage.removeItem(STORE_KEY);
      } catch {
        // ignore
      }
    },
  };
}

/** Minimal in-memory stand-in used when sessionStorage is blocked. */
function createMemoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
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

/** Reading `sessionStorage` can throw when storage is blocked. */
function pickStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  try {
    return sessionStorage;
  } catch {
    return createMemoryStorage();
  }
}

function wsUrl(loc: Location): string {
  return `${loc.protocol === "https:" ? "wss:" : "ws:"}//${loc.host}/ws`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className !== undefined) e.className = className;
  return e;
}

function main(): void {
  const app = document.getElementById("app");
  if (app === null) return;

  const statusEl = el("p", "status");
  const roomEl = el("div", "room");
  const playersEl = el("div", "players");
  const actionsEl = el("div", "actions");
  const delayEl = el("div", "delay-panel");
  const newRoomBtn = el("button", "new-room");
  newRoomBtn.type = "button";
  newRoomBtn.textContent = "New room";
  const retryBtn = el("button", "retry");
  retryBtn.type = "button";
  retryBtn.textContent = "Try again";
  retryBtn.hidden = true;
  actionsEl.append(newRoomBtn, retryBtn);
  app.append(statusEl, roomEl, playersEl, actionsEl, delayEl);

  const link = createScreenLink({
    url: wsUrl(location),
    openSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    now: () => performance.now(),
    setTimer: (ms, fn) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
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
    store: createStore(pickStorage()),
  });

  const roomView = createRoomView(roomEl);
  const debugOn = isDebugOn(location.search);
  const debugEl = el("div", "debug-controls");
  const debugControls: DebugControls | null = debugOn ? mountDebugControls(debugEl, link) : null;
  if (debugOn) app.append(debugEl);
  const playerView = createPlayerListView(
    playersEl,
    debugControls === null ? undefined : (p) => debugControls.extra(p),
  );
  // The panel reads stats through the link, which owns the table.
  const statsTable: Pick<DelayStatsTable, "stats"> = {
    stats: (id) => link.stats(id),
  };
  createDelayPanel(delayEl, {
    stats: statsTable,
    players: () => link.players,
    now: () => performance.now(),
    shown: isDebugOn(location.search),
  });

  let lostBannerUntil = 0;
  let lostTimer: ReturnType<typeof setTimeout> | null = null;

  function render(): void {
    const s: ScreenStatus = link.status;
    const room = link.room;
    retryBtn.hidden = !(s === "room-lost" && link.lostReason === "unreachable");
    let text = "";
    switch (s) {
      case "connecting":
        text = "Connecting\u2026";
        break;
      case "reconnecting":
        text = RECONNECTING_STATUS_TEXT;
        break;
      case "replaced":
        text = REPLACED_TEXT;
        break;
      case "room-closed":
        text = ROOM_CLOSED_TEXT;
        break;
      case "room-lost":
        text = link.lostReason === "unreachable" ? UNREACHABLE_TEXT : ROOM_LOST_TEXT;
        break;
      case "ready":
        text = performance.now() < lostBannerUntil ? NEW_ROOM_LOST_TEXT : "";
        break;
      case "server-full":
        break;
    }
    statusEl.textContent = text;

    if (s === "server-full") roomView.show({ kind: "server-full" });
    else if ((s === "ready" || s === "reconnecting") && room !== null) {
      roomView.show({
        kind: "room",
        code: room.code,
        ...(room.base !== null ? { base: room.base } : {}),
        origin: location.origin,
        location: { protocol: location.protocol, hostname: location.hostname },
      });
    } else roomView.show({ kind: "none" });
    playerView.update(link.players);
  }

  let lastShownCode: string | null = null;
  link.onStatus((s) => {
    if (s === "ready" && link.room !== null) {
      const code = link.room.code;
      if (link.room.lost && code !== lastShownCode) {
        lostBannerUntil = performance.now() + NEW_ROOM_LOST_MS;
        if (lostTimer !== null) clearTimeout(lostTimer);
        lostTimer = setTimeout(() => {
          lostBannerUntil = 0;
          render();
        }, NEW_ROOM_LOST_MS);
      }
      lastShownCode = code;
    }
    render();
  });
  link.onPlayers(() => render());

  newRoomBtn.addEventListener("click", () => link.newRoom());
  retryBtn.addEventListener("click", () => link.start("auto"));
  window.addEventListener("pagehide", () => link.dispose());
  // A page restored from the back/forward cache has a disposed link, which cannot restart.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });

  const params = new URLSearchParams(location.search);
  if (params.get("new") === "1") {
    link.start("new");
    params.delete("new");
    const qs = params.toString();
    history.replaceState(null, "", location.pathname + (qs === "" ? "" : `?${qs}`) + location.hash);
  } else {
    link.start("auto");
  }
  render();
}

main();
