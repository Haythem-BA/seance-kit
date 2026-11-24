// The Theme of Haunted Canvas: the White_Theme (white cards, orange accent, Nunito), copied from
// the W_ mockups. Every colour is `#rrggbb` or an rgba() string. This file imports nothing,
// so tests can read it in Node.

export const PALETTE = {
  page: "#ffffff",
  white: "#ffffff",
  paintBg: "#f2f2f5",
  text: "#1d1d1f",
  muted: "#6e6e78",
  quiet: "#9a9aa3",
  faint: "#b9b9c2",
  card: "#f6f6f8",
  border: "#e3e3e8",
  line: "#ececf0",
  edge: "#d5d5dc",
  accent: "#f08a24",
  tint: "#fff4e8",
  padDash: "#f0b778",
  dim: "rgba(29, 29, 31, 0.35)",
  shadowNear: "rgba(0, 0, 0, 0.06)",
  shadowFar: "rgba(0, 0, 0, 0.08)",
  sheetShadow: "rgba(0, 0, 0, 0.12)",
  lobbyShade: "rgba(255, 255, 255, 0.2)",
  cardGlass: "rgba(255, 255, 255, 0.88)",
  headGlass: "rgba(255, 255, 255, 0.8)",
} as const;

/** The Lobby_Art picture behind the Pick stage (served from clients/public). */
export const LOBBY_ART_PATH = "/lobby/haunted-canvas.jpg";

/** Font family names. `ui` is the White_Theme font (Nunito). */
export const FONTS = {
  ui: "Nunito",
} as const;
