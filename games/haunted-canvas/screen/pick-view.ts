// The Pick view of the Haunted Canvas Screen (Requirements 2.1 to 2.3, 8.4). It shows the title,
// the 7 Picture cards with their vote dots and lead outline, the countdown, and the join card with
// the QR code and the Room_Code. Positions and sizes are in the CSS of look/screen-style.ts.
import { COLOURS, defaultColour } from "../rules/brush.ts";
import { PICTURES } from "../rules/pictures.ts";
import { leaders } from "../rules/vote.ts";
import type { CanvasView } from "../host/canvas-host.ts";
import { PALETTE } from "../theme.ts";
import { createStageElement } from "./stage.ts";

/** The part of the Screen_Shell the Pick view uses. ScreenShell satisfies it structurally. */
export type PickShell = {
  drawQr(canvas: HTMLCanvasElement, text: string): void;
  info(): { room: { code: string; url: string } | null };
  onInfo(fn: () => void): () => void;
};

export type PickViewParts = { doc: Document; shell: PickShell };

/** The part of the Canvas_Host view that the Pick view reads. */
export type PickViewState = Pick<CanvasView, "secondsLeft" | "players">;

export type PickView = {
  /** The stage div. The screen attaches it while the phase is `vote`. */
  element: HTMLElement;
  update(view: PickViewState): void;
  dispose(): void;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const NO_VOTE_TEXT = "Waiting for a vote";
const COUNT_TEXT = "Voting ends in";
const TITLE_TEXT = "Haunted Canvas";
const LINE_TEXT = "Vote on your phone. The picture with the most votes opens.";

export function createPickView(parts: PickViewParts): PickView {
  const { doc, shell } = parts;
  const element = createStageElement(doc);
  element.classList.add("hc-stage-lobby");

  const title = doc.createElement("div");
  title.className = "hc-title";
  title.textContent = TITLE_TEXT;

  const line = doc.createElement("div");
  line.className = "hc-line";
  line.textContent = LINE_TEXT;

  const count = doc.createElement("div");
  count.className = "hc-count";
  const countLabel = doc.createElement("div");
  countLabel.className = "hc-count-label";
  const countNum = doc.createElement("div");
  countNum.className = "hc-count-num";
  count.append(countLabel, countNum);

  const grid = doc.createElement("div");
  grid.className = "hc-grid";

  // One card per Picture, in Choice order. The dots row is filled by update().
  const dotRows: HTMLElement[] = [];
  const cards: HTMLElement[] = PICTURES.map((picture) => {
    const card = doc.createElement("div");
    card.className = "hc-card";
    card.dataset.choice = String(dotRows.length);

    const svg = doc.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 120 120");
    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute("d", picture.d);
    if (picture.dashed) {
      path.setAttribute("stroke", PALETTE.faint);
      path.setAttribute("stroke-dasharray", "8 7");
    }
    svg.append(path);

    const name = doc.createElement("div");
    name.className = "hc-card-name";
    name.textContent = picture.name;

    const dots = doc.createElement("div");
    dots.className = "hc-dots";
    dotRows.push(dots);

    card.append(svg, name, dots);
    return card;
  });
  grid.append(...cards);

  // The join card: "Scan to join", the QR code and the Room_Code.
  const join = doc.createElement("div");
  join.className = "hc-join";
  const joinLabel = doc.createElement("div");
  joinLabel.className = "hc-join-label";
  joinLabel.textContent = "Scan to join";
  const qr = doc.createElement("canvas");
  qr.className = "hc-qr";
  const code = doc.createElement("div");
  code.className = "hc-code";
  join.append(joinLabel, qr, code);
  grid.append(join);

  element.append(title, line, count, grid);

  // The QR code is drawn once per URL, and the Room_Code follows the shell's info.
  let qrUrl: string | null = null;
  function refreshRoom(): void {
    const room = shell.info().room;
    code.textContent = room?.code ?? "";
    const url = room?.url ?? null;
    if (url === qrUrl) return;
    qrUrl = url;
    if (url !== null) shell.drawQr(qr, url);
  }
  refreshRoom();
  const stopInfo = shell.onInfo(refreshRoom);

  function update(view: PickViewState): void {
    // Before the first counted vote there is no number, only the waiting text (Requirement 2.3).
    const left = view.secondsLeft;
    countLabel.textContent = left === null ? NO_VOTE_TEXT : COUNT_TEXT;
    countNum.hidden = left === null;
    countNum.textContent = left === null ? "" : String(left);

    const voted = view.players.filter((p) => p.vote !== null);
    const won = new Set(leaders(voted.map((p) => p.vote ?? -1)));

    dotRows.forEach((row, choice) => {
      const dots = voted
        .filter((p) => p.vote === choice)
        .map((p) => {
          const colour = COLOURS[p.brush?.colour ?? defaultColour(p.slot)] ?? COLOURS[0];
          const dot = doc.createElement("span");
          dot.className = "hc-dot";
          dot.style.backgroundColor = colour.hex;
          return dot;
        });
      row.replaceChildren(...dots);
      cards[choice]?.classList.toggle("lead", won.has(choice));
    });
  }

  return {
    element,
    update,
    dispose() {
      stopInfo();
    },
  };
}
