// Loads the two Haunted Canvas fonts with FontFace. Each font is added to `document.fonts` only
// after it has loaded. A failed load is caught, so the fallback in use stays.
import { FONTS } from "../theme.ts";

export const FONT_FILES = {
  body: "/fonts/IMFeENrm28P.ttf",
  caps: "/fonts/IMFeENsc28P.ttf",
} as const;

async function loadOne(doc: Document, family: string, path: string): Promise<void> {
  try {
    const face = new FontFace(family, `url(${path})`);
    await face.load();
    doc.fonts.add(face);
  } catch {
    // The fallback font stays in use.
  }
}

/** Starts loading both fonts. It returns a promise that always resolves, even when a load fails. */
export function ensureFonts(doc: Document): Promise<void> {
  return Promise.all([
    loadOne(doc, FONTS.body, FONT_FILES.body),
    loadOne(doc, FONTS.caps, FONT_FILES.caps),
  ]).then(() => undefined);
}
