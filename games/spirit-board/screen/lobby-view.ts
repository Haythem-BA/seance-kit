// The DOM of the Lobby_Screen: built once, updated from `DomFrame.lobby` only when the data changed.
// Colours, fonts and motion values come from the CSS variables that look.ts sets (Theme and Motion_File).
import type { DomFrame, ShellInfo } from "./screen-frame.ts";
import type { SeatRow } from "../host/seat-rows.ts";
import type { GuideCount } from "../rules/rules.ts";

export const LOBBY_TITLE_TEXT = "Spirit Board";
export const LOBBY_TASK_TEXT = "A spirit is here. Find its name before the candle dies.";
export const RULE_LINE_TEXTS = [
  "One of you reads the signs aloud.",
  "Another moves the pointer from what is said.",
  "Spell the ghost's name before the candle dies.",
] as const;
export const SCAN_TEXT = "Scan to join";
export const ROOM_CODE_LABEL = "Room code";
export const EMPTY_SEAT_TEXT = "Empty seat";
export const PHANTOM_MARK_TEXT = "Phantom";
export const RECONNECTING_LABEL = "reconnecting";
export const AWAY_LABEL = "away";
export const START_LABEL = "Start";
export const RETRY_LABEL = "Try again";
export const SERVER_FULL_MESSAGE = "The server has no free rooms right now. Please try again later.";
export const JOIN_FAILED_MESSAGE = "The Phantoms could not join. Press Start to try again.";

export type LobbyData = NonNullable<DomFrame["lobby"]>;

export type LobbyViewParts<M extends string> = {
  doc: Document;
  /** The Screen_Shell parts the view uses. */
  shell: { drawQr(canvas: HTMLCanvasElement, text: string): void; retry(): void };
  /** The Seat_Mode options, first one selected at the start. */
  options: readonly { mode: M; label: string }[];
  /** The Guides_Setting choices, first one selected at the start. */
  guideOptions: readonly { count: GuideCount; label: string }[];
  onStart(): void;
};

export type LobbyView<M extends string> = {
  root: HTMLElement;
  update(lobby: LobbyData | null): void;
  /** The selected Seat_Mode (kept while the Option_Row is hidden). */
  mode(): M;
  /** The selected Guides_Setting (kept while the Guides row is hidden). Not sent to any Phone. */
  guides(): GuideCount;
};

