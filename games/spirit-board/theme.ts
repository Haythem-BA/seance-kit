// The Theme of Spirit Board: every colour and every font family name the
// Game_Screen and the Game_Phone use. Colours are `#rrggbb` or `#rrggbbaa`.
// This file imports nothing, so it can move to `kit/` unchanged.

export const THEME = {
  colours: {
    room: "#1b1038", // room background, both pages
    roomLost: "#110a24", // Lost room
    phoneBg: "#1b1038", // phone page background (kit night)
    phoneGlow: "#2d1a5c", // top of the phone page gradient (kit night-high)
    phoneShadow: "#07060a", // phone only: old `room` value for `.spirit-glass`
    phonePressed: "#2a1a10", // phone only: old `wood` value for `button:active`
    tile: "#2a1d4f", // base of the panels
    tilePanel: "#2a1d4feb", // lobby panel fill (over the picture)
    tileFoot: "#221640", // option button fill, seat shelf, title shadow
    tileLine: "#ffffff14", // panel inner line
    pillLine: "#ffffff30", // option button border
    shadow: "#00000066", // panel shadow, Board drop shadow
    pumpkin: "#ff8a2a", // Start, Play again, hold mark, dish rim
    pumpkinDark: "#d9621a", // button bottom edge, candle dish
    ink: "#2a1300", // text on pumpkin/moon/wax, all cartoon outlines
    slime: "#8cf06a", // focus ring only
    ghostWhite: "#f4f0ff", // main text, QR card, Spelled_Letters, Won name
    ghostDim: "#c9bfe8", // second text, empty seats, join URL, Wait_Hint
    moon: "#f3d98a", // step bubbles, captions, pressed option, Corner_Room, lens ring, Room_Stars
    wax: "#ffe9b8", // candle wax, seat candles
    waxShade: "#f0b060", // shaded side of the wax, drip edge
    boardRim: "#e8a94a", // Board rim line, divider, moon ornament, blank lines
    ghostBlush: "#ff9ab0", // cheeks of the Ghost_Figure
    nightShade: "#0a0618", // the Night_Shade fill
    wood: "#6b3d1c", // Board panel
    woodLost: "#221640", // Lost Board
    woodGrain: "#3a2416", // grain lines
    brass: "#a8833f", // border, divider, moon, ring, dish
    gold: "#d9b86a", // titles, YES, NO, corners, Slot numbers, Option_Row
    goldBright: "#f2d58a", // focus mark, selected border
    goldCream: "#fff6d6", // Planchette glass highlight
    boardGold: "#f3d98a", // letters A–Z on the Board
    letterGlow: "#ffcf5a59", // soft glow round the Board letters
    woodLight: "#f0a94a55", // lighter wood on the Candle side of the Board
    woodEdge: "#2a130080", // darker wood at the Board edges (vignette)
    woodGrainLine: "#8a5428", // visible grain lines on the Board
    darkLetter: "#b79c88", // unlit Dark_Letter
    wonLetter: "#9a7a5e", // dimmed letters in Won
    cream: "#eadfc4", // body text, Player_Names
    creamBright: "#fff4d6", // Spelled_Letters, Won Ghost_Name
    muted: "#9a8f7c", // join URL, Phantom_Mark
    greyItalic: "#8c857a", // "Empty seat"
    danger: "#d0352b", // Cost_Text, wrong Lock flash, join errors
    dangerText: "#ff9d8f", // join error text on the phone (4.5:1 on phoneBg)
    heart: "#b01a34", // Heart
    heartDull: "#4a1a20", // Lost Heart
    heartGlow: "#ff4a6a", // Heart glow, Heart_Button glow
    ember: "#ff8a2a", // hold mark
    wickEmber: "#ff3a1a", // Wick_Ember
    flameOuter: "#ff9030", // flame layers and blue base
    flameMiddle: "#ffd25a",
    flameCore: "#fffbe8",
    flameBase: "#4a7aff",
    glow: "#ffb04a", // Glow and Board_Light
    smoke: "#b8b0a8", // Smoke_Wisps
    fog: "#8a6fd0", // Fog
    dust: "#f3d98a", // Dust_Motes
    crack: "#0c0604", // Crack lines (the dark line under the glow)
    crackGlow: "#ffa733", // Crack glow, amber (red share below Saturated_Red)
    frenzyTint: "#3a0508", // Frenzy_Tint: dark red room tint, alpha from the Drawn_Intensity
    woodFace: "#0a0503", // Wood_Face
    redEdge: "#9a0f1e", // Red_Edge_Pulse
    blackout: "#000000", // Blackout
    planchetteWoodLight: "#ffa64d", // Planchette wood, top left
    planchetteWoodDark: "#d9621a", // Planchette wood, at the point
    planchetteOutline: "#2a1300", // Planchette outline
    planchetteRing: "#f3d98a", // brass lens ring round the Glass_Window
    planchetteArrow: "#2a1300", // engraved arrow
    planchetteShadow: "#000000", // Planchette drop shadow
    ghost: "#e8ecff", // Ghost_Figure
    wonText: "#f4f0ff", // "You found the spirit: NAME"
    lostLetter: "#33265a", // Lost letters, YES, NO, moon, divider
    lostName: "#c9bfe8", // Lost Ghost_Name
    lostText: "#f4f0ff", // "The candle died"
    lostShade: "#1b103866", // cold dark shade over the Lost Board wood
    lostTextShadow: "#110a24cc", // shadow of "The candle died"
    ghostEye: "#0a0812e6", // dark eyes and mouth of the Ghost_Figure
    ghostGlow: "#a8c0ff", // cold glow of the Ghost_Figure sheet
    ghostHalo: "#8fa8ff", // cold halo behind the Ghost_Figure
    wonTextGlow: "#b8c8ff", // cold glow of the Won text
    paper: "#e9dcbc", // QR_Card and Clue_Card paper
    paperInk: "#2a1e14", // QR_Card and Clue_Card ink
    fakeTell: "#7355c2", // Fake_Tell flick card (white text passes 4.5:1)
    muteBg: "#221640ee", // phone Sound button fill (tileFoot at 93 %)
    star: "#ffffff99", // the six star dots of the phone page
    glassDark: "#2a3240", // Spirit_Glass
    glassLit: "#e4f0ff", // the Flash (`--signal-flash-bg`)
    controlFill: "#1a120d", // buttons and inputs
    controlBorder: "#a8833f",
    overlayBg: "#1b1038e6", // Away overlay
    overlayText: "#f4f0ff", // Away overlay text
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
    screen: "Fredoka", // Game_Screen text
    screenFallback: ["Trebuchet MS"],
    screenGeneric: "sans-serif",
  },
} as const;

export type Theme = typeof THEME;
