// The Theme of the Ghost Run Screen and Phone (kit look): palette, seat colours, Shroud colours,
// font stacks and the scene shape constants. Every colour is `#rrggbb` or `#rrggbbaa`. This file
// imports nothing, so tests can read it in Node.

export const PALETTE = {
  denim: "#2d1a5c", // sky, screen page, end stage
  hill: "#40287c", // far hill
  farHill: "#24553a", // near hill (dark green)
  plum: "#2f6b3a", // ground (grass), end mound
  groundPad: "#3a7d44", // ground pads
  linen: "#f4f0ff", // main text, Team_Marker, eye dot, QR card
  linenShade: "#c9bfe8", // second text, empty seats
  ink: "#2a1300", // outlines, text on light
  mustard: "#ffc93c", // seat 2 only
  red: "#ff6b6b", // seat 1 only
  mint: "#4fd8a8", // seat 3
  skyWhite: "#d3eaff", // seat 4 (same colour)
  snagTint: "#d63a45", // Snag_Flash tint (the old red)
  moon: "#f3d98a", // moon, rope, knots, gap bar, clock, room code, rule bubbles, last stat plate
  moonLight: "#fff6d6", // moon highlight, stars
  moonShade: "#e0b85a", // moon craters
  blush: "#ff9ab0", // cheeks of the ghosts and the moon
  pumpkin: "#ff8a2a", // Start, Another run, phone flick arrow
  pumpkinDark: "#d9621a", // bottom edge of those buttons
  slime: "#8cf06a", // focus ring only
  tile: "#2a1d4f", // stat plates
  tilePanel: "#2a1d4feb", // lobby pills and the rule panel over the picture
  tileFoot: "#221640", // title shadow, QR card edge, disabled Start
  tileLine: "#ffffff14", // panel inner line
  pillLine: "#ffffff30", // disabled Start line
  shadow: "#00000066", // panel shadow, disabled Start edge
  stone: "#8fa3b0", // tombstone, gate
  stoneShade: "#6b7f8c", // shaded side
  grassLight: "#7fce6a", // ground line, grass tufts
  fogGlow: "#8cf0a0", // glow line on the near hill
  gateLight: "#ffe9b8", // light in the gate
  white: "#ffffff", // ghost highlight arc
  star: "#ffffff99", // end stage star dots, phone page stars
  night: "#1b1038", // phone page bottom
  dangerText: "#ff9d8f", // phone join error text
  awayBg: "#1b1038e6", // phone Away overlay
  muteBg: "#221640ee", // phone Sound button
  sheetDim: "#0a0618b3", // phone kit token (not used by Ghost Run)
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

/** The body and arm fill of the ghost picture file; the loader swaps it for each seat colour. */
export const ART_GHOST_SOURCE_FILL = "#FFF8EC";

/** Colours of the Shroud, the large dark pursuer and its mini copy on the gap tape. */
export const SHROUD = {
  body: "#110a24",
  dashedOutline: "#8a6fd0", // now a solid rim
  patch: "#2E2559", // kept; no longer drawn
  linen: "#f4f0ff",
  mouth: "#8A1E3C",
} as const;

/** Font family names and the fallback stacks used when a font fails to load (Requirement 1.6). */
export const FONTS = {
  titleFamily: "Fredoka",
  textFamily: "Fredoka",
  titleStack: '"Fredoka", "Trebuchet MS", sans-serif',
  textStack: '"Fredoka", "Trebuchet MS", sans-serif',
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
