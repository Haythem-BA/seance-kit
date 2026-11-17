import { THEME } from "../theme.ts";

export const FONT_FILES = {
  body: "/fonts/IMFeENrm28P.ttf",
  caps: "/fonts/IMFeENsc28P.ttf",
} as const;

async function loadOne(
  doc: Document,
  family: string,
  path: string,
  fetchBytes: (path: string) => Promise<ArrayBuffer>,
): Promise<void> {
  try {
    const bytes = await fetchBytes(path);
    const face = new FontFace(family, bytes);
    await face.load();
    doc.fonts.add(face);
  } catch {
    // The Fallback_Fonts stay.
  }
}

/** Fetches both Theme fonts and adds each only after it has loaded. Failures are ignored. */
export function loadThemeFonts(
  doc: Document,
  fetchBytes: (path: string) => Promise<ArrayBuffer>,
): void {
  void loadOne(doc, THEME.fonts.body, FONT_FILES.body, fetchBytes);
  void loadOne(doc, THEME.fonts.caps, FONT_FILES.caps, fetchBytes);
}
