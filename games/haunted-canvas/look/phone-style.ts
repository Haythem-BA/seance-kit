// The Phone_Style of the Haunted Canvas Game_Phone (look A): one <style> element with the Theme
// colours and the two font families. The Vote view and the waiting line use the classes below.
// Only the Haunted Canvas phone page calls it. The Paint view adds its classes in a later task.
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "haunted-canvas-phone-style";

/** The CSS text. Colours and font families come from theme.ts only. */
export function phoneStyleText(): string {
  const body = `'${FONTS.body}', serif`;
  const caps = `'${FONTS.caps}', serif`;
  return `* {
  box-sizing: border-box;
}
html, body {
  margin: 0;
  min-height: 100vh;
  background: radial-gradient(ellipse 380px 420px at 50% 40%, ${PALETTE.pageGlow} 0%, ${PALETTE.pageDeep} 60%, ${PALETTE.phoneEdge} 100%);
  color: ${PALETTE.cream};
  font-family: ${body};
  font-size: 18px;
}
body {
  background: transparent !important;
}
[hidden] {
  display: none !important;
}
.hc-phone-view {
  width: 100%;
  max-width: 390px;
  min-height: 100vh;
  margin: 0 auto;
  padding: 56px 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  text-align: left;
}
.hc-wait {
  margin: 0;
  font-style: italic;
  font-size: 22px;
  line-height: 28px;
  color: ${PALETTE.goldMuted};
  text-align: center;
}
.hc-vote {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  flex: 1;
}
.hc-p-name {
  font-family: ${caps};
  font-size: 15px;
  letter-spacing: 4px;
  text-align: center;
  color: ${PALETTE.goldMuted};
  overflow-wrap: anywhere;
}
.hc-p-title {
  margin: 0;
  font-family: ${caps};
  font-weight: 400;
  font-size: 42px;
  line-height: 46px;
  letter-spacing: 2px;
  text-align: center;
  text-shadow: 0 0 26px rgba(255, 180, 90, 0.35);
  color: ${PALETTE.gold};
}
.hc-p-line {
  margin: 0;
  font-style: italic;
  font-size: 19px;
  line-height: 24px;
  text-align: center;
  color: ${PALETTE.cream};
}
.hc-vote-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.hc-vote-card {
  box-sizing: border-box;
  width: 100%;
  min-height: 138px;
  margin: 0;
  padding: 10px 8px;
  border: none;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  touch-action: manipulation;
  background: radial-gradient(ellipse at 30% 20%, ${PALETTE.parchment} 0%, ${PALETTE.parchmentMid} 60%, ${PALETTE.parchmentDark} 100%);
  box-shadow: 0 18px 36px ${PALETTE.cardShade}, inset 0 0 30px ${PALETTE.cardInset};
  color: ${PALETTE.ink};
  font: inherit;
}
.hc-vote-card.marked {
  outline: 3px solid ${PALETTE.goldBright};
  outline-offset: 3px;
  box-shadow: 0 18px 36px ${PALETTE.cardShade}, inset 0 0 30px ${PALETTE.cardInset}, 0 0 40px ${PALETTE.leadGlow};
}
.hc-vote-card svg {
  width: 78px;
  height: 78px;
  fill: none;
  stroke: ${PALETTE.ink};
  stroke-linejoin: round;
  stroke-linecap: round;
}
.hc-vote-card path {
  stroke-width: 4;
}
.hc-vote-card-name {
  font-family: ${caps};
  font-size: 18px;
  line-height: 22px;
  letter-spacing: 1.5px;
  text-align: center;
  color: ${PALETTE.ink};
  overflow-wrap: anywhere;
}
.hc-vote-foot {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: baseline;
  margin-top: auto;
  padding-top: 18px;
  font-family: ${caps};
  font-size: 17px;
  letter-spacing: 2px;
  color: ${PALETTE.goldMuted};
}
.hc-foot-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.hc-foot-value {
  color: ${PALETTE.goldLight};
  overflow-wrap: anywhere;
}
button:not(.hc-vote-card) {
  min-height: 56px;
  width: 100%;
  font-family: ${caps};
  font-size: 26px;
  letter-spacing: 2px;
  color: ${PALETTE.goldLight};
  background: linear-gradient(${PALETTE.woodTop}, ${PALETTE.woodBottom});
  border: 2px solid ${PALETTE.gold};
  border-radius: 8px;
  cursor: pointer;
}
button:not(.hc-vote-card):disabled {
  opacity: 0.5;
}
`;
}

/** Adds the Phone_Style <style> element to the page once. A second call replaces the first element. */
export function injectPhoneStyle(doc: Document): void {
  doc.getElementById(STYLE_ID)?.remove();
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = phoneStyleText();
  doc.head.appendChild(style);
}
