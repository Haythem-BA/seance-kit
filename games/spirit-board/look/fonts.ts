import { THEME } from "../theme.ts";

export const FONT_FILES = {
  body: "/fonts/IMFeENrm28P.ttf",
  caps: "/fonts/IMFeENsc28P.ttf",
  screen: "/fonts/Fredoka-Variable.ttf",
} as const;

/** Weight range of the variable Screen_Font (Fredoka: 300 to 700). */
const SCREEN_WEIGHT = "300 700";

async function loadOne(
  doc: Document,
  family: string,
  path: string,
  fetchBytes: (path: string) => Promise<ArrayBuffer>,
  descriptors?: FontFaceDescriptors,
): Promise<void> {
  try {
    const bytes = await fetchBytes(path);
    const face = new FontFace(family, bytes, descriptors);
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

/**
 * Fetches the Game_Screen font (variable Fredoka, all weights in SCREEN_WEIGHT) and adds it only
 * after it has loaded. A failure is ignored and the Screen_Font_Stack fallbacks stay.
 */
export function loadScreenFont(
  doc: Document,
  fetchBytes: (path: string) => Promise<ArrayBuffer>,
): void {
  void loadOne(doc, THEME.fonts.screen, FONT_FILES.screen, fetchBytes, { weight: SCREEN_WEIGHT });
}
