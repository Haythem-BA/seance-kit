// The Theme of Haunted Canvas: the White_Theme (white cards, orange accent, Nunito), copied from
// the W_ mockups. Every colour is `#rrggbb` or an rgba() string. This file imports nothing,
// so tests can read it in Node.
//
// The look A keys (candle-lit parchment, gold, IM Fell English) stay here until task 11.5 removes
// them, so the style files that still use them compile.

export const PALETTE = {
  // White_Theme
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

  // Look A (removed in task 11.5)
  pageBg: "#050302",
  pageGlow: "#3f240e",
  pageDeep: "#1a0c08",
  phoneEdge: "#060403",
  gold: "#d9b86a",
  goldLight: "#f6e2b0",
  goldBright: "#f0c060",
  goldMuted: "#cdb98c",
  goldText: "#efd9a6",
  goldDim: "#a8946c",
  ink: "#2a170a",
  inkDeep: "#1a0f08",
  parchment: "#f1e3bd",
  parchmentMid: "#dcc898",
  parchmentDark: "#bfa672",
  paper: "#f4e8c8",
  paperMid: "#e3d1a4",
  paperDark: "#c8b07c",
  cream: "#eadfc4",
  woodTop: "#3a2413",
  woodBottom: "#1c1009",
  stageMid: "#20110a",
  stageLow: "#0c0705",
  goldEdge: "rgba(217, 184, 106, 0.5)",
  titleGlow: "rgba(255, 180, 90, 0.3)",
  leadGlow: "rgba(255, 170, 70, 0.45)",
  cardShade: "rgba(0, 0, 0, 0.75)",
  cardInset: "rgba(110, 70, 20, 0.3)",
  vignetteClear: "rgba(0, 0, 0, 0)",
  vignetteDark: "rgba(0, 0, 0, 0.65)",
  paperShade: "rgba(0, 0, 0, 0.8)",
  paperInset: "rgba(110, 70, 20, 0.35)",
  paintVignette: "rgba(0, 0, 0, 0.6)",
  tagBg: "rgba(20, 10, 4, 0.82)",
  rowLine: "rgba(217, 184, 106, 0.22)",
  goldSoft: "rgba(217, 184, 106, 0.45)",
  clearBg: "rgba(0, 0, 0, 0.3)",
  padEdge: "rgba(217, 184, 106, 0.55)",
  padDown: "rgba(255, 190, 110, 0.12)",
  markGlow: "rgba(255, 200, 120, 0.6)",
  sheetDim: "rgba(4, 2, 1, 0.6)",
  sheetTop: "#2a170c",
  sheetBottom: "#140b06",
} as const;

/**
 * Font family names. `ui` is the White_Theme font (Nunito).
 * `body` and `caps` are look A (IM Fell English), removed in task 11.5.
 */
export const FONTS = {
  ui: "Nunito",
  body: "IM Fell English",
  caps: "IM Fell English SC",
} as const;
