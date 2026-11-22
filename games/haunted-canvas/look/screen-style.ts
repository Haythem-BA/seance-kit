// The page look of the Haunted Canvas Screen: one <style> element with the Theme colours and the
// two font families (look A). The classes are used by screen/pick-view.ts and screen/stage.ts.
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "haunted-canvas-screen-look";

/** The CSS text. Colours and font families come from theme.ts only. */
export function screenStyleText(): string {
  const body = `'${FONTS.body}', serif`;
  const caps = `'${FONTS.caps}', serif`;
  return `html, body {
  margin: 0;
  height: 100%;
  overflow: hidden;
  background: ${PALETTE.pageBg};
  color: ${PALETTE.cream};
  font-family: ${body};
}
[hidden] {
  display: none !important;
}
.hc-stage {
  position: fixed;
  transform-origin: 0 0;
  overflow: hidden;
  background: radial-gradient(ellipse 900px 600px at 640px 300px, ${PALETTE.pageGlow} 0%, ${PALETTE.stageMid} 40%, ${PALETTE.stageLow} 75%, ${PALETTE.pageBg} 100%);
}
.hc-stage::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 980px 660px at 50% 45%, ${PALETTE.vignetteClear} 55%, ${PALETTE.vignetteDark} 100%);
}
.hc-title {
  position: absolute;
  left: 90px;
  top: 44px;
  font-family: ${caps};
  font-weight: 400;
  font-size: 72px;
  line-height: 80px;
  letter-spacing: 5px;
  white-space: nowrap;
  color: ${PALETTE.gold};
  text-shadow: 0 0 40px ${PALETTE.titleGlow};
}
.hc-line {
  position: absolute;
  left: 94px;
  top: 128px;
  font-family: ${body};
  font-style: italic;
  font-size: 26px;
  line-height: 34px;
  white-space: nowrap;
  color: ${PALETTE.cream};
}
.hc-count {
  position: absolute;
  right: 90px;
  top: 52px;
  text-align: right;
}
.hc-count-label {
  font-family: ${caps};
  font-size: 16px;
  letter-spacing: 4px;
  color: ${PALETTE.goldMuted};
}
.hc-count-num {
  font-family: ${caps};
  font-size: 64px;
  line-height: 72px;
  color: ${PALETTE.goldLight};
}
.hc-grid {
  position: absolute;
  left: 90px;
  top: 196px;
  width: 1100px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 30px;
}
.hc-card {
  box-sizing: border-box;
  height: 250px;
  padding: 18px 16px 14px;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  background: radial-gradient(ellipse at 30% 20%, ${PALETTE.parchment} 0%, ${PALETTE.parchmentMid} 60%, ${PALETTE.parchmentDark} 100%);
  box-shadow: 0 18px 36px ${PALETTE.cardShade}, inset 0 0 30px ${PALETTE.cardInset};
}
.hc-card.lead {
  outline: 3px solid ${PALETTE.goldBright};
  outline-offset: 4px;
  box-shadow: 0 18px 36px ${PALETTE.cardShade}, inset 0 0 30px ${PALETTE.cardInset}, 0 0 40px ${PALETTE.leadGlow};
}
.hc-card svg {
  width: 150px;
  height: 150px;
  fill: none;
  stroke: ${PALETTE.ink};
}
.hc-card path {
  stroke-width: 3px;
  vector-effect: non-scaling-stroke;
}
.hc-card-name {
  font-family: ${caps};
  font-size: 22px;
  line-height: 26px;
  letter-spacing: 2px;
  white-space: nowrap;
  color: ${PALETTE.ink};
}
.hc-dots {
  display: flex;
  gap: 6px;
  height: 16px;
  align-items: center;
}
.hc-dot {
  box-sizing: border-box;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid ${PALETTE.ink};
}
.hc-join {
  box-sizing: border-box;
  height: 250px;
  padding: 18px 16px 14px;
  border-radius: 6px;
  border: 1.5px dashed ${PALETTE.goldEdge};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
}
.hc-join-label {
  font-family: ${caps};
  font-size: 16px;
  letter-spacing: 4px;
  color: ${PALETTE.goldMuted};
}
.hc-qr {
  width: 132px;
  height: 132px;
  border: 8px solid ${PALETTE.parchment};
  background: ${PALETTE.parchment};
}
.hc-code {
  font-family: ${caps};
  font-size: 34px;
  line-height: 40px;
  letter-spacing: 8px;
  color: ${PALETTE.goldLight};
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
