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
