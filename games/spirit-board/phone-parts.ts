// DOM builders for the Game_Phone. They set text with `textContent` only. The styles are in PHONE_CSS.

import { FAKE_TELL_CLASS } from "./look.ts";
import type { Role } from "./rules.ts";
import { THEME } from "./theme.ts";
import type { WireClue } from "./wire.ts";

export const JOIN_TITLE_TEXT = "Spirit Board";

/**
 * The join header (17.4): a CSS candle (Glow, three Flame_Layers moved by the `--m-flame-*`
 * variables, wick, wax), then the `h1` title.
 */
export function buildJoinHeader(doc: Document): HTMLElement {
  const header = doc.createElement("div");
  header.className = "join-header";
  const candle = doc.createElement("div");
  candle.className = "join-candle";
  const parts = ["join-glow", "join-flame join-flame-outer", "join-flame join-flame-middle", "join-flame join-flame-core", "join-wick", "join-wax"];
  for (const className of parts) {
    const part = doc.createElement("div");
    part.className = className;
    candle.append(part);
  }
  const title = doc.createElement("h1");
  title.textContent = JOIN_TITLE_TEXT;
  header.append(candle, title);
  return header;
}

export const ROLE_LABEL_TEXT = "Your role";
export const ROLE_NAMES: Readonly<Record<Role, string>> = {
  guide: "Guide",
  seer: "Seer",
  medium: "Medium",
  keeper: "Keeper",
};
export const ROLE_SENTENCES: Readonly<Record<Role, string>> = {
  guide: "Tilt your phone to move the pointer.",
  seer: "Say the clues out loud.",
  medium: "Shake your phone when it flashes.",
  keeper: "Tap the heart with the heartbeat.",
};

/**
 * The Role_Header (18.1): `p.role-label`, `h2.role-name`, `div.role-divider`, `p.role-instruction`,
 * in this order. The Game_Phone puts them first in the Role's `section.role`.
 */
export function roleHeader(doc: Document, role: Role): HTMLElement[] {
  const label = doc.createElement("p");
  label.className = "role-label";
  label.textContent = ROLE_LABEL_TEXT;
  const name = doc.createElement("h2");
  name.className = "role-name";
  name.textContent = ROLE_NAMES[role];
  const divider = doc.createElement("div");
  divider.className = "role-divider";
  const instruction = doc.createElement("p");
  instruction.className = "role-instruction";
  instruction.textContent = ROLE_SENTENCES[role];
  return [label, name, divider, instruction];
}

/**
 * The Clue_Cards (18.6): one `li.clue-card` per Clue, in Clue_Set order. The cards turn by
 * `±var(--m-clue-turn)`, the first anticlockwise, then alternating. A Fake_Clue card has `data-fake`
 * and the Fake_Tell class. The text goes in with `textContent` and wraps in full (see PHONE_CSS).
 */
export function clueCards(doc: Document, clues: readonly WireClue[]): HTMLElement[] {
  return clues.map((c, i) => {
    const li = doc.createElement("li");
    li.className = c.f === 1 ? `clue-card ${FAKE_TELL_CLASS}` : "clue-card";
    if (c.f === 1) li.setAttribute("data-fake", "");
    li.style.transform = i % 2 === 0 ? "rotate(calc(-1 * var(--m-clue-turn)))" : "rotate(var(--m-clue-turn))";
    li.textContent = c.t;
    return li;
  });
}

export const HEART_BUTTON_LABEL = "Heartbeat";

/**
 * Styles the kit's Tap_Input element as the Heart_Button (18.13): class `heart-button` (PHONE_CSS)
 * and `aria-label="Heartbeat"`. The `pulse` classes are added and removed by the Game_Phone.
 */
export function styleHeartButton(el: HTMLElement): void {
  el.className = "tap-button heart-button";
  el.setAttribute("aria-label", HEART_BUTTON_LABEL);
}

export const SPIRIT_GLASS_CLASS = "spirit-glass";
export const SPIRIT_GLASS_LIT_CLASS = "lit";

/**
 * The Spirit_Glass (18.10): a round misty glass disc with a brass rim and a soft highlight (PHONE_CSS).
 * It is built unlit; the Game_Phone adds the `lit` class exactly while the Flash shows (18.11).
 */
export function spiritGlass(doc: Document): HTMLElement {
  const glass = doc.createElement("div");
  glass.className = SPIRIT_GLASS_CLASS;
  return glass;
}

// Guide_Dial geometry in canvas pixels. `inner` is the inner circle (the dead zone) and `rim` is the
// farthest distance of the small Planchette's centre from the middle.
export const DIAL_SIZE = 200;
export const DIAL_GEOMETRY = { inner: 28, rim: 80 } as const;
export const DIAL_DISC_RADIUS = 96;
export const DIAL_PLANCHETTE_RADIUS = 14;

export type GuideDial = {
  element: HTMLCanvasElement;
  /** Clears the canvas and draws the dial with the small Planchette at `place` (from the centre, y down). */
  draw(place: { x: number; y: number }): void;
};

/**
 * The Guide_Dial (18.2): a canvas with a wooden dial, a brass rim, a crosshair, the inner circle and a
 * small Planchette. It only draws; it sends nothing. The first drawing happens here, at the centre.
 */
export function guideDial(doc: Document): GuideDial {
  const element = doc.createElement("canvas");
  element.className = "guide-dial";
  element.width = DIAL_SIZE;
  element.height = DIAL_SIZE;
  const c = THEME.colours;
  const mid = DIAL_SIZE / 2;
  const draw = (place: { x: number; y: number }): void => {
    const ctx = element.getContext("2d");
    if (ctx === null || ctx === undefined) return;
    ctx.clearRect(0, 0, DIAL_SIZE, DIAL_SIZE);
    ctx.save();
    ctx.translate(mid, mid);
    ctx.fillStyle = c.wood;
    ctx.beginPath();
    ctx.arc(0, 0, DIAL_DISC_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.woodGrain;
    ctx.lineWidth = 1;
    for (const r of [DIAL_GEOMETRY.inner * 2, DIAL_GEOMETRY.rim - 8]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = c.brass;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, DIAL_DISC_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-DIAL_GEOMETRY.rim, 0);
    ctx.lineTo(DIAL_GEOMETRY.rim, 0);
    ctx.moveTo(0, -DIAL_GEOMETRY.rim);
    ctx.lineTo(0, DIAL_GEOMETRY.rim);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, DIAL_GEOMETRY.inner, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = c.gold;
    ctx.beginPath();
    ctx.arc(place.x, place.y, DIAL_PLANCHETTE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.brass;
    ctx.stroke();
    ctx.fillStyle = c.goldCream;
    ctx.beginPath();
    ctx.arc(place.x - 4, place.y - 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  draw({ x: 0, y: 0 });
  return { element, draw };
}
