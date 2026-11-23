// The Phone_Style of the Haunted Canvas Game_Phone (look A): one <style> element with the Theme
// colours and the two font families. The Vote view and the waiting line use the classes below.
// Only the Haunted Canvas phone page calls it. The Paint view adds its classes in a later task.
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "haunted-canvas-phone-style";

/** The CSS text. Colours and font families come from theme.ts only. */
export function phoneStyleText(): string {
  const ui = `'${FONTS.ui}', system-ui, sans-serif`;
  const caps = `'${FONTS.caps}', serif`;
  return `* {
  box-sizing: border-box;
}
html, body {
  margin: 0;
  min-height: 100vh;
  background: ${PALETTE.page};
  color: ${PALETTE.text};
  font-family: ${ui};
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
.hc-phone-view:has(> .hc-vote) {
  padding: 60px 20px 28px;
}
.hc-wait {
  margin: 0;
  font-size: 17px;
  line-height: 24px;
  color: ${PALETTE.muted};
  text-align: center;
}
.hc-vote {
  display: flex;
  flex-direction: column;
  width: 100%;
  flex: 1;
}
.hc-p-name {
  font-size: 15px;
  font-weight: 700;
  line-height: 20px;
  text-align: left;
  color: ${PALETTE.muted};
  overflow-wrap: anywhere;
}
.hc-p-title {
  margin: 6px 0 0;
  font-weight: 800;
  font-size: 32px;
  line-height: 1.1;
  text-align: left;
  color: ${PALETTE.text};
}
.hc-p-line {
  margin: 6px 0 18px;
  font-size: 16px;
  line-height: 1.4;
  text-align: left;
  color: ${PALETTE.muted};
}
.hc-vote-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.hc-vote-card {
  box-sizing: border-box;
  width: 100%;
  height: 142px;
  margin: 0;
  padding: 12px 6px 10px;
  border: 2px solid ${PALETTE.card};
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  touch-action: manipulation;
  background: ${PALETTE.card};
  box-shadow: none;
  color: ${PALETTE.text};
  font: inherit;
}
.hc-vote-card.marked {
  background: ${PALETTE.tint};
  border-color: ${PALETTE.accent};
}
.hc-vote-card svg {
  width: 74px;
  height: 74px;
  fill: none;
  stroke: ${PALETTE.text};
  stroke-linejoin: round;
  stroke-linecap: round;
}
.hc-vote-card path {
  stroke-width: 4;
}
.hc-vote-card-name {
  font-weight: 700;
  font-size: 15px;
  line-height: 18px;
  text-align: center;
  color: ${PALETTE.text};
  overflow-wrap: anywhere;
}
.hc-vote-foot {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: baseline;
  margin-top: auto;
  padding-top: 18px;
  font-size: 15px;
  font-weight: 700;
  color: ${PALETTE.muted};
}
.hc-foot-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.hc-foot-value {
  color: ${PALETTE.text};
  overflow-wrap: anywhere;
}
button:not(.hc-vote-card) {
  min-height: 54px;
  width: 100%;
  font-family: ${ui};
  font-size: 19px;
  font-weight: 700;
  line-height: 1;
  color: ${PALETTE.text};
  background: ${PALETTE.white};
  border: 2px solid ${PALETTE.border};
  border-radius: 16px;
  cursor: pointer;
}
section > button:not(.hc-vote-card),
.join-form button,
button.hc-sheet-done {
  min-height: 60px;
  font-family: ${ui};
  font-size: 22px;
  font-weight: 800;
  line-height: 1;
  color: ${PALETTE.white};
  background: ${PALETTE.accent};
  border: none;
  border-radius: 16px;
}
button:not(.hc-vote-card):disabled {
  opacity: 0.5;
}
.hc-paint {
  display: flex;
  flex-direction: column;
  width: 100%;
  flex: 1;
}
.hc-paint-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.hc-paint-text {
  min-width: 0;
}
.hc-paint-head {
  margin: 0;
  font-weight: 700;
  font-size: 15px;
  line-height: 20px;
  color: ${PALETTE.muted};
  overflow-wrap: anywhere;
}
.hc-paint-name {
  margin: 2px 0 0;
  font-weight: 800;
  font-size: 32px;
  line-height: 1.1;
  color: ${PALETTE.text};
  overflow-wrap: anywhere;
}
button.hc-gear {
  width: 52px;
  height: 52px;
  min-height: 52px;
  flex: 0 0 52px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 2px solid ${PALETTE.border};
  background: ${PALETTE.white};
}
button.hc-gear svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke: ${PALETTE.text};
  stroke-linecap: round;
  stroke-linejoin: round;
}
.hc-colours {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px 0;
  justify-items: center;
  margin-top: 22px;
}
button.hc-colour {
  width: min(72px, 22vw);
  height: min(72px, 22vw);
  min-height: 0;
  padding: 0;
  border-radius: 50%;
  border: none;
  background: var(--swatch);
}
button.hc-colour.hc-colour-bone {
  border: 2px solid ${PALETTE.edge};
}
button.hc-colour[aria-pressed="true"] {
  box-shadow: 0 0 0 4px ${PALETTE.white}, 0 0 0 7px ${PALETTE.text};
}
.hc-pad {
  position: relative;
  flex: 1;
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  overflow: hidden;
  border-radius: 22px;
  background: ${PALETTE.tint};
  border: 2px dashed ${PALETTE.padDash};
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  text-align: center;
}
.hc-pad.down {
  border: 2px solid ${PALETTE.accent};
  background: ${PALETTE.tint};
}
.hc-pad-dot {
  position: absolute;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  box-sizing: border-box;
  border: 3px solid ${PALETTE.white};
  box-shadow: 0 0 0 2px ${PALETTE.text};
  pointer-events: none;
}
.hc-pad-text,
.hc-pad-line {
  position: relative;
  pointer-events: none;
  margin: 0;
}
.hc-pad-text {
  font-weight: 800;
  font-size: 28px;
  color: ${PALETTE.text};
}
.hc-pad-line {
  font-size: 16px;
  color: ${PALETTE.muted};
}
button.hc-center {
  margin-top: 14px;
}
.hc-sheet-dim {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: ${PALETTE.sheetDim};
}
.hc-sheet {
  width: 100%;
  max-width: 390px;
  max-height: 100vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px 24px 24px;
  border-radius: 22px 22px 0 0;
  border-top: 1.5px solid rgba(217, 184, 106, 0.55);
  box-shadow: 0 -20px 50px rgba(0, 0, 0, 0.7);
  background: linear-gradient(${PALETTE.sheetTop}, ${PALETTE.sheetBottom});
}
.hc-sheet-preview {
  align-self: center;
  width: 96px;
  height: 96px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: ${PALETTE.parchment};
}
.hc-sheet-dot {
  border-radius: 50%;
  border: 2px solid ${PALETTE.inkDeep};
}
.hc-sheet-title {
  margin: 0;
  text-align: center;
  font-family: ${caps};
  font-weight: 400;
  font-size: 36px;
  line-height: 40px;
  letter-spacing: 2px;
  color: ${PALETTE.gold};
}
.hc-sheet-summary {
  margin: 0;
  text-align: center;
  font-style: italic;
  font-size: 19px;
  color: ${PALETTE.goldMuted};
}
.hc-sheet-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hc-sheet-label {
  margin: 0;
  font-family: ${caps};
  font-size: 16px;
  letter-spacing: 4px;
  color: ${PALETTE.goldMuted};
}
.hc-sheet-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
button.hc-sheet-option {
  min-height: 64px;
  padding: 0 6px;
  font-family: ${caps};
  font-size: 20px;
  letter-spacing: 2px;
  border-radius: 8px;
  color: ${PALETTE.goldMuted};
  background: rgba(0, 0, 0, 0.3);
  border: 1.5px solid rgba(217, 184, 106, 0.45);
}
button.hc-sheet-option.hc-sheet-option-size {
  min-height: 96px;
}
button.hc-sheet-option[aria-pressed="true"] {
  border-color: ${PALETTE.goldBright};
  color: #fff0c4;
  background: linear-gradient(#5a3a1a, #3a2413);
  box-shadow: 0 0 18px rgba(255, 170, 70, 0.35);
}
.hc-sheet-hint {
  margin: 0;
  font-style: italic;
  font-size: 16px;
  line-height: 1.3;
  color: ${PALETTE.goldMuted};
}
button.hc-sheet-done {
  min-height: 60px;
  font-family: ${caps};
  font-size: 26px;
  letter-spacing: 6px;
  border-radius: 8px;
  color: #f6e2b0;
  background: linear-gradient(${PALETTE.woodTop}, ${PALETTE.woodBottom});
  border: 2px solid ${PALETTE.gold};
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
