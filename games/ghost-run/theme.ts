// The Theme of the Ghost Run Screen (Stitchwork look): palette, seat colours, Shroud colours,
// font stacks and the scene shape constants. Every colour is `#rrggbb`. This file imports nothing,
// so tests can read it in Node.

export const PALETTE = {
  denim: "#2B3F73", // sky
  hill: "#3A5391", // far felt and pocket
  farHill: "#1E2B55", // near hill and top band
  plum: "#2A2350", // ground
  groundPad: "#352C63", // ground pads
  linen: "#F3E7CF", // thread, text on dark, Stat_Plate
  linenShade: "#D9C9A8", // moon ring, linen shade
  ink: "#1B1B33", // outlines and text on light
  mustard: "#F6BC3A", // gap tape, Start button, title accents
  red: "#D63A45", // Snag_Flash tint, first seat
  mint: "#35B39A", // third seat
  skyWhite: "#D3EAFF", // fourth seat
} as const;

/**
 * The Lobby_Art picture behind the Screen lobby: its path under the public folder and the shade
 * laid over it (about 45 %). The lobby stage and the page use it; the other views do not.
 */
export const LOBBY_ART = { path: "/lobby/ghost-run.jpg", shade: "#12082673" } as const;

/** Seat colours in ghost index order 0 to 3: red, mustard, mint, sky-white. */
export const SEAT_COLOURS: readonly string[] = [
  PALETTE.red,
  PALETTE.mustard,
  PALETTE.mint,
  PALETTE.skyWhite,
];

/** Seat names in ghost index order 0 to 3, matching SEAT_COLOURS. */
export const SEAT_NAMES: readonly string[] = ["RED", "MUSTARD", "MINT", "SKY-WHITE"];

/** Colours of the Shroud, the large dark pursuer and its mini copy on the gap tape. */
export const SHROUD = {
  body: "#17132E",
  dashedOutline: "#6C5FB0",
  patch: "#2E2559",
  linen: "#F3E7CF",
  mouth: "#8A1E3C",
} as const;

/** Font family names and the fallback stacks used when a font fails to load (Requirement 1.6). */
export const FONTS = {
  titleFamily: "Londrina Solid",
  textFamily: "Figtree",
  titleStack: '"Londrina Solid", "Arial Black", Impact, sans-serif',
  textStack: "Figtree, system-ui, sans-serif",
} as const;

/** Scene shape: the drawing area is 960 x 540 scene units and scales to the window. */
export const SCENE = {
  width: 960,
  height: 540,
  groundY: 440,
  feetY: 430,
  ghostScale: 1.15,
} as const;

/**
 * The ghost and Shroud body outline in a 60 x 72 path space, feet at y 72 and the top at y 0.
 * It is an SVG path string for `Path2D`.
 */
export const GHOST_BODY_PATH =
  "M0,72 L0,30 A30,30 0 0 1 60,30 L60,72 q-7.5,-10 -15,0 q-7.5,-10 -15,0 q-7.5,-10 -15,0 q-7.5,-10 -15,0 Z";
