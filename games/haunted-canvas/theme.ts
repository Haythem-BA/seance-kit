// The Theme of Haunted Canvas (look A: candle-lit parchment, gold and IM Fell English).
// Every colour is `#rrggbb` or an rgba() string from the mockups. This file imports nothing,
// so tests can read it in Node.

export const PALETTE = {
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
} as const;

/** Font family names. `body` is normal text, `caps` is small capitals (the caps style of the mockups). */
export const FONTS = {
  body: "IM Fell English",
  caps: "IM Fell English SC",
} as const;
