// The page look of the Haunted Canvas Screen: one <style> element. The page, stage, Pick view and
// Paint view rules follow the kit look (design.md, section 3). Colours and font families come
// from theme.ts only.
import { FONTS, LOBBY_ART_PATH, PALETTE } from "../theme.ts";

const STYLE_ID = "haunted-canvas-screen-look";

/** The CSS text. Colours and font families come from theme.ts only. */
export function screenStyleText(): string {
  const ui = `'${FONTS.ui}', 'Trebuchet MS', sans-serif`;
  return `html, body {
  margin: 0;
  height: 100%;
  overflow: hidden;
  color: ${PALETTE.text};
  font-family: ${ui};
}
html {
  background: ${PALETTE.page};
}
html:has(.hc-stage-paint) {
  background: ${PALETTE.paintBg};
}
body {
  background: transparent !important;
}
[hidden] {
  display: none !important;
}
.hc-stage {
  position: fixed;
  transform-origin: 0 0;
  overflow: hidden;
  background: ${PALETTE.white};
}
/* The Pick stage with the Lobby_Art: the picture sits on the page and the stage is transparent. */
html:has(.hc-stage-lobby) {
  background: linear-gradient(${PALETTE.lobbyShade}, ${PALETTE.lobbyShade}), url("${LOBBY_ART_PATH}") center / cover no-repeat fixed;
}
.hc-stage.hc-stage-lobby {
  background: transparent;
}
.hc-stage { overflow: hidden; color: ${PALETTE.text}; font-family: ${ui}; }
.hc-title {
  position: absolute; left: 90px; top: 50px;
  font-family: ${ui}; font-weight: 700; font-size: 60px; line-height: 1; letter-spacing: 0; white-space: nowrap;
  color: ${PALETTE.text};
}
.hc-line { position: absolute; left: 92px; top: 124px; font-family: ${ui}; font-weight: 500; font-size: 24px; white-space: nowrap; color: ${PALETTE.muted}; }
.hc-count { position: absolute; right: 90px; top: 46px; text-align: right; }
.hc-count-label { font-family: ${ui}; font-weight: 600; font-size: 15px; color: ${PALETTE.muted}; }
.hc-count-num { font-family: ${ui}; font-weight: 700; font-size: 64px; line-height: 1; color: ${PALETTE.moon}; }
.hc-grid { position: absolute; left: 90px; top: 190px; width: 1100px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 28px; }
.hc-card {
  box-sizing: border-box; height: 250px; padding: 20px 16px 16px;
  border-radius: 20px; border: 3px solid transparent;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  background: ${PALETTE.card};
  box-shadow: 0 10px 30px ${PALETTE.shadowFar}, inset 0 0 0 2px ${PALETTE.line};
}
.hc-card.lead { background: ${PALETTE.tint}; border-color: ${PALETTE.moon}; box-shadow: 0 10px 30px ${PALETTE.shadowFar}; }
.hc-card svg { width: 130px; height: 130px; fill: none; stroke: ${PALETTE.text}; stroke-linejoin: round; stroke-linecap: round; }
.hc-card path { stroke-width: 4px; vector-effect: non-scaling-stroke; }
.hc-card:nth-child(1) svg { stroke: ${PALETTE.picPumpkin}; }
.hc-card:nth-child(2) svg { stroke: ${PALETTE.picGhost}; }
.hc-card:nth-child(3) svg { stroke: ${PALETTE.picBat}; }
.hc-card:nth-child(4) svg { stroke: ${PALETTE.picHouse}; }
.hc-card:nth-child(5) svg { stroke: ${PALETTE.picCat}; }
.hc-card:nth-child(6) svg { stroke: ${PALETTE.picHat}; }
.hc-card-name { font-family: ${ui}; font-weight: 600; font-size: 22px; white-space: nowrap; color: ${PALETTE.text}; }
.hc-dots { display: flex; gap: 8px; height: 18px; align-items: center; }
.hc-dot { box-sizing: border-box; width: 18px; height: 18px; border-radius: 50%; box-shadow: 0 0 0 2px ${PALETTE.text}; }
.hc-join {
  box-sizing: border-box; height: 250px; padding: 20px 16px 16px;
  border-radius: 20px; border: none;
  background: ${PALETTE.paper}; color: ${PALETTE.ink};
  box-shadow: 0 6px 0 ${PALETTE.cardFoot};
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
}
.hc-join-label { font-family: ${ui}; font-weight: 600; font-size: 16px; color: ${PALETTE.ink}; }
.hc-qr { width: 120px; height: 120px; border: 0; border-radius: 0; background: ${PALETTE.paper}; box-shadow: none; }
.hc-code { font-family: ${ui}; font-weight: 700; font-size: 30px; letter-spacing: 6px; color: ${PALETTE.ink}; }
.hc-stage-paint { background: ${PALETTE.paintBg}; }
.hc-canvas-area {
  position: absolute; left: 48px; top: 48px; width: 880px; height: 704px;
  border-radius: 20px; overflow: hidden;
  background: ${PALETTE.white};
  box-shadow: 0 0 0 5px ${PALETTE.ink}, 0 14px 0 5px ${PALETTE.shadowFar};
}
.hc-paint-layer { position: absolute; left: 0; top: 0; width: 880px; height: 704px; }
.hc-outline { position: absolute; left: 115px; top: 27px; width: 650px; height: 650px; fill: none; stroke: ${PALETTE.ink}; stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; }
.hc-dots-layer { position: absolute; inset: 0; pointer-events: none; }
.hc-player-dot { position: absolute; box-sizing: border-box; border-radius: 50%; transform: translate(-50%, -50%); border: 4px solid var(--c); background: ${PALETTE.white}; box-shadow: 0 0 0 2px ${PALETTE.ink}; }
.hc-player-dot.down { border: 3px solid ${PALETTE.white}; background: var(--c); box-shadow: 0 0 0 2px ${PALETTE.ink}; }
.hc-player-dot.down.small { border-width: 2px; }
.hc-tag {
  position: absolute; left: 50%; top: calc(100% + 9px); transform: translateX(-50%);
  padding: 3px 10px; border-radius: 999px;
  background: ${PALETTE.ink};
  font-family: ${ui}; font-weight: 600; font-size: 14px; line-height: 1.2; white-space: nowrap;
  color: ${PALETTE.white};
}
.hc-side { position: absolute; left: 968px; top: 56px; width: 264px; display: flex; flex-direction: column; gap: 18px; }
.hc-side-label { font-family: ${ui}; font-weight: 600; font-size: 15px; color: ${PALETTE.muted}; }
.hc-side-pic { margin-top: 4px; font-family: ${ui}; font-weight: 700; font-size: 44px; line-height: 1.05; color: ${PALETTE.text}; }
.hc-list { display: flex; flex-direction: column; border-top: 2px solid ${PALETTE.line}; max-height: 448px; overflow: hidden; }
.hc-row { display: flex; align-items: center; gap: 12px; height: 56px; border-bottom: 2px solid ${PALETTE.line}; }
.hc-swatch { flex: none; box-sizing: border-box; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; }
.hc-swatch-dot { display: block; box-sizing: border-box; border-radius: 50%; box-shadow: 0 0 0 2px ${PALETTE.text}; }
.hc-row-name { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-family: ${ui}; font-weight: 600; font-size: 24px; color: ${PALETTE.text}; }
.hc-row-state { margin-left: auto; flex: none; font-family: ${ui}; font-size: 17px; color: ${PALETTE.quiet}; }
.hc-row-state.down { font-weight: 600; color: ${PALETTE.moon}; }
.hc-hint { font-family: ${ui}; font-size: 17px; line-height: 1.4; color: ${PALETTE.muted}; }
.hc-btn-new, .hc-btn-clear { box-sizing: border-box; width: 264px; font-family: ${ui}; cursor: pointer; border-radius: 999px; }
.hc-btn-new {
  height: 56px; margin-top: 6px; border: none;
  background: ${PALETTE.accent}; color: ${PALETTE.ink};
  font-weight: 700; font-size: 24px; line-height: 1;
  box-shadow: 0 5px 0 ${PALETTE.accentDark};
}
.hc-btn-clear {
  height: 48px; border: 2px solid ${PALETTE.border};
  background: ${PALETTE.cardFoot}; color: ${PALETTE.text};
  font-weight: 600; font-size: 18px; line-height: 1;
}
.hc-btn-new:focus-visible, .hc-btn-clear:focus-visible { outline: 3px solid ${PALETTE.slime}; outline-offset: 2px; }
.hc-join-paint { position: absolute; left: 968px; top: 640px; width: 264px; display: flex; align-items: center; gap: 14px; }
.hc-qr-paint { flex: none; box-sizing: border-box; width: 84px; height: 84px; border: 8px solid ${PALETTE.paper}; border-radius: 12px; background: ${PALETTE.paper}; box-shadow: 0 4px 0 ${PALETTE.cardFoot}; }
.hc-join-paint-label { font-family: ${ui}; font-weight: 600; font-size: 14px; color: ${PALETTE.muted}; }
.hc-code-paint { font-family: ${ui}; font-weight: 700; font-size: 30px; line-height: 1.2; letter-spacing: 6px; color: ${PALETTE.text}; }
/* The Pick stage with the Lobby_Art: the three header texts sit in kit panels (same offsets as today). */
.hc-stage-lobby .hc-card:not(.lead) { background: ${PALETTE.cardGlass}; }
.hc-stage-lobby .hc-title, .hc-stage-lobby .hc-line, .hc-stage-lobby .hc-count {
  padding: 6px 14px; border-radius: 14px; background: ${PALETTE.headGlass};
  box-shadow: inset 0 0 0 2px ${PALETTE.line};
}
.hc-stage-lobby .hc-title, .hc-stage-lobby .hc-line { margin-top: -6px; margin-left: -14px; }
.hc-stage-lobby .hc-count { margin-top: -6px; margin-right: -14px; }
`;
}

/** Puts the style in the page. A style from an earlier mount is replaced, so there is only one. */
export function injectScreenStyle(doc: Document): HTMLStyleElement {
  doc.getElementById(STYLE_ID)?.remove();
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = screenStyleText();
  doc.head.appendChild(style);
  return style;
}