export function createLobbyView<M extends string>(parts: LobbyViewParts<M>): LobbyView<M> {
  const { doc, shell, options, guideOptions, onStart } = parts;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (className !== undefined) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // The shared option-row builder: one group of native buttons with one aria-pressed, first choice selected.
  // Both the Guides row and the Seat_Mode row are built here.
  type Choice<V> = { value: V; label: string };
  const optionRow = <V>(className: string, choices: readonly Choice<V>[]): { row: HTMLElement; value(): V } => {
    let selected: V = choices[0]!.value;
    const row = el("div", className);
    row.setAttribute("role", "group");
    row.style.minHeight = "var(--option-row-h)";
    const buttons: { value: V; button: HTMLButtonElement }[] = [];
    const sync = (): void => {
      for (const b of buttons) b.button.setAttribute("aria-pressed", b.value === selected ? "true" : "false");
    };
    for (const choice of choices) {
      const button = el("button", "option", choice.label);
      button.type = "button";
      button.addEventListener("click", () => {
        selected = choice.value;
        sync();
      });
      buttons.push({ value: choice.value, button });
      row.append(button);
    }
    sync();
    return { row, value: () => selected };
  };

  // ---- left column ----
  const title = el("h1", "title", LOBBY_TITLE_TEXT);
  const task = el("p", "task", LOBBY_TASK_TEXT);
  // Same font family and size as `.task` in look.ts: the family is inherited there, so it is set here to the same var.
  const ruleLines = RULE_LINE_TEXTS.map((text) => {
    const p = el("p", "rule-line", text);
    p.style.color = "var(--c-gold)";
    p.style.fontFamily = "var(--f-body)";
    p.style.fontSize = "clamp(1rem, 1.25vw, 1.5rem)";
    p.style.margin = "0";
    return p;
  });
  const qrCard = el("div", "qr-card");
  qrCard.style.transform = "rotate(var(--m-qr-turn))";
  const joinUrl = el("p", "join-url");
  joinUrl.style.overflowWrap = "anywhere";
  const warnings = el("div", "warnings");
  const statusLine = el("div", "status-line");
  const statusText = el("span", "status-text");
  const retryBtn = el("button", "retry", RETRY_LABEL);
  retryBtn.type = "button";
  retryBtn.addEventListener("click", () => shell.retry());
  statusLine.append(statusText, retryBtn);
  const left = el("div", "lobby-left");
  left.append(title, task, ...ruleLines, qrCard, joinUrl, warnings, statusLine);

  // ---- middle column ----
  const seatList = el("ul", "seat-rows");
  const reserved = el("div", "reserved-row");
  reserved.style.height = "var(--option-row-h)";

  // The Guides row sits above the Seat_Mode row in the Reserved_Row; the Guides row uses `showGuidesChoice` (2 or more Human_Players), the Seat_Mode row `showSeatChoice`.
  const guidesRow = optionRow<GuideCount>(
    "guides-row",
    guideOptions.map((o) => ({ value: o.count, label: o.label })),
  );
  reserved.append(guidesRow.row);
  const seatRow = optionRow<M>(
    "option-row",
    options.map((o) => ({ value: o.mode, label: o.label })),
  );
  const optionRowEl = seatRow.row;

  const startBtn = el("button", "start", START_LABEL);
  startBtn.type = "button";
  startBtn.addEventListener("click", () => onStart());
  const serverFull = el("p", "server-full", SERVER_FULL_MESSAGE);
  const joinFailed = el("p", "join-failed", JOIN_FAILED_MESSAGE);
  serverFull.hidden = true;
  joinFailed.hidden = true;
  const middle = el("div", "lobby-middle");
  middle.append(seatList, reserved, optionRowEl, startBtn, serverFull, joinFailed);

  // ---- right column: empty, the scene canvas draws the Lobby_Candle here ----
  const right = el("div", "lobby-right");

  const root = el("div", "lobby");
  root.style.display = "grid";
  root.style.gridTemplateColumns = "1fr 1fr auto";
  root.append(left, middle, right);

  // ---- updates, each only when its data changed ----
  const last: Record<string, string> = {};
  const changed = (key: string, data: unknown): boolean => {
    const next = JSON.stringify(data);
    if (last[key] === next) return false;
    last[key] = next;
    return true;
  };

  const buildQr = (room: ShellInfo["room"]): void => {
    qrCard.replaceChildren();
    qrCard.append(el("p", "qr-scan", SCAN_TEXT));
    if (room !== null) {
      const canvas = el("canvas", "qr-canvas");
      qrCard.append(canvas);
      shell.drawQr(canvas, room.url);
    }
    qrCard.append(el("p", "qr-label", ROOM_CODE_LABEL));
    if (room !== null) qrCard.append(el("p", "qr-code", room.code));
  };

  const buildRows = (rows: readonly SeatRow[]): void => {
    seatList.replaceChildren();
    for (const row of rows) {
      const li = el("li", "seat-row");
      const p = row.player;
      const candle = el("span", p === null ? "seat-candle out" : p.status === "connected" ? "seat-candle lit" : "seat-candle dim");
      const name = el("span", p === null ? "seat-name empty" : "seat-name", p === null ? EMPTY_SEAT_TEXT : p.name);
      name.style.overflowWrap = "anywhere";
      li.append(candle, el("span", "seat-slot", String(row.slot)), name);
      if (p !== null) {
        if (p.phantom) li.append(el("span", "phantom-mark", PHANTOM_MARK_TEXT));
        if (p.status === "dropped") li.append(el("span", "seat-status reconnecting", RECONNECTING_LABEL));
        if (p.status === "unknown") li.append(el("span", "seat-status away", AWAY_LABEL));
      }
      seatList.append(li);
    }
  };

  return {
    root,
    mode: () => seatRow.value(),
    guides: () => guidesRow.value(),
    update(lobby) {
      root.hidden = lobby === null;
      if (lobby === null) return;
      const room = lobby.shell.room;

      if (changed("room", room === null ? null : { code: room.code, url: room.url })) {
        buildQr(room);
        joinUrl.textContent = room === null ? "" : room.url;
      }
      if (changed("warnings", room === null ? [] : room.warnings)) {
        warnings.replaceChildren();
        for (const w of room === null ? [] : room.warnings) warnings.append(el("p", "warning", w));
      }
      if (changed("status", { s: lobby.shell.status, r: lobby.shell.retry })) {
        statusText.textContent = lobby.shell.status;
        statusLine.hidden = lobby.shell.status === "" && !lobby.shell.retry;
        retryBtn.hidden = !lobby.shell.retry;
      }
      if (changed("rows", lobby.rows)) buildRows(lobby.rows);
      if (changed("choice", lobby.showSeatChoice)) {
        // Hidden but keeps its space, out of the Tab order and out of assistive technology.
        optionRowEl.style.visibility = lobby.showSeatChoice ? "visible" : "hidden";
      }
      if (changed("guidesChoice", lobby.showGuidesChoice)) {
        guidesRow.row.style.visibility = lobby.showGuidesChoice ? "visible" : "hidden";
      }
      if (changed("start", lobby.startEnabled)) startBtn.disabled = !lobby.startEnabled;
      if (changed("messages", { f: lobby.shell.serverFull, j: lobby.joinFailed })) {
        serverFull.hidden = !lobby.shell.serverFull;
        joinFailed.hidden = !lobby.joinFailed;
      }
      if (changed("column", lobby.column)) right.style.width = `${lobby.column}px`;
    },
  };
}
