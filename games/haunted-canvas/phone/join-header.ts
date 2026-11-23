// The Join_Header of the Haunted Canvas join and start views (Requirement 10.1, 10.6). The
// Phone_Shell puts it before the join form and before the start button. Built with textContent
// and createElementNS only. The look is in look/phone-style.ts (the `.hc-join-*` classes).
import { PICTURES } from "../rules/pictures.ts";
import { PALETTE } from "../theme.ts";

export const JOIN_BRAND_TEXT = "Haunted Canvas";
export const JOIN_HEADING_TEXT = "What is your name?";
export const JOIN_LINE_TEXT = "It shows next to your brush on the big screen.";
export const JOIN_NOTE_TEXT =
  "You point your brush by moving the phone. Allow motion when the phone asks.";

const SVG_NS = "http://www.w3.org/2000/svg";

/** The room code from a query string: trimmed and upper-cased. Empty when absent. */
function roomCode(search: string): string {
  return (new URLSearchParams(search).get("room") ?? "").trim().toUpperCase();
}

function svgElement(doc: Document, name: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

/** The Pumpkin logo: the first Picture's outline, 38 × 38. */
function pumpkinLogo(doc: Document): SVGElement {
  const svg = svgElement(doc, "svg", {
    width: "38",
    height: "38",
    viewBox: "0 0 120 120",
    fill: "none",
    stroke: PALETTE.text,
    "stroke-width": "6",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  svg.append(svgElement(doc, "path", { d: PICTURES[0]?.d ?? "" }));
  return svg;
}

/** The phone icon in the motion note: 22 × 22, hidden from screen readers. */
function phoneIcon(doc: Document): SVGElement {
  const svg = svgElement(doc, "svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: PALETTE.muted,
    "stroke-width": "2",
    "aria-hidden": "true",
  });
  svg.append(
    svgElement(doc, "rect", { x: "7", y: "2", width: "10", height: "20", rx: "2" }),
    svgElement(doc, "path", { d: "M11 18h2" }),
  );
  return svg;
}

/**
 * The Join_Header: logo row, the heading, its line and the motion note. The page address decides
 * the room line: `?room=` gives "Room <CODE>" and the class `has-room`; without a code both are
 * left out.
 */
export function buildJoinHeader(doc: Document): HTMLElement {
  const code = roomCode(doc.defaultView?.location.search ?? "");

  const head = doc.createElement("div");
  head.className = code === "" ? "hc-join-head" : "hc-join-head has-room";

  const brand = doc.createElement("div");
  brand.className = "hc-join-brand";
  const logo = doc.createElement("div");
  logo.className = "hc-join-logo";
  logo.append(pumpkinLogo(doc));
  const brandText = doc.createElement("div");
  brandText.className = "hc-join-brand-text";
  const brandName = doc.createElement("p");
  brandName.className = "hc-join-brand-name";
  brandName.textContent = JOIN_BRAND_TEXT;
  brandText.append(brandName);
  if (code !== "") {
    const room = doc.createElement("p");
    room.className = "hc-join-room";
    room.textContent = `Room ${code}`;
    brandText.append(room);
  }
  brand.append(logo, brandText);

  const heading = doc.createElement("h1");
  heading.className = "hc-join-title";
  heading.textContent = JOIN_HEADING_TEXT;

  const line = doc.createElement("p");
  line.className = "hc-join-line";
  line.textContent = JOIN_LINE_TEXT;

  const note = doc.createElement("div");
  note.className = "hc-join-note";
  const noteText = doc.createElement("p");
  noteText.textContent = JOIN_NOTE_TEXT;
  note.append(phoneIcon(doc), noteText);

  head.append(brand, heading, line, note);
  return head;
}
