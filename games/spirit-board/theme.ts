// The Theme of Spirit Board: every colour and every font family name the
// Game_Screen and the Game_Phone use. Colours are `#rrggbb` or `#rrggbbaa`.
// This file imports nothing, so it can move to `kit/` unchanged.

export const THEME = {
  colours: {
    room: "#07060a", // room background, both pages
    roomLost: "#030204", // Lost room
    phoneBg: "#0d0907", // phone page background
    phoneGlow: "#3a1e0c", // faint warm glow on the phone
    wood: "#2a1a10", // Board panel
    woodLost: "#0d0b12", // Lost Board
    woodGrain: "#3a2416", // grain lines
    brass: "#a8833f", // border, divider, moon, ring, dish
    gold: "#d9b86a", // titles, YES, NO, corners, Slot numbers, Option_Row
    goldBright: "#f2d58a", // focus mark, selected border
    goldCream: "#ead7a0", // Planchette glass highlight
    boardGold: "#e8bd4a", // letters A–Z on the Board
    letterGlow: "#ffcf5a99", // soft glow round the Board letters
    woodLight: "#a8672e66", // lighter wood on the Candle side of the Board
    woodEdge: "#0a0503b3", // darker wood at the Board edges (vignette)
    woodGrainLine: "#6a4528", // visible grain lines on the Board
    darkLetter: "#7a6f66", // unlit Dark_Letter
    wonLetter: "#8a7d62", // dimmed letters in Won
    cream: "#eadfc4", // body text, Player_Names
    creamBright: "#fff4d6", // Spelled_Letters, Won Ghost_Name
    muted: "#9a8f7c", // join URL, Phantom_Mark
    greyItalic: "#8c857a", // "Empty seat"
    danger: "#d0352b", // Cost_Text, wrong Lock flash, join errors
    dangerText: "#f06a5a", // join error text on the phone (4.5:1 on phoneBg)
    heart: "#b01a34", // Heart
    heartDull: "#4a1a20", // Lost Heart
    heartGlow: "#ff4a6a", // Heart glow, Heart_Button glow
    ember: "#e8892c", // hold mark
    wickEmber: "#ff3a1a", // Wick_Ember
    flameOuter: "#ff9030", // flame layers and blue base
    flameMiddle: "#ffd25a",
    flameCore: "#fffbe8",
    flameBase: "#4a7aff",
    glow: "#ffb04a", // Glow and Board_Light
    smoke: "#b8b0a8", // Smoke_Wisps
    fog: "#8a8ca0", // Fog
    dust: "#f0e0b0", // Dust_Motes
    crack: "#0c0604", // Crack lines (the dark line under the glow)
    crackGlow: "#ffa733", // Crack glow, amber (red share below Saturated_Red)
    frenzyTint: "#3a0508", // Frenzy_Tint: dark red room tint, alpha from the Drawn_Intensity
    woodFace: "#0a0503", // Wood_Face
    redEdge: "#9a0f1e", // Red_Edge_Pulse
    blackout: "#000000", // Blackout
    planchetteWoodLight: "#c2924f", // Planchette wood, top left
    planchetteWoodDark: "#6b4521", // Planchette wood, at the point
    planchetteOutline: "#2a1708", // Planchette outline
    planchetteRing: "#ffd98a", // brass lens ring round the Glass_Window
    planchetteArrow: "#1e1009", // engraved arrow
    planchetteShadow: "#000000", // Planchette drop shadow
    ghost: "#e8ecff", // Ghost_Figure
    wonText: "#d8d0f0", // "You found the spirit: NAME"
    lostLetter: "#201e28", // Lost letters, YES, NO, moon, divider
    lostName: "#9a948a", // Lost Ghost_Name
    lostText: "#eadfc4", // "The candle died"
    lostShade: "#04050a99", // cold dark shade over the Lost Board wood
    lostTextShadow: "#000000cc", // shadow of "The candle died"
    ghostEye: "#0a0812e6", // dark eyes and mouth of the Ghost_Figure
    ghostGlow: "#a8c0ff", // cold glow of the Ghost_Figure sheet
    ghostHalo: "#8fa8ff", // cold halo behind the Ghost_Figure
    wonTextGlow: "#b8c8ff", // cold glow of the Won text
    paper: "#e9dcbc", // QR_Card and Clue_Card paper
    paperInk: "#2a1e14", // QR_Card and Clue_Card ink
    fakeTell: "#7a5cc8", // Fake_Tell flick card
    glassDark: "#2a3240", // Spirit_Glass
    glassLit: "#e4f0ff", // the Flash (`--signal-flash-bg`)
    controlFill: "#1a120d", // buttons and inputs
    controlBorder: "#a8833f",
    overlayBg: "#07060ad9", // Away overlay
    overlayText: "#eadfc4",
    scareBg: "#000000", // jump scare
    scareFace: "#5e6458", // fallback face
    scareHighlight: "#9aa092", // fallback face: brow and nose
    scareEye: "#ffcc88", // fallback face: eye pinprick
    scareDark: "#000000",
    lobbyArtShade: "#12082659", // deep purple over the Lobby_Art, about 35 %
  },
  fonts: {
    body: "IM Fell English", // normal text
    caps: "IM Fell English SC", // small capitals
    fallback: ["Palatino", "Georgia"],
    generic: "serif",
  },
} as const;

export type Theme = typeof THEME;
