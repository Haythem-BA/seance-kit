// The DOM of the Lobby_Screen: built once, updated from `DomFrame.lobby` only when the data changed.
// Colours, fonts and motion values come from the CSS variables that look.ts sets (Theme and Motion_File).
import type { DomFrame, ShellInfo } from "./screen-frame.ts";
import type { SeatRow } from "../host/seat-rows.ts";
import type { GuideCount } from "../rules/rules.ts";

export const LOBBY_TITLE_TEXT = "Spirit Board";
export const LOBBY_TASK_TEXT = "A spirit is here. Find its name before the candle dies.";
export const RULE_LINE_TEXTS = [
  "One of you reads the signs aloud.",
  "Another listens and moves the pointer.",
  "Together, spell the ghost's name.",
] as const;
export const WAIT_HINT_TEXT = "Waiting for players…";
export const GUIDES_LABEL_TEXT = "Who moves the planchette?";
export const GUIDES_HINT_TEXT = "More hands: they must tilt together.";
export const SEAT_LABEL_TEXT = "Fewer than 4 players?";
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
  const optionRow = <V>(
    className: string,
    choices: readonly Choice<V>[],
  ): { row: HTMLElement; value(): V; select(v: V): void; setDisabled(v: V, off: boolean): void } => {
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
        if (button.disabled) return;
        selected = choice.value;
        sync();
      });
      buttons.push({ value: choice.value, button });
      row.append(button);
    }
    sync();
    return {
      row,
      value: () => selected,
      select(v: V) {
        selected = v;
        sync();
      },
      setDisabled(v: V, off: boolean) {
        for (const b of buttons) if (b.value === v) b.button.disabled = off;
      },
    };
  };

  // A small caption or hint above or below an option row. The colour is passed in (a Theme variable);
  // the font and size come from the CSS class.
  const caption = (className: string, text: string, colour: string): HTMLElement => {
    const p = el("p", className, text);
    p.style.color = colour;
    p.style.margin = "0";
    return p;
  };

  // ---- left column ----
  const title = el("h1", "title", LOBBY_TITLE_TEXT);
  const task = el("p", "task", LOBBY_TASK_TEXT);
  const ruleLines = RULE_LINE_TEXTS.map((text) => {
    const p = el("p", "rule-line", text);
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

  // Each row sits in a block with its label (and hint). The Guides block sits above the Seat_Mode block in the
  // Reserved_Row. The Guides block uses `showGuidesChoice` (2 or more Human_Players), the Seat_Mode block `showSeatChoice`.
  const guidesRow = optionRow<GuideCount>(
    "guides-row",
    guideOptions.map((o) => ({ value: o.count, label: o.label })),
  );
  const guidesBlock = el("div", "guides-block");
  guidesBlock.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:4px";
  guidesBlock.append(
    caption("guides-label", GUIDES_LABEL_TEXT, "var(--c-moon)"),
    guidesRow.row,
    caption("guides-hint", GUIDES_HINT_TEXT, "var(--c-ghost-dim)"),
  );
  reserved.append(guidesBlock);
  const seatRow = optionRow<M>(
    "option-row",
    options.map((o) => ({ value: o.mode, label: o.label })),
  );
  const seatBlock = el("div", "seat-block");
  seatBlock.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:4px";
  seatBlock.append(caption("seat-label", SEAT_LABEL_TEXT, "var(--c-moon)"), seatRow.row);

  // Shown while no human Player has joined, in the place of the two choice rows (which are hidden then).
  const waitHint = el("p", "wait-hint", WAIT_HINT_TEXT);
  waitHint.style.margin = "0";
  waitHint.hidden = true;

  const startBtn = el("button", "start", START_LABEL);
  startBtn.type = "button";
  startBtn.addEventListener("click", () => onStart());
  const serverFull = el("p", "server-full", SERVER_FULL_MESSAGE);
  const joinFailed = el("p", "join-failed", JOIN_FAILED_MESSAGE);
  serverFull.hidden = true;
  joinFailed.hidden = true;
  const middle = el("div", "lobby-middle");
  middle.append(seatList, waitHint, reserved, seatBlock, startBtn, serverFull, joinFailed);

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
        seatBlock.style.visibility = lobby.showSeatChoice ? "visible" : "hidden";
      }
      if (changed("guidesChoice", lobby.showGuidesChoice)) {
        guidesBlock.style.visibility = lobby.showGuidesChoice ? "visible" : "hidden";
      }
      if (changed("humans", lobby.humans)) {
        // No human Player yet: the Wait_Hint shows over the gap of the two choice rows, which keep their space
        // (spirit-board-look 6.12), so the panel does not jump when the first human joins.
        waitHint.hidden = lobby.humans !== 0;
        // A Guides choice above the Human_Players count is disabled. A higher selection falls back to the
        // highest enabled choice (Requirements 1.8, 1.9). With no enabled choice, the selection stays as it is.
        const counts = guideOptions.map((o) => o.count);
        for (const count of counts) guidesRow.setDisabled(count, count > lobby.humans);
        const enabled = counts.filter((count) => count <= lobby.humans);
        if (enabled.length > 0 && guidesRow.value() > lobby.humans) guidesRow.select(enabled.reduce((a, b) => (b > a ? b : a)));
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
