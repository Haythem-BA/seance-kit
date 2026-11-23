// Loads the Nunito font of Haunted Canvas. ensureFonts adds one stylesheet link to <head>, so the
// browser fetches the font CSS once. If the font cannot load, the system-ui fallback stays in use.

/** The Google Fonts CSS for Nunito (weights 400, 600, 700, 800). */
export const FONT_CSS_URL =
  "https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap";

/** The id of the stylesheet link. A second call finds it and adds no second link. */
export const FONT_LINK_ID = "hc-font-link";

/** Adds the font stylesheet link to `<head>`, once. It returns a promise that always resolves. */
export function ensureFonts(doc: Document): Promise<void> {
  if (doc.getElementById(FONT_LINK_ID) === null) {
    const link = doc.createElement("link");
    link.rel = "stylesheet";
    link.id = FONT_LINK_ID;
    link.href = FONT_CSS_URL;
    doc.head.append(link);
  }
  return Promise.resolve();
}
