// DOM builders for the Game_Phone. They set text with `textContent` only. The styles are in PHONE_CSS.

import type { Role } from "./rules.ts";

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
