import type { DelayStatsTable } from "../../kit/sync/delay-stats.ts";
import type { Ms } from "../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";

export const REFRESH_MS = 500;
export const NO_DATA_TEXT = "no data";

export type ToggleKeyEvent = {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
};

/** True for `d` / `D` without Ctrl, Alt or Meta and not auto-repeated (13.16). */
export function isToggleKey(e: ToggleKeyEvent): boolean {
  return (e.key === "d" || e.key === "D") && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat;
}

/** True when the query string has `debug=1` (13.14, 13.15). */
export function isDebugOn(search: string): boolean {
  return new URLSearchParams(search).get("debug") === "1";
}

export function formatRate(rate: number): string {
  return rate.toFixed(1);
}

export function formatMs(value: number | null): string {
  return value === null ? NO_DATA_TEXT : `${Math.round(value)} ms`;
}

export type DelayPanelOptions = {
  stats: Pick<DelayStatsTable, "stats">;
  /** Current player list (the panel shows connected Players only). */
  players(): readonly PlayerEntry[];
  /** The screen's own clock. */
  now(): Ms;
  /** Initial visibility, from `isDebugOn(location.search)`. */
  shown: boolean;
};

export type DelayPanel = {
  show(): void;
  hide(): void;
  toggle(): void;
  isShown(): boolean;
  /** Redraws the table once now. */
  refresh(): void;
  /** Hides the panel and removes the key listener. */
  dispose(): void;
};

/** Delay_Stats_Panel: hidden unless asked, redraws every 500 ms while shown. Names via textContent only. */
export function createDelayPanel(container: HTMLElement, opts: DelayPanelOptions): DelayPanel {
  const doc = container.ownerDocument;
  let timer: ReturnType<typeof setInterval> | null = null;
  let shown = false;

  function refresh(): void {
    const table = doc.createElement("table");
    table.className = "delay-table";
    const head = doc.createElement("tr");
    for (const h of ["Player", "msg/s", "median", "p95"]) {
      const th = doc.createElement("th");
      th.textContent = h;
      head.append(th);
    }
    table.append(head);
    const now = opts.now();
    const connected = opts.players().filter((p) => p.st === "connected");
    for (const p of [...connected].sort((a, b) => a.slot - b.slot)) {
      const s = opts.stats.stats(p.id, now);
      const tr = doc.createElement("tr");
      for (const text of [p.name, formatRate(s.rate), formatMs(s.median), formatMs(s.p95)]) {
        const td = doc.createElement("td");
        td.textContent = text;
        tr.append(td);
      }
      table.append(tr);
    }
    container.replaceChildren(table);
  }

  function show(): void {
    if (shown) return;
    shown = true;
    container.hidden = false;
    refresh();
    timer = setInterval(refresh, REFRESH_MS);
  }

  function hide(): void {
    shown = false;
    container.hidden = true;
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    container.replaceChildren();
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (isToggleKey(e)) panel.toggle();
  }

  const panel: DelayPanel = {
    show,
    hide,
    toggle() {
      if (shown) hide();
      else show();
    },
    isShown: () => shown,
    refresh,
    dispose() {
      hide();
      doc.removeEventListener("keydown", onKeyDown);
    },
  };

  doc.addEventListener("keydown", onKeyDown);
  if (opts.shown) show();
  else hide();
  return panel;
}
