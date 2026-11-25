// Loads the Ghost Run font (Fredoka, one variable face) with FontFace. The face is added to
// `document.fonts` only after it has loaded. A failed load is caught, so the fallback stacks in
// theme.ts stay in use and the round keeps running.
import { FONTS } from "../theme.ts";

export const FONT_FILES = {
  kit: "/fonts/Fredoka-Variable.ttf",
} as const;

/** Starts loading the one Fredoka face. It returns a promise that always resolves. */
export function ensureFonts(doc: Document): Promise<void> {
  return (async () => {
    try {
      const face = new FontFace(FONTS.titleFamily, `url(${FONT_FILES.kit})`, {
        weight: "300 700",
      });
      await face.load();
      doc.fonts.add(face);
    } catch {
      // The fallback stack from theme.ts stays in use.
    }
  })();
}
