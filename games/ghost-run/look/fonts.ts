// Loads the two Ghost Run fonts with FontFace. Each font is added to `document.fonts` only after it
// has loaded. A failed load is caught, so the fallback stacks in theme.ts stay in use and the round
// keeps running.
import { FONTS } from "../theme.ts";

export const FONT_FILES = {
  title: "/fonts/LondrinaSolid-Black.ttf",
  text: "/fonts/Figtree-Variable.ttf",
} as const;

async function loadOne(doc: Document, family: string, path: string): Promise<void> {
  try {
    const face = new FontFace(family, `url(${path})`);
    await face.load();
    doc.fonts.add(face);
  } catch {
    // The fallback stack from theme.ts stays in use.
  }
}

/** Starts loading both fonts. It returns a promise that always resolves, even when a load fails. */
export function ensureFonts(doc: Document): Promise<void> {
  return Promise.all([
    loadOne(doc, FONTS.titleFamily, FONT_FILES.title),
    loadOne(doc, FONTS.textFamily, FONT_FILES.text),
  ]).then(() => undefined);
}
