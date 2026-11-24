// The page look of the Haunted Canvas Screen: one <style> element. The page, stage, Pick view and
// Paint view rules follow the White_Theme (design.md, "Screen layout"). Colours and font families
// come from theme.ts only.
import { FONTS, LOBBY_ART_PATH, PALETTE } from "../theme.ts";

const STYLE_ID = "haunted-canvas-screen-look";

/** The CSS text. Colours and font families come from theme.ts only. */
export function screenStyleText(): string {
  const ui = `'${FONTS.ui}', system-ui, sans-serif`;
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
.hc-title {
  position: absolute;
  left: 90px;
  top: 50px;
  font-family: ${ui};
  font-weight: 800;
  font-size: 60px;
  line-height: 1;
  letter-spacing: -1px;
  white-space: nowrap;
  color: ${PALETTE.text};
}
.hc-line {
  position: absolute;
  left: 92px;
  top: 124px;
  font-family: ${ui};
  font-size: 24px;
  white-space: nowrap;
  color: ${PALETTE.muted};
}
.hc-count {
  position: absolute;
  right: 90px;
  top: 46px;
  text-align: right;
}
.hc-count-label {
  font-family: ${ui};
  font-weight: 600;
  font-size: 15px;
  color: ${PALETTE.muted};
}
.hc-count-num {
  font-family: ${ui};
  font-weight: 800;
  font-size: 64px;
  line-height: 1;
  color: ${PALETTE.accent};
}
.hc-grid {
  position: absolute;
  left: 90px;
  top: 190px;
  width: 1100px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 28px;
}
.hc-card {
  box-sizing: border-box;
  height: 250px;
  padding: 20px 16px 16px;
  border-radius: 18px;
  border: 2px solid ${PALETTE.card};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: ${PALETTE.card};
}
.hc-card.lead {
  background: ${PALETTE.tint};
  border-color: ${PALETTE.accent};
}
.hc-card svg {
  width: 130px;
  height: 130px;
  fill: none;
  stroke: ${PALETTE.text};
  stroke-linejoin: round;
  stroke-linecap: round;
}
.hc-card path {
  stroke-width: 3px;
  vector-effect: non-scaling-stroke;
}
.hc-card-name {
  font-family: ${ui};
  font-weight: 700;
  font-size: 22px;
  white-space: nowrap;
  color: ${PALETTE.text};
}
.hc-dots {
  display: flex;
  gap: 6px;
  height: 18px;
  align-items: center;
}
.hc-dot {
  box-sizing: border-box;
  width: 18px;
  height: 18px;
  border-radius: 50%;
}
.hc-join {
  box-sizing: border-box;
  height: 250px;
  padding: 20px 16px 16px;
  border-radius: 18px;
  border: 2px dashed ${PALETTE.edge};
  background: ${PALETTE.white};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.hc-join-label {
  font-family: ${ui};
  font-weight: 600;
  font-size: 15px;
  color: ${PALETTE.muted};
}
.hc-qr {
  width: 120px;
  height: 120px;
  border: 8px solid ${PALETTE.white};
  border-radius: 8px;
  background: ${PALETTE.white};
  box-shadow: 0 0 0 1px ${PALETTE.border};
}
.hc-code {
  font-family: ${ui};
  font-weight: 800;
  font-size: 30px;
  letter-spacing: 6px;
  color: ${PALETTE.text};
}
.hc-stage-paint {
  background: ${PALETTE.paintBg};
}
.hc-canvas-area {
  position: absolute;
  left: 48px;
  top: 48px;
  width: 880px;
  height: 704px;
  border-radius: 16px;
  overflow: hidden;
  background: ${PALETTE.white};
  box-shadow: 0 1px 2px ${PALETTE.shadowNear}, 0 12px 32px ${PALETTE.shadowFar};
}
.hc-paint-layer {
  position: absolute;
  left: 0;
  top: 0;
  width: 880px;
  height: 704px;
}
.hc-outline {
  position: absolute;
  left: 115px;
  top: 27px;
  width: 650px;
  height: 650px;
  fill: none;
  stroke: ${PALETTE.text};
  stroke-width: 1.6;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.hc-dots-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.hc-player-dot {
  position: absolute;
  box-sizing: border-box;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  border: 4px solid var(--c);
  background: ${PALETTE.white};
}
.hc-player-dot.down {
  border: 3px solid ${PALETTE.white};
  background: var(--c);
  box-shadow: 0 0 0 2px ${PALETTE.text};
}
.hc-player-dot.down.small {
  border-width: 2px;
}
.hc-tag {
  position: absolute;
  left: 50%;
  top: calc(100% + 9px);
  transform: translateX(-50%);
  padding: 3px 10px;
  border-radius: 999px;
  background: ${PALETTE.text};
  font-family: ${ui};
  font-weight: 700;
  font-size: 14px;
  line-height: 1.2;
  white-space: nowrap;
  color: ${PALETTE.white};
}
.hc-side {
  position: absolute;
  left: 968px;
  top: 56px;
  width: 264px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.hc-side-label {
  font-family: ${ui};
  font-weight: 600;
  font-size: 15px;
  color: ${PALETTE.muted};
}
.hc-side-pic {
  margin-top: 4px;
  font-family: ${ui};
  font-weight: 800;
  font-size: 44px;
  line-height: 1.05;
  color: ${PALETTE.text};
}
.hc-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid ${PALETTE.line};
  max-height: 448px;
  overflow: hidden;
}
.hc-row {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  border-bottom: 1px solid ${PALETTE.line};
}
.hc-swatch {
  flex: none;
  box-sizing: border-box;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.hc-swatch-dot {
  display: block;
  box-sizing: border-box;
  border-radius: 50%;
}
.hc-row-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-family: ${ui};
  font-weight: 700;
  font-size: 24px;
  color: ${PALETTE.text};
}
.hc-row-state {
  margin-left: auto;
  flex: none;
  font-family: ${ui};
  font-size: 17px;
  color: ${PALETTE.quiet};
}
.hc-row-state.down {
  font-weight: 700;
  color: ${PALETTE.accent};
}
.hc-hint {
  font-family: ${ui};
  font-size: 17px;
  line-height: 1.4;
  color: ${PALETTE.muted};
}
.hc-btn-new,
.hc-btn-clear {
  box-sizing: border-box;
  width: 264px;
  font-family: ${ui};
  cursor: pointer;
}
.hc-btn-new {
  height: 56px;
  margin-top: 6px;
  border: none;
  border-radius: 14px;
  background: ${PALETTE.accent};
  font-weight: 800;
  font-size: 22px;
  line-height: 1;
  color: ${PALETTE.white};
}
.hc-btn-clear {
  height: 48px;
  border: 2px solid ${PALETTE.border};
  border-radius: 14px;
  background: ${PALETTE.white};
  font-weight: 700;
  font-size: 18px;
  line-height: 1;
  color: ${PALETTE.text};
}
.hc-join-paint {
  position: absolute;
  left: 968px;
  top: 640px;
  width: 264px;
  display: flex;
  align-items: center;
  gap: 14px;
}
.hc-qr-paint {
  flex: none;
  box-sizing: border-box;
  width: 84px;
  height: 84px;
  border: 8px solid ${PALETTE.white};
  border-radius: 8px;
  background: ${PALETTE.white};
  box-shadow: 0 0 0 1px ${PALETTE.border};
}
.hc-join-paint-label {
  font-family: ${ui};
  font-weight: 600;
  font-size: 14px;
  color: ${PALETTE.muted};
}
.hc-code-paint {
  font-family: ${ui};
  font-weight: 800;
  font-size: 30px;
  line-height: 1.2;
  letter-spacing: 6px;
  color: ${PALETTE.text};
}
/* The Pick stage with the Lobby_Art. The glass cards keep the lead tint; the header panels are
   offset by their padding so the title, line and count text stay at the old positions. */
html:has(.hc-stage-lobby) {
  background: linear-gradient(${PALETTE.lobbyShade}, ${PALETTE.lobbyShade}), url("${LOBBY_ART_PATH}") center / cover no-repeat fixed;
}
.hc-stage.hc-stage-lobby {
  background: linear-gradient(${PALETTE.lobbyShade}, ${PALETTE.lobbyShade}), url("${LOBBY_ART_PATH}") center / cover no-repeat;
}
.hc-stage-lobby .hc-card:not(.lead),
.hc-stage-lobby .hc-join {
  background: ${PALETTE.cardGlass};
}
.hc-stage-lobby .hc-title,
.hc-stage-lobby .hc-line,
.hc-stage-lobby .hc-count {
  padding: 4px 12px;
  border-radius: 12px;
  background: ${PALETTE.headGlass};
}
.hc-stage-lobby .hc-title,
.hc-stage-lobby .hc-line {
  margin-top: -4px;
  margin-left: -12px;
}
.hc-stage-lobby .hc-count {
  margin-top: -4px;
  margin-right: -12px;
}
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
