// DOM builders for the Game_Phone. They set text with `textContent` only. The styles are in PHONE_CSS.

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
