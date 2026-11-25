// The DOM lobby of the Ghost Run Screen (Requirement 5). It is built in the 960 x 540 stage: the
// title, tagline, QR card, room code, the rule panel with three rule lines, the seat row with the
// Moon_Rope, the hint, the notice and the Start button. The text and the disabled state come from
// lobbyStatusText. Positions and the inline styles are scene units from design.md section 5.
import type { HostView, RoundHost } from "../host/round-host.ts";
import { FONTS, GHOST_BODY_PATH, LOBBY_ART, PALETTE, SEAT_COLOURS } from "../theme.ts";
import { GHOST_OUTLINE, ghostFaceSvg } from "../look/ghost-face.ts";
import { nameTagWidth } from "./draw-ghosts.ts";
import { lobbyStatusText } from "./frame.ts";
import { applyFit, createStage, fitScene } from "./stage.ts";

/** The part of the Screen_Shell the lobby uses. ScreenShell satisfies it structurally. */
export type LobbyShell = {
  drawQr(canvas: HTMLCanvasElement, text: string): void;
  info(): { room: { code: string; url: string } | null };
  onInfo(fn: () => void): () => void;
};

export type LobbyViewParts = {
  doc: Document;
  win: Window;
  shell: LobbyShell;
  host: Pick<RoundHost, "start">;
};

/** The Host_View fields the lobby reads. `names` lists the human names in slot order. */
export type LobbyViewState = Pick<
  HostView,
  "humans" | "names" | "phantoms" | "waiting" | "joinFailed"
>;

