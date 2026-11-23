// The page look of the Haunted Canvas Screen: one <style> element. The page, stage and Pick view
// rules follow the White_Theme (design.md, "Screen layout"). The Paint view rules still use the
// look A keys until task 10.2 restyles them. Colours and font families come from theme.ts only.
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "haunted-canvas-screen-look";

/** The CSS text. Colours and font families come from theme.ts only. */
export function screenStyleText(): string {
  const ui = `'${FONTS.ui}', system-ui, sans-serif`;
  const body = `'${FONTS.body}', serif`;
  const caps = `'${FONTS.caps}', serif`;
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
.hc-canvas-area {
  position: absolute;
  left: 56px;
  top: 56px;
  width: 860px;
  height: 688px;
  border-radius: 6px;
  overflow: hidden;
  background: radial-gradient(ellipse at 30% 20%, ${PALETTE.paper} 0%, ${PALETTE.paperMid} 60%, ${PALETTE.paperDark} 100%);
  box-shadow: 0 28px 60px ${PALETTE.paperShade}, inset 0 0 60px ${PALETTE.paperInset};
}
.hc-paint-layer {
  position: absolute;
  left: 0;
  top: 0;
  width: 860px;
  height: 688px;
}
.hc-outline {
  position: absolute;
  left: 110px;
  top: 24px;
  width: 640px;
  height: 640px;
  fill: none;
  stroke: ${PALETTE.ink};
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
  box-shadow: 0 0 0 2px ${PALETTE.inkDeep};
}
.hc-player-dot.down {
  border: 3px solid ${PALETTE.inkDeep};
  background: var(--c);
  box-shadow: 0 0 0 3px ${PALETTE.goldLight}, 0 0 24px var(--c);
}
.hc-tag {
  position: absolute;
  left: 50%;
  top: calc(100% + 9px);
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: 4px;
  background: ${PALETTE.tagBg};
  font-family: ${caps};
  font-size: 16px;
  letter-spacing: 1.5px;
  white-space: nowrap;
  color: ${PALETTE.goldLight};
}
.hc-side {
  position: absolute;
  left: 960px;
  top: 56px;
  width: 264px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.hc-side-label {
  font-family: ${caps};
  font-size: 16px;
  letter-spacing: 4px;
  color: ${PALETTE.goldMuted};
}
.hc-side-pic {
  font-family: ${caps};
  font-size: 48px;
  line-height: 52px;
  color: ${PALETTE.gold};
}
.hc-list {
  display: flex;
  flex-direction: column;
  max-height: 400px;
  overflow: hidden;
}
.hc-row {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 58px;
  border-bottom: 1px solid ${PALETTE.rowLine};
}
.hc-swatch {
  flex: none;
  box-sizing: border-box;
  border-radius: 50%;
  border: 2px solid ${PALETTE.inkDeep};
  box-shadow: 0 0 0 2px ${PALETTE.goldEdge};
}
.hc-row-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-family: ${body};
  font-size: 28px;
  color: ${PALETTE.goldText};
}
.hc-row-state {
  font-family: ${body};
  font-style: italic;
  font-size: 18px;
  color: ${PALETTE.goldDim};
}
.hc-row-state.down {
  color: ${PALETTE.goldLight};
}
.hc-hint {
  font-family: ${body};
  font-style: italic;
  font-size: 19px;
  line-height: 24px;
  color: ${PALETTE.goldMuted};
}
.hc-btn-new,
.hc-btn-clear {
  box-sizing: border-box;
  width: 264px;
  font-family: ${caps};
  cursor: pointer;
}
.hc-btn-new {
  height: 60px;
  border: 2px solid ${PALETTE.gold};
  border-radius: 8px;
  background: linear-gradient(${PALETTE.woodTop}, ${PALETTE.woodBottom});
  font-size: 26px;
  color: ${PALETTE.goldLight};
}
.hc-btn-clear {
  height: 48px;
  border: 1.5px solid ${PALETTE.goldSoft};
  background: ${PALETTE.clearBg};
  font-size: 20px;
  color: ${PALETTE.goldMuted};
}
.hc-join-paint {
  position: absolute;
  left: 960px;
  top: 650px;
  width: 264px;
  display: flex;
  align-items: center;
  gap: 14px;
}
.hc-qr-paint {
  flex: none;
  box-sizing: border-box;
  width: 80px;
  height: 80px;
  border: 6px solid ${PALETTE.parchment};
  background: ${PALETTE.parchment};
}
.hc-join-paint-label {
  font-family: ${caps};
  font-size: 15px;
  letter-spacing: 3px;
  color: ${PALETTE.goldMuted};
}
.hc-code-paint {
  font-family: ${caps};
  font-size: 32px;
  line-height: 38px;
  letter-spacing: 7px;
  color: ${PALETTE.goldLight};
}
.hc-paint-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 1000px 700px at 45% 50%, ${PALETTE.vignetteClear} 60%, ${PALETTE.paintVignette} 100%);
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
