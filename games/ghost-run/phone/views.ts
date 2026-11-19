// DOM builders for the Ghost Run phone views. Each builder replaces the children of the joined
// section. Text is set with textContent only, and the ghost and arrow are inline SVG. The views
// read no message data except the numbers the caller passes in.

import type { FlickMode } from "../../../kit/inputs/flick-input.ts";
import { GHOST_BODY_PATH, PALETTE, SEAT_COLOURS } from "../theme.ts";
import { TEXT, positionText } from "./text.ts";
import type { GhostIndex } from "./text.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

/** A ghost silhouette from GHOST_BODY_PATH, filled with the given colour. */
function ghostBadge(doc: Document, fill: string): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "ghost-badge");
  svg.setAttribute("viewBox", "-1 -1 62 74");
  svg.setAttribute("width", "120");
  svg.setAttribute("height", "144");
  svg.setAttribute("aria-hidden", "true");
  const body = doc.createElementNS(SVG_NS, "path");
  body.setAttribute("d", GHOST_BODY_PATH);
  body.setAttribute("fill", fill);
  body.setAttribute("stroke", PALETTE.ink);
  body.setAttribute("stroke-width", "2");
  svg.append(body);
  return svg;
}

/** A linen up-arrow for the flick prompt. */
function upArrow(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "flick-arrow");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("width", "96");
  svg.setAttribute("height", "96");
  svg.setAttribute("aria-hidden", "true");
  const arrow = doc.createElementNS(SVG_NS, "polygon");
  arrow.setAttribute("points", "50,6 94,50 66,50 66,94 34,94 34,50 6,50");
  arrow.setAttribute("fill", PALETTE.linen);
  arrow.setAttribute("stroke", PALETTE.ink);
  arrow.setAttribute("stroke-width", "3");
  svg.append(arrow);
  return svg;
}

/** The Ready view: a linen ghost, "YOU ARE A GHOST" and a non-interactive "I'M READY" badge. */
export function showReady(view: HTMLElement): void {
  const doc = view.ownerDocument;
  const title = doc.createElement("h2");
  title.textContent = TEXT.ready;
  const badge = doc.createElement("p");
  badge.className = "ready-badge";
  badge.textContent = TEXT.readyBadge;
  view.replaceChildren(ghostBadge(doc, PALETTE.linen), title, badge);
}

/**
 * The Play view: a ghost in the Seat_Colour of `ghost`, the position text, and the jump prompt.
 * In flick mode the prompt is the up-arrow and "FLICK UP to jump". In tap mode it is "TAP TO JUMP".
 */
export function showPlay(view: HTMLElement, ghost: GhostIndex, mode: FlickMode): void {
  const doc = view.ownerDocument;
  const position = doc.createElement("h2");
  position.textContent = positionText(ghost);
  const prompt = doc.createElement("p");
  prompt.className = "jump-text";
  const children: Element[] = [ghostBadge(doc, SEAT_COLOURS[ghost] ?? PALETTE.linen), position];
  if (mode === "flick") {
    children.push(upArrow(doc));
    prompt.textContent = TEXT.flickJump;
  } else {
    prompt.textContent = TEXT.tapJump;
  }
  children.push(prompt);
  view.replaceChildren(...children);
}
