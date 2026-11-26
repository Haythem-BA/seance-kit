// The Theme of Haunted Canvas: the kit look (purple night, white canvas paper, dark kit tiles,
// pumpkin for the main action, moon for state). Every colour is `#rrggbb` or an rgba() string.
// This file imports nothing, so tests can read it in Node.

export const PALETTE = {
  page: "#1b1038",
  pageHigh: "#2d1a5c",
  white: "#ffffff",
  paintBg: "#1b1038",
  text: "#f4f0ff",
  muted: "#c9bfe8",
  quiet: "#c9bfe8",
  faint: "#c9bfe8",
  card: "#2a1d4f",
  cardFoot: "#221640",
  border: "rgba(255, 255, 255, 0.19)",
  line: "rgba(255, 255, 255, 0.08)",
  edge: "rgba(255, 255, 255, 0.19)",
  ink: "#2a1300",
  accent: "#ff8a2a",
  accentDark: "#d9621a",
  moon: "#f3d98a",
  paper: "#f4f0ff",
  slime: "#8cf06a",
  tint: "#3b2c6e",
  stepFill: "rgba(255, 255, 255, 0.1)",
  dangerText: "#ff9d8f",
  awayBg: "rgba(27, 16, 56, 0.9)",
  muteBg: "rgba(34, 22, 64, 0.93)",
  star: "rgba(255, 255, 255, 0.6)",
  padDash: "#ff8a2a",
  picPumpkin: "#ffa64d",
  picGhost: "#f4f0ff",
  picBat: "#b79cff",
  picHouse: "#f3d98a",
  picCat: "#9fd4ff",
  picHat: "#9be37a",
  dim: "rgba(10, 6, 24, 0.7)",
  shadowNear: "rgba(0, 0, 0, 0.4)",
  shadowFar: "rgba(0, 0, 0, 0.4)",
  sheetShadow: "rgba(0, 0, 0, 0.4)",
  lobbyShade: "rgba(18, 8, 38, 0.35)",
  cardGlass: "rgba(42, 29, 79, 0.92)",
  headGlass: "rgba(42, 29, 79, 0.92)",
} as const;

/** The Lobby_Art picture behind the Pick stage (served from clients/public). */
export const LOBBY_ART_PATH = "/lobby/haunted-canvas.jpg";

/** Font family names. `ui` is the kit font (Fredoka), loaded from the repo by look/fonts.ts. */
export const FONTS = {
  ui: "Fredoka",
} as const;
