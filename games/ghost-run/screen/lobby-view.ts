// The DOM lobby of the Ghost Run Screen (Requirement 6). It is built in the 960 x 540 stage: the
// title, tagline, QR card, room code, three rule lines, the seat row with the wavy thread, the hint,
// the notice and the Start button. The text and the disabled state come from lobbyStatusText.
// Positions are scene units from the design (see the constants in this file).
import type { HostView, RoundHost } from "../host/round-host.ts";
import { FONTS, GHOST_BODY_PATH, PALETTE, SEAT_COLOURS, SHROUD } from "../theme.ts";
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

/** The Host_View fields the lobby reads. */
export type LobbyViewState = Pick<HostView, "humans" | "waiting" | "joinFailed">;

export type LobbyView = {
  /** The stage div. The screen attaches it while the phase is `lobby`. */
  element: HTMLElement;
  /** Shows the view. `names` is the ghost name list from ghostNames, one entry per seat. */
  update(view: LobbyViewState, names: readonly string[]): void;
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
/** Three small x-stitch stars: centre x and y in scene units. */
const STARS: readonly { x: number; y: number }[] = [
  { x: 470, y: 50 },
  { x: 905, y: 118 },
  { x: 630, y: 470 },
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

function svgNode(doc: Document, tag: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el as SVGElement;
}

/** A seat ghost: a solid body in its Seat_Colour with eyes, or a dashed linen outline. */
function ghostIcon(doc: Document, colour: string | null): SVGSVGElement {
  const svg = svgNode(doc, "svg", {
    viewBox: "0 0 60 72",
    width: String(GHOST_W),
    height: String(GHOST_H),
  }) as SVGSVGElement;
  if (colour === null) {
    // Stroke 2.4 and dash 5 4 in scene units, divided by the scale to match the viewBox units.
    svg.append(
      svgNode(doc, "path", {
        d: GHOST_BODY_PATH,
        fill: "none",
        stroke: PALETTE.linen,
        "stroke-opacity": "0.6",
        "stroke-width": String(2.4 / SEAT_GHOST_SCALE),
        "stroke-dasharray": `${String(5 / SEAT_GHOST_SCALE)} ${String(4 / SEAT_GHOST_SCALE)}`,
      }),
    );
    return svg;
  }
  svg.append(svgNode(doc, "path", { d: GHOST_BODY_PATH, fill: colour }));
  for (const cx of [21, 39]) {
    svg.append(svgNode(doc, "circle", { cx: String(cx), cy: "29", r: "5.6", fill: PALETTE.ink }));
    for (const dx of [-1.7, 1.7]) {
      svg.append(
        svgNode(doc, "circle", { cx: String(cx + dx), cy: "29", r: "1", fill: PALETTE.linen }),
      );
    }
  }
  return svg;
}

/**
 * A Start-style button (Requirement 6.9): mustard, ink text in Londrina Solid at 32 px, radius 6,
 * and a dashed ink inner outline. The caller places it and sets its colours. The lobby and the end
 * view both use it, so their buttons match (Requirement 7.7). It has no click handler.
 */
export function makeStartButton(doc: Document): HTMLButtonElement {
  const button = doc.createElement("button");
  button.type = "button";
  button.style.height = "52px";
  button.style.minWidth = "300px";
  button.style.padding = "0 18px";
  button.style.border = "none";
  button.style.borderRadius = "6px";
  button.style.font = `32px ${FONTS.titleStack}`;
  button.style.whiteSpace = "nowrap";
  const inner = doc.createElement("span");
  inner.style.position = "absolute";
  inner.style.left = "5px";
  inner.style.top = "5px";
  inner.style.right = "5px";
  inner.style.bottom = "5px";
  inner.style.border = `1.5px dashed ${PALETTE.ink}`;
  inner.style.borderRadius = "3px";
  inner.style.pointerEvents = "none";
  button.append(inner);
  return button;
}

export function createLobbyView(parts: LobbyViewParts): LobbyView {
  const { doc, win, shell, host } = parts;
  const stage = createStage(doc);

  // Decorative layer: three linen x-stitch stars, under everything else.
  for (const star of STARS) {
    const s = place(doc.createElement("div"), star.x - 7, star.y - 7, 14, 14);
    s.style.opacity = "0.45";
    const svg = svgNode(doc, "svg", { width: "14", height: "14", viewBox: "0 0 14 14" });
    svg.append(
      svgNode(doc, "path", {
        d: "M1,1 L13,13 M13,1 L1,13",
        stroke: PALETTE.linen,
        "stroke-width": "2",
        "stroke-linecap": "round",
      }),
    );
    s.append(svg);
    stage.append(s);
  }

  const title = place(doc.createElement("div"), 56, 24);
  title.textContent = "GHOST RUN";
  title.style.font = `72px ${FONTS.titleStack}`;
  title.style.lineHeight = "72px";
  title.style.color = PALETTE.linen;
  title.style.whiteSpace = "nowrap";
  stage.append(title);

  const tagline = place(doc.createElement("div"), 56, 104);
  tagline.textContent = "Four little ghosts. One thread. Run.";
  tagline.style.font = `600 22px ${FONTS.textStack}`;
  tagline.style.lineHeight = "28px";
  tagline.style.color = PALETTE.linen;
  tagline.style.opacity = "0.8";
  tagline.style.whiteSpace = "nowrap";
  stage.append(tagline);

  // QR card: 236 px square, linen, radius 8. The dashed red inner border is inset 8 px.
  const card = place(doc.createElement("div"), 56, 164, 236, 236);
  card.style.background = PALETTE.linen;
  card.style.borderRadius = "8px";
  const cardBorder = place(doc.createElement("div"), 8, 8, 220, 220);
  cardBorder.style.border = `2px dashed ${PALETTE.red}`;
  cardBorder.style.borderRadius = "4px";
  card.append(cardBorder);
  const canvas = doc.createElement("canvas");
  place(canvas, 20, 20, QR_PX, QR_PX);
  canvas.style.width = `${String(QR_PX)}px`;
  canvas.style.height = `${String(QR_PX)}px`;
  card.append(canvas);
  stage.append(card);

  const code = place(doc.createElement("div"), 56, 412, 236, 36);
  code.style.font = `30px ${FONTS.titleStack}`;
  code.style.lineHeight = "36px";
  code.style.letterSpacing = "2px";
  code.style.color = PALETTE.mustard;
  code.style.textAlign = "center";
  code.style.whiteSpace = "nowrap";
  stage.append(code);

  // Rule lines: a 38 px linen circle with the number, and the text 14 px to its right.
  RULE_Y.forEach((y, i) => {
    const bubble = place(doc.createElement("div"), 346, y - 19, 38, 38);
    bubble.style.borderRadius = "50%";
    bubble.style.background = PALETTE.linen;
    bubble.style.color = PALETTE.ink;
    bubble.style.font = `26px ${FONTS.titleStack}`;
    bubble.style.lineHeight = "38px";
    bubble.style.textAlign = "center";
    bubble.textContent = String(i + 1);
    stage.append(bubble);

    const line = place(doc.createElement("div"), 398, y - 19, 480, 38);
    line.textContent = RULE_TEXT[i] ?? "";
    line.style.font = `600 23px ${FONTS.textStack}`;
    line.style.lineHeight = "38px";
    line.style.color = PALETTE.linen;
    line.style.whiteSpace = "nowrap";
    stage.append(line);
  });

  // Seat row: the wavy thread, then the four seats (ghost icons and name tags).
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
      d: "M400,452 Q470,476 540,452 Q610,476 680,452 Q750,476 820,452",
      fill: "none",
      stroke: PALETTE.linen,
      "stroke-width": "4",
    }),
  );
  stage.append(threadSvg);

  const seats = place(doc.createElement("div"), 0, 0, 960, 540);
  seats.style.pointerEvents = "none";
  stage.append(seats);

  const notice = place(doc.createElement("div"), 400, 484, 480, 22);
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

  const hint = place(doc.createElement("div"), 424, 512, 480, 18);
  hint.textContent = "Empty seats run as Phantoms \u00B7 Press Start";
  hint.style.font = `600 14px ${FONTS.textStack}`;
  hint.style.lineHeight = "18px";
  hint.style.color = PALETTE.linen;
  hint.style.opacity = "0.7";
  hint.style.textAlign = "right";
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

  function renderSeats(view: LobbyViewState, names: readonly string[]): void {
    seats.replaceChildren();
    SEAT_CENTRES.forEach((cx, k) => {
      const isHuman = k < view.humans;
      const name = isHuman ? (names[k] ?? "") : "Phantom";
      const tag = place(
        doc.createElement("div"),
        cx - nameTagWidth(name) / 2,
        TAG_TOP,
        nameTagWidth(name),
        TAG_H,
      );
      tag.style.borderRadius = "3px";
      tag.style.font = `800 13px ${FONTS.textStack}`;
      tag.style.lineHeight = `${String(TAG_H)}px`;
      tag.style.textAlign = "center";
      tag.style.whiteSpace = "nowrap";
      if (isHuman) {
        tag.style.background = SEAT_COLOURS[k] ?? PALETTE.linen;
        tag.style.color = PALETTE.ink;
        tag.textContent = name;
      } else {
        tag.style.border = `1.5px dashed ${PALETTE.linen}`;
        tag.style.color = PALETTE.linen;
        tag.textContent = "Phantom";
      }
      seats.append(tag);

      const icon = place(doc.createElement("div"), cx - GHOST_W / 2, GHOST_TOP, GHOST_W, GHOST_H);
      icon.append(ghostIcon(doc, isHuman ? (SEAT_COLOURS[k] ?? null) : null));
      seats.append(icon);
    });
  }

  function update(view: LobbyViewState, names: readonly string[]): void {
    renderSeats(view, names);
    const status = lobbyStatusText(view);
    start.textContent = status.startLabel;
    start.disabled = status.startDisabled;
    start.style.background = status.startDisabled ? PALETTE.linenShade : PALETTE.mustard;
    start.style.color = status.startDisabled ? SHROUD.body : PALETTE.ink;
    start.style.cursor = status.startDisabled ? "default" : "pointer";
    notice.textContent = status.notice ?? "";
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
