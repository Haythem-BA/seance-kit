// DOM builders for the Ghost Run phone views. Each builder replaces the children of the joined
// section. Text is set with textContent only, and the ghost and arrow are inline SVG. The views
// read no message data except the numbers the caller passes in.

import type { FlickMode } from "../../../kit/inputs/flick-input.ts";
import { GHOST_BODY_PATH, PALETTE, SEAT_COLOURS } from "../theme.ts";
import { TEXT, positionText } from "./text.ts";
import type { GhostIndex, RoundEnd } from "./text.ts";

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
  svg.append(body, badgeEyes(doc));
  return svg;
}

/** Eye centres on the x axis, the same as drawEyes in screen/draw-ghosts.ts. */
const EYE_X = [21, 39];
const EYE_Y = 29;
const EYE_RADIUS = 5.6;
const PUPIL_RADIUS = 1;
/** The two linen dots sit this far to the left and right of each eye centre. */
const PUPIL_OFFSET = 1.7;

/** The two ink eyes with their two linen dots each, in the same order drawEyes uses. */
function badgeEyes(doc: Document): SVGGElement {
  const eyes = doc.createElementNS(SVG_NS, "g");
  eyes.setAttribute("class", "ghost-badge-eyes");
  for (const eyeX of EYE_X) {
    const eye = doc.createElementNS(SVG_NS, "circle");
    eye.setAttribute("cx", String(eyeX));
    eye.setAttribute("cy", String(EYE_Y));
    eye.setAttribute("r", String(EYE_RADIUS));
    eye.setAttribute("fill", PALETTE.ink);
    eyes.append(eye);
    for (const dx of [-PUPIL_OFFSET, PUPIL_OFFSET]) {
      const pupil = doc.createElementNS(SVG_NS, "circle");
      pupil.setAttribute("cx", String(eyeX + dx));
      pupil.setAttribute("cy", String(EYE_Y));
      pupil.setAttribute("r", String(PUPIL_RADIUS));
      pupil.setAttribute("fill", PALETTE.linen);
      eyes.append(pupil);
    }
  }
  return eyes;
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

/** A tangled-thread knot: a linen thread with an ink outline, drawn with inline SVG. */
function knot(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "snag-knot");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("width", "120");
  svg.setAttribute("height", "120");
  svg.setAttribute("aria-hidden", "true");
  const d = "M12,70 C30,20 62,96 50,50 S20,12 46,28 S86,40 70,62 S34,86 58,80 S92,30 84,22";
  const outline = doc.createElementNS(SVG_NS, "path");
  outline.setAttribute("d", d);
  outline.setAttribute("fill", "none");
  outline.setAttribute("stroke", PALETTE.ink);
  outline.setAttribute("stroke-width", "11");
  outline.setAttribute("stroke-linecap", "round");
  const thread = doc.createElementNS(SVG_NS, "path");
  thread.setAttribute("d", d);
  thread.setAttribute("fill", "none");
  thread.setAttribute("stroke", PALETTE.linen);
  thread.setAttribute("stroke-width", "6");
  thread.setAttribute("stroke-linecap", "round");
  svg.append(outline, thread);
  return svg;
}

/**
 * The Snagged view: "SNAGGED!", "The team is hauling you over" and the knot. It shows no name, and
 * it is the same for every Phone.
 */
export function showSnagged(view: HTMLElement): void {
  const doc = view.ownerDocument;
  const title = doc.createElement("h2");
  title.textContent = TEXT.snagged;
  const hauling = doc.createElement("p");
  hauling.textContent = TEXT.snagHauling;
  view.replaceChildren(knot(doc), title, hauling);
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

/** The Watch view for a Phone that is not in the round: "You are watching this round". */
export function showWatch(view: HTMLElement): void {
  const title = view.ownerDocument.createElement("h2");
  title.textContent = TEXT.watching;
  view.replaceChildren(title);
}

/**
 * The End view: "ESCAPED!" or "CAUGHT!", the distance with "m run" and the snag count with "snags".
 * The strings come already formatted by formatRoundEnd, so this view formats no numbers. A null
 * title (an outcome other than ESCAPED or LOST) leaves the current view as it is.
 */
export function showEnd(view: HTMLElement, text: RoundEnd): void {
  if (text.title === null) return;
  const doc = view.ownerDocument;
  const title = doc.createElement("h2");
  title.textContent = text.title;
  const distance = doc.createElement("p");
  distance.className = "end-distance";
  distance.textContent = `${text.distance} ${TEXT.metresLabel}`;
  const snags = doc.createElement("p");
  snags.className = "end-snags";
  snags.textContent = `${text.snags} ${TEXT.snagsLabel}`;
  view.replaceChildren(title, distance, snags);
}
