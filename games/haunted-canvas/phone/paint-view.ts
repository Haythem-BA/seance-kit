// The Paint view of the Haunted Canvas Game_Phone (Requirements 5.1, 5.4 to 5.7). It shows the
// colour buttons, the pad, the gear and "Center my brush". It keeps no brush state: the phone part
// owns the Brush and calls render() after each change. Pointer events on the pad report down/up
// and drag through the handlers. Labels go through textContent only.
import { COLOURS, SIZES } from "../rules/brush.ts";
import type { Brush } from "../rules/brush.ts";
import { PAD_DOT_SCALE } from "../constants.ts";

export type PaintViewHandlers = {
  onColour(c: number): void;
  /** The pad went down (true) or up (false), or was cancelled. Only the first pointer counts. */
  onDown(down: boolean): void;
  /** A finger moved on the pad. The phone part forwards it only in a fallback mode. */
  onDrag(dx: number, dy: number, width: number, height: number): void;
  onCenter(): void;
  onGear(): void;
};

export type PaintView = {
  element: HTMLElement;
  /** The Picture name after "Painting · ", or null for none. */
  setPicture(name: string | null): void;
  /** The player's name, or null for none. */
  setPlayerName(name: string | null): void;
  /** Shows the colour mark, the dot on the pad, the pad text and the down state of the Brush. */
  render(brush: Brush, fallback: boolean): void;
};

const PAD_TEXT_HOLD = "Hold to paint";
const PAD_TEXT_DRAG = "Drag to paint";
const PAD_TEXT_DOWN = "Painting…";
const PAD_LINE_SENSOR = "Point the phone like a TV remote";
const PAD_LINE_FALLBACK = "Motion is off. Drag on the pad.";
const CENTER_TEXT = "Center my brush";
const GEAR_LABEL = "Brush settings";

const SVG_NS = "http://www.w3.org/2000/svg";

/** The gear icon of the Brush settings button (design: Phone layout, Paint view). Decorative. */
function gearIcon(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "26");
  svg.setAttribute("height", "26");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("aria-hidden", "true");
  const circle = doc.createElementNS(SVG_NS, "circle");
  circle.setAttribute("cx", "12");
  circle.setAttribute("cy", "12");
  circle.setAttribute("r", "3");
  const path = doc.createElementNS(SVG_NS, "path");
  path.setAttribute(
    "d",
    "M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  );
  svg.append(circle, path);
  return svg;
}

/** The pointerId of a pointer event, or 0 for a plain event without one. */
function pointerOf(e: Event): number {
  const id = (e as Partial<PointerEvent>).pointerId;
  return typeof id === "number" ? id : 0;
}

/** A coordinate of a pointer event, or 0 for a plain event without one. */
function coord(e: Event, key: "clientX" | "clientY"): number {
  const v = (e as Partial<PointerEvent>)[key];
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export function createPaintView(doc: Document, handlers: PaintViewHandlers): PaintView {
  const element = doc.createElement("div");
  element.className = "hc-paint";

  // Header: "Painting · <Picture>", the player's name and the gear.
  const top = doc.createElement("div");
  top.className = "hc-paint-top";
  const text = doc.createElement("div");
  text.className = "hc-paint-text";
  const head = doc.createElement("p");
  head.className = "hc-paint-head";
  const nameEl = doc.createElement("h2");
  nameEl.className = "hc-paint-name";
  text.append(head, nameEl);

  const gear = doc.createElement("button");
  gear.type = "button";
  gear.className = "hc-gear";
  gear.setAttribute("aria-label", GEAR_LABEL);
  gear.append(gearIcon(doc));
  gear.addEventListener("click", () => handlers.onGear());
  top.append(text, gear);

  // Colour buttons: one per Brush colour, in COLOURS order. Bone white has its own edge class.
  const colours = doc.createElement("div");
  colours.className = "hc-colours";
  const colourButtons: HTMLButtonElement[] = COLOURS.map((colour, c) => {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = colour.id === "white" ? "hc-colour hc-colour-bone" : "hc-colour";
    button.setAttribute("aria-label", colour.name);
    button.setAttribute("aria-pressed", "false");
    button.style.setProperty("--swatch", colour.hex);
    button.addEventListener("click", () => handlers.onColour(c));
    return button;
  });
  colours.append(...colourButtons);

  // The pad: pointer down/up drive the down flag, the dot shows the Point_Value.
  const pad = doc.createElement("div");
  pad.className = "hc-pad";
  const dot = doc.createElement("div");
  dot.className = "hc-pad-dot";
  const padText = doc.createElement("p");
  padText.className = "hc-pad-text";
  const padLine = doc.createElement("p");
  padLine.className = "hc-pad-line";
  pad.append(dot, padText, padLine);

  let active: number | null = null;
  let lastX = 0;
  let lastY = 0;

  const release = (e: Event): void => {
    if (active === null || pointerOf(e) !== active) return;
    active = null;
    handlers.onDown(false);
  };

  pad.addEventListener("pointerdown", (e) => {
    if (active !== null) return; // a second finger does not count
    active = pointerOf(e);
    lastX = coord(e, "clientX");
    lastY = coord(e, "clientY");
    try {
      pad.setPointerCapture(active);
    } catch {
      // Some browsers refuse a synthetic pointer. The pad still works without capture.
    }
    handlers.onDown(true);
  });
  pad.addEventListener("pointermove", (e) => {
    if (active === null || pointerOf(e) !== active) return;
    const x = coord(e, "clientX");
    const y = coord(e, "clientY");
    const rect = pad.getBoundingClientRect();
    handlers.onDrag(x - lastX, y - lastY, rect.width, rect.height);
    lastX = x;
    lastY = y;
  });
  pad.addEventListener("pointerup", release);
  pad.addEventListener("pointercancel", release);
  pad.addEventListener("lostpointercapture", release);

  const center = doc.createElement("button");
  center.type = "button";
  center.className = "hc-center";
  center.textContent = CENTER_TEXT;
  center.addEventListener("click", () => handlers.onCenter());

  element.append(top, colours, pad, center);

  return {
    element,
    setPicture(name) {
      head.textContent = name === null ? "Painting" : `Painting · ${name}`;
    },
    setPlayerName(name) {
      nameEl.textContent = name ?? "";
    },
    render(brush, fallback) {
      colourButtons.forEach((button, c) => {
        const on = c === brush.colour;
        button.setAttribute("aria-pressed", on ? "true" : "false");
        button.classList.toggle("marked", on);
      });

      const size = SIZES[brush.size] ?? SIZES[0];
      const hex = COLOURS[brush.colour]?.hex ?? COLOURS[0].hex;
      const diameter = `${size.phonePx * PAD_DOT_SCALE}px`;
      dot.style.width = diameter;
      dot.style.height = diameter;
      dot.style.left = `${brush.x * 100}%`;
      dot.style.top = `${brush.y * 100}%`;
      dot.style.background = hex;

      pad.classList.toggle("down", brush.down);
      if (brush.down) {
        padText.textContent = PAD_TEXT_DOWN;
      } else {
        padText.textContent = fallback ? PAD_TEXT_DRAG : PAD_TEXT_HOLD;
      }
      padLine.textContent = fallback ? PAD_LINE_FALLBACK : PAD_LINE_SENSOR;
    },
  };
}
