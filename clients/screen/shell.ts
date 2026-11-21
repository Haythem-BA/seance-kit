import { createScreenLink } from "../../kit/sync/screen-link.ts";
import type { PlayerEntry, ScreenLink, ScreenStatus, ScreenStore } from "../../kit/sync/screen-link.ts";
import type { SocketLike } from "../../kit/sync/phone-link.ts";
import { createPlayerListView } from "./player-list-view.ts";
import { createRoomView, drawQr, joinUrl, warnings } from "./room-view.ts";
import type { PageLocation } from "./room-view.ts";
import { STORE_KEY } from "../../kit/sync/end-stored-room.ts";
import type { StoredRoom } from "../../kit/sync/end-stored-room.ts";

export const REPLACED_TEXT = "This room is now shown in another tab or window. Reload this page to show it here again.";
export const ROOM_CLOSED_TEXT = "This room was closed. Press \"New room\" to start another.";
export const ROOM_LOST_TEXT = "Room lost \u2014 start a new room";
export const UNREACHABLE_TEXT = "Could not reach the server \u2014 try again";
export const NEW_ROOM_LOST_TEXT = "Room lost \u2014 everyone scan the new code";
export const RECONNECTING_STATUS_TEXT = "Reconnecting\u2026";
export const NEW_ROOM_LOST_MS = 10_000;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Parses the stored value. A missing or broken value counts as none. */
function readStored(storage: StorageLike): Partial<StoredRoom> | null {
  try {
    const raw = storage.getItem(STORE_KEY);
    if (raw === null) return null;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return null;
    return v as Partial<StoredRoom>;
  } catch {
    return null;
  }
}