export type LobbyView = {
  /** The stage div. The screen attaches it while the phase is `lobby`. */
  element: HTMLElement;
  /** Shows the view. The seat names come from `view.names`. */
  update(view: LobbyViewState): void;
  dispose(): void;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const QR_PX = 196;
/** Scale of the seat ghosts (Requirement 6.7 and the brief). */
const SEAT_GHOST_SCALE = 1.05;
const GHOST_W = 60 * SEAT_GHOST_SCALE;
const GHOST_H = 72 * SEAT_GHOST_SCALE;
/** The seat row: the thread runs from x 400 to 820, and the four seats are centred on x 610. */
const SEAT_CENTRES = [415, 545, 675, 805];
/** The feet of the seat ghosts sit on the thread at y 452. */
const GHOST_TOP = 452 - GHOST_H;
const TAG_TOP = GHOST_TOP - 28;
const TAG_H = 21;
const RULE_Y = [192, 250, 308];
const RULE_TEXT = [
  "Flick your phone up to jump.",
  "One after another, like a wave.",
  "Miss it and the thread snags the whole team.",
];
/** Sets the position and size of an absolutely positioned element, in scene units. */
function place(el: HTMLElement, x: number, y: number, w?: number, h?: number): HTMLElement {
  el.style.position = "absolute";
  el.style.left = `${String(x)}px`;
  el.style.top = `${String(y)}px`;
  if (w !== undefined) el.style.width = `${String(w)}px`;
  if (h !== undefined) el.style.height = `${String(h)}px`;
  return el;
}

/** Gives an element the pill look over the picture: a rounded panel with a thin inner line. */
function pill(el: HTMLElement): HTMLElement {
  el.style.borderRadius = "14px";
  el.style.background = PALETTE.tilePanel;
  el.style.boxShadow = `inset 0 0 0 2px ${PALETTE.tileLine}`;
  return el;
}

function svgNode(doc: Document, tag: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el as SVGElement;
}

/**
 * A seat ghost. A seat with a colour gets the solid ghost from ghostFaceSvg. An empty or Phantom
 * seat (colour null) gets a dashed linen outline.
 */
function ghostIcon(doc: Document, colour: string | null): SVGSVGElement {
  const svg = svgNode(doc, "svg", {
    viewBox: "0 0 60 72",
    width: String(GHOST_W),
    height: String(GHOST_H),
    overflow: "visible",
  }) as SVGSVGElement;
  if (colour === null) {
    // Stroke 2.4 and dash 5 4 in scene units, divided by the scale to match the viewBox units.
    svg.append(
      svgNode(doc, "path", {
        d: GHOST_BODY_PATH,
        fill: "none",
        stroke: PALETTE.linenShade,
        "stroke-opacity": "0.8",
        "stroke-width": String(2.4 / SEAT_GHOST_SCALE),
        "stroke-dasharray": `${String(5 / SEAT_GHOST_SCALE)} ${String(4 / SEAT_GHOST_SCALE)}`,
      }),
    );
    return svg;
  }
  for (const child of ghostFaceSvg(doc, colour, GHOST_OUTLINE.seat)) svg.append(child);
  return svg;
}

/**
 * The Start button (Requirement 5.9). It is a pill 52 px high, with 26 px Fredoka text in the
 * title stack and no inner element. It starts in the enabled look (pumpkin, ink text, the dark
 * pumpkin edge). The lobby changes it to the disabled look, and the end view uses the enabled look
 * as it is. The caller places it and sets its text and click handler. It has no click handler.
 */
export function makeStartButton(doc: Document): HTMLButtonElement {
  const button = doc.createElement("button");
  button.type = "button";
  button.style.height = "52px";
  button.style.minWidth = "300px";
  button.style.padding = "0 18px";
  button.style.border = "none";
  button.style.borderRadius = "999px";
  button.style.font = `700 26px ${FONTS.titleStack}`;
  button.style.whiteSpace = "nowrap";
  button.style.boxSizing = "border-box";
  button.style.background = PALETTE.pumpkin;
  button.style.color = PALETTE.ink;
  button.style.boxShadow = `0 5px 0 ${PALETTE.pumpkinDark}`;
  return button;
}

export function createLobbyView(parts: LobbyViewParts): LobbyView {
  const { doc, win, shell, host } = parts;
  const stage = createStage(doc, { art: LOBBY_ART });

  const title = pill(place(doc.createElement("div"), 42, 20));
  title.textContent = "Ghost Run";
  title.style.padding = "0 14px 6px";
  title.style.font = `700 64px ${FONTS.titleStack}`;
  title.style.lineHeight = "72px";
  title.style.color = PALETTE.linen;
  title.style.textShadow = `0 4px 0 ${PALETTE.tileFoot}`;
  title.style.whiteSpace = "nowrap";
  stage.append(title);

  const tagline = pill(place(doc.createElement("div"), 42, 104));
  tagline.textContent = "Little ghosts. One thread. Run.";
  tagline.style.padding = "2px 14px";
  tagline.style.font = `500 22px ${FONTS.textStack}`;
  tagline.style.lineHeight = "28px";
  tagline.style.color = PALETTE.linenShade;
  tagline.style.whiteSpace = "nowrap";
  stage.append(tagline);

  // QR card: 236 px square, linen, radius 16, with a 5 px dark edge under it.
  const card = place(doc.createElement("div"), 56, 164, 236, 236);
  card.style.background = PALETTE.linen;
  card.style.borderRadius = "16px";
  card.style.boxShadow = `0 5px 0 ${PALETTE.tileFoot}`;
  const canvas = doc.createElement("canvas");
  place(canvas, 20, 20, QR_PX, QR_PX);
  canvas.style.width = `${String(QR_PX)}px`;
  canvas.style.height = `${String(QR_PX)}px`;
  card.append(canvas);
  stage.append(card);

  const code = place(doc.createElement("div"), 56, 410, 236);
  code.style.borderRadius = "12px";
  code.style.background = PALETTE.tilePanel;
  code.style.font = `700 28px ${FONTS.titleStack}`;
  code.style.lineHeight = "40px";
  code.style.letterSpacing = "0.06em";
  code.style.color = PALETTE.moon;
  code.style.textAlign = "center";
  code.style.whiteSpace = "nowrap";
  stage.append(code);

  // The rule panel sits behind the three rule lines and their number bubbles.
  const rulePanel = place(doc.createElement("div"), 326, 158, 578, 184);
  rulePanel.style.borderRadius = "20px";
  rulePanel.style.background = PALETTE.tilePanel;
  rulePanel.style.boxShadow = `0 10px 30px ${PALETTE.shadow}, inset 0 0 0 2px ${PALETTE.tileLine}`;
  stage.append(rulePanel);

  // Rule lines: a 38 px moon circle with the number, and the text 14 px to its right.
  RULE_Y.forEach((y, i) => {
    const bubble = place(doc.createElement("div"), 346, y - 19, 38, 38);
    bubble.style.borderRadius = "50%";
    bubble.style.background = PALETTE.moon;
    bubble.style.color = PALETTE.ink;
    bubble.style.font = `700 24px ${FONTS.titleStack}`;
    bubble.style.lineHeight = "38px";
    bubble.style.textAlign = "center";
    bubble.textContent = String(i + 1);
    stage.append(bubble);

    const line = place(doc.createElement("div"), 398, y - 19, 480, 38);
    line.textContent = RULE_TEXT[i] ?? "";
    line.style.font = `500 23px ${FONTS.textStack}`;
    line.style.lineHeight = "38px";
    line.style.color = PALETTE.linen;
    line.style.whiteSpace = "nowrap";
    stage.append(line);
  });

  // Seat row: the Moon_Rope (a dark edge, then the moon stroke), then the four seats.
  const threadD = "M400,452 Q470,476 540,452 Q610,476 680,452 Q750,476 820,452";
  const threadSvg = svgNode(doc, "svg", {
    width: "960",
    height: "540",
    viewBox: "0 0 960 540",
  }) as SVGSVGElement;
  threadSvg.style.position = "absolute";
  threadSvg.style.left = "0";
  threadSvg.style.top = "0";
  threadSvg.style.pointerEvents = "none";
  threadSvg.append(
    svgNode(doc, "path", {
      d: threadD,
      fill: "none",
      stroke: PALETTE.ink,
      "stroke-width": "7.5",
      "stroke-linecap": "round",
    }),
    svgNode(doc, "path", {
      d: threadD,
      fill: "none",
      stroke: PALETTE.moon,
      "stroke-width": "4",
      "stroke-linecap": "round",
    }),
  );
  stage.append(threadSvg);

  const seats = place(doc.createElement("div"), 0, 0, 960, 540);
  seats.style.pointerEvents = "none";
  stage.append(seats);

  const notice = pill(place(doc.createElement("div"), 388, 480));
  notice.hidden = true;
  notice.style.padding = "4px 12px";
  notice.style.font = `600 18px ${FONTS.textStack}`;
  notice.style.lineHeight = "22px";
  notice.style.color = PALETTE.linen;
  notice.style.whiteSpace = "nowrap";
  stage.append(notice);

  const start = makeStartButton(doc);
  place(start, 56, 462);
  start.addEventListener("click", () => {
    // A disabled button ignores presses. This check also stops a click that reaches it anyway.
    if (start.disabled) return;
    host.start();
  });
  stage.append(start);

  const hint = pill(doc.createElement("div"));
  hint.style.position = "absolute";
  hint.style.right = "44px";
  hint.style.top = "510px";
  hint.textContent = "1-4 players. Play solo to practise.";
  hint.style.padding = "3px 12px";
  hint.style.font = `500 14px ${FONTS.textStack}`;
  hint.style.lineHeight = "18px";
  hint.style.color = PALETTE.linen;
  hint.style.whiteSpace = "nowrap";
  stage.append(hint);

  // The QR code and the room code. They are redrawn only when the room URL changes.
  let shownUrl: string | null = null;
  function refreshRoom(): void {
    const room = shell.info().room;
    code.textContent = room === null ? "" : `Room ${room.code}`;
    const url = room === null ? null : room.url;
    if (url === shownUrl) return;
    shownUrl = url;
    if (url === null) {
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    } else {
      shell.drawQr(canvas, url);
    }
  }
  refreshRoom();
  const offInfo = shell.onInfo(refreshRoom);

  function renderSeats(view: LobbyViewState): void {
    seats.replaceChildren();
    // Seats from `humans` up to `phantomEnd` (exclusive) are Phantom seats. Every seat after that is
    // empty, with no label.
    const phantomEnd = view.humans + Math.min(view.phantoms, SEAT_CENTRES.length - view.humans);
    SEAT_CENTRES.forEach((cx, k) => {
      const solid = k < view.humans;
      const phantomSeat = !solid && k < phantomEnd;
      if (solid || phantomSeat) {
        const label = solid ? (view.names[k] ?? "") : "Phantom";
        const tagWidth = nameTagWidth(label) + 8;
        const tag = place(doc.createElement("div"), cx - tagWidth / 2, TAG_TOP, tagWidth, TAG_H);
        tag.dataset.seatLabel = String(k);
        tag.style.borderRadius = "10.5px";
        tag.style.font = `600 13px ${FONTS.textStack}`;
        tag.style.lineHeight = `${String(TAG_H)}px`;
        tag.style.textAlign = "center";
        tag.style.whiteSpace = "nowrap";
        tag.style.boxSizing = "border-box";
        if (solid) {
          tag.style.background = SEAT_COLOURS[k] ?? PALETTE.linen;
          tag.style.color = PALETTE.ink;
          tag.style.boxShadow = `0 0 0 2px ${PALETTE.ink}`;
        } else {
          tag.style.background = PALETTE.tilePanel;
          tag.style.color = PALETTE.linen;
          tag.style.border = `1.5px dashed ${PALETTE.linenShade}`;
        }
        tag.textContent = label;
        seats.append(tag);
      }

      const icon = place(doc.createElement("div"), cx - GHOST_W / 2, GHOST_TOP, GHOST_W, GHOST_H);
      icon.dataset.seat = String(k);
      icon.append(ghostIcon(doc, solid ? (SEAT_COLOURS[k] ?? null) : null));
      seats.append(icon);
    });
  }

  function update(view: LobbyViewState): void {
    renderSeats(view);
    const status = lobbyStatusText(view);
    start.textContent = status.startLabel;
    start.disabled = status.startDisabled;
    if (status.startDisabled) {
      start.style.background = PALETTE.tileFoot;
      start.style.color = PALETTE.linenShade;
      start.style.boxShadow = `0 5px 0 ${PALETTE.shadow}, inset 0 0 0 2px ${PALETTE.pillLine}`;
    } else {
      start.style.background = PALETTE.pumpkin;
      start.style.color = PALETTE.ink;
      start.style.boxShadow = `0 5px 0 ${PALETTE.pumpkinDark}`;
    }
    start.style.cursor = status.startDisabled ? "default" : "pointer";
    notice.textContent = status.notice ?? "";
    notice.hidden = (status.notice ?? "") === "";
  }

  const fit = (): void => {
    applyFit(stage, fitScene(win.innerWidth, win.innerHeight));
  };
  fit();
  win.addEventListener("resize", fit);

  return {
    element: stage,
    update,
    dispose() {
      offInfo();
      win.removeEventListener("resize", fit);
      stage.remove();
    },
  };
}
