// Loads the Fredoka font of Haunted Canvas from the repo with FontFace. The face is added to
// document.fonts only after it has loaded. If it cannot load, the fallback stack stays in use.
import { FONTS } from "../theme.ts";

export const FONT_FILE = "/fonts/Fredoka-Variable.ttf";

/** Starts loading Fredoka. It returns a promise that always resolves, even when the load fails. */
export async function ensureFonts(doc: Document): Promise<void> {
  try {
    const face = new FontFace(FONTS.ui, `url(${FONT_FILE})`, { weight: "300 700" });
    await face.load();
    doc.fonts.add(face);
  } catch {
    // The fallback stack stays in use.
  }
}