/** sessionStorage-backed token store. `set` also writes this page's Game_Id as `game`. */
export function createStore(storage: StorageLike, gameId: string): ScreenStore {
  return {
    get() {
      const v = readStored(storage);
      if (v === null) return null;
      const { tok, room } = v;
      if (typeof tok !== "string" || typeof room !== "string" || tok === "" || room === "") return null;
      return { tok, room };
    },
    set(v) {
      try {
        const stored: StoredRoom = { tok: v.tok, room: v.room, game: gameId };
        storage.setItem(STORE_KEY, JSON.stringify(stored));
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

/** The stored Game_Id, or null when there is no stored value or no `game` field. */
export function readStoredGame(storage: StorageLike): string | null {
  const v = readStored(storage);
  if (v === null || typeof v.game !== "string") return null;
  return v.game;
}

/**
 * "auto" rejoins the stored Room. Only a stored Room of this same game is rejoined;
 * a missing or other Game_Id starts a new Room.
 */
export function startModeFor(storedGame: string | null, gameId: string): "auto" | "new" {
  return storedGame === gameId ? "auto" : "new";
}

/** Minimal in-memory stand-in used when sessionStorage is blocked. */
function createMemoryStorage(): StorageLike {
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
function pickStorage(win: Window): StorageLike {
  try {
    return win.sessionStorage;
  } catch {
    return createMemoryStorage();
  }
}

function wsUrl(loc: Location): string {
  return `${loc.protocol === "https:" ? "wss:" : "ws:"}//${loc.host}/ws`;
}

/** What the shell shows, as data, for a game that builds its own Lobby DOM. */
export type ShellInfo = {
  /** The status line text, "" when none. */
  status: string;
  /** "Try again" applies. */
  retry: boolean;
  room: { code: string; url: string; warnings: readonly string[] } | null;
  serverFull: boolean;
};

/** Holds the latest ShellInfo and tells listeners when it changed. */
export function createInfoStore(initial: ShellInfo): {
  get(): ShellInfo;
  set(next: ShellInfo): void;
  on(fn: () => void): () => void;
} {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(next) {
      if (JSON.stringify(next) === JSON.stringify(current)) return;
      current = next;
      for (const fn of [...listeners]) fn();
    },
    on(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

/** The room part of ShellInfo: set only while a room is shown (not for "server full" or no room). */
export function roomInfo(
  room: { code: string; base: string | null } | null,
  shown: boolean,
  origin: string,
  location: PageLocation,
  phonePath: string,
): ShellInfo["room"] {
  if (!shown || room === null) return null;
  const base = room.base ?? undefined;
  return { code: room.code, url: joinUrl(base, origin, room.code, phonePath), warnings: warnings(base, location) };
}

export type ScreenShell = {
  link: ScreenLink;
  wsUrl: string;
  /** Status line and "Try again". */
  status: HTMLElement;
  /** Room_Code, QR code, warnings, "server full". */
  room: HTMLElement;
  /** Player list. */
  players: HTMLElement;
  info(): ShellInfo;
  /** Calls `fn` when the info changed. Returns a function that stops it. */
  onInfo(fn: () => void): () => void;
  drawQr(canvas: HTMLCanvasElement, text: string): void;
  /** Same as "Try again". */
  retry(): void;
};

export function startScreenShell(opts: {
  doc: Document;
  win: Window;
  /** "/phone/" or "/spirit-board/phone/". */
  phonePath: string;
  /** This page's Game_Id: "spirit-board", "ghost-run" or "demo". */
  gameId: string;
  /** Optional node appended to a Player's row (the demo's debug "Signal" button). */
  playerExtra?: (p: PlayerEntry) => Node | null;
}): ScreenShell {
  const { doc, win, phonePath, playerExtra, gameId } = opts;
  const loc = win.location;
  const storage = pickStorage(win);
  // Read before the link can write the store.
  const storedGame = readStoredGame(storage);

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (className !== undefined) e.className = className;
    return e;
  };

  const statusEl = el("div", "status-line");
  const statusText = el("p", "status");
  const retryBtn = el("button", "retry");
  retryBtn.type = "button";
  retryBtn.textContent = "Try again";
  retryBtn.hidden = true;
  statusEl.append(statusText, retryBtn);
  const roomEl = el("div", "room");
  const playersEl = el("div", "players");

  const url = wsUrl(loc);
  const link = createScreenLink({
    url,
    openSocket: (u) => new WebSocket(u) as unknown as SocketLike,
    now: () => win.performance.now(),
    setTimer: (ms, fn) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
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
    store: createStore(storage, gameId),
  });

  const roomView = createRoomView(roomEl);
  const playerView = createPlayerListView(playersEl, playerExtra);

  const infoStore = createInfoStore({ status: "", retry: false, room: null, serverFull: false });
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
        text = win.performance.now() < lostBannerUntil ? NEW_ROOM_LOST_TEXT : "";
        break;
      case "server-full":
        break;
    }
    statusText.textContent = text;

    if (s === "server-full") roomView.show({ kind: "server-full" });
    else if ((s === "ready" || s === "reconnecting") && room !== null) {
      roomView.show({
        kind: "room",
        code: room.code,
        ...(room.base !== null ? { base: room.base } : {}),
        origin: loc.origin,
        location: { protocol: loc.protocol, hostname: loc.hostname },
        phonePath,
      });
    } else roomView.show({ kind: "none" });
    playerView.update(link.players);

    const shown = (s === "ready" || s === "reconnecting") && room !== null;
    infoStore.set({
      status: text,
      retry: !retryBtn.hidden,
      room: roomInfo(room, shown, loc.origin, { protocol: loc.protocol, hostname: loc.hostname }, phonePath),
      serverFull: s === "server-full",
    });
  }

  let lastShownCode: string | null = null;
  link.onStatus((s) => {
    if (s === "ready" && link.room !== null) {
      const code = link.room.code;
      if (link.room.lost && code !== lastShownCode) {
        lostBannerUntil = win.performance.now() + NEW_ROOM_LOST_MS;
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

  const retry = (): void => link.start("auto");
  retryBtn.addEventListener("click", retry);
  win.addEventListener("pagehide", () => link.dispose());
  // A page restored from the back/forward cache has a disposed link, which cannot restart.
  win.addEventListener("pageshow", (event) => {
    if ((event as PageTransitionEvent).persisted) loc.reload();
  });

  const params = new URLSearchParams(loc.search);
  if (params.get("new") === "1") {
    link.start("new");
    params.delete("new");
    const qs = params.toString();
    win.history.replaceState(null, "", loc.pathname + (qs === "" ? "" : `?${qs}`) + loc.hash);
  } else {
    link.start(startModeFor(storedGame, gameId));
  }
  render();

  return {
    link,
    wsUrl: url,
    status: statusEl,
    room: roomEl,
    players: playersEl,
    info: () => infoStore.get(),
    onInfo: (fn) => infoStore.on(fn),
    drawQr,
    retry,
  };
}
