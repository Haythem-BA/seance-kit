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
  background: ${PALETTE.dim};
}
.hc-sheet {
  width: 100%;
  max-width: 390px;
  max-height: 100vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 22px;
  padding: 12px 24px 30px;
  border-radius: 24px 24px 0 0;
  background: ${PALETTE.white};
  box-shadow: 0 -10px 30px ${PALETTE.sheetShadow};
}
.hc-sheet-handle {
  align-self: center;
  width: 44px;
  height: 5px;
  border-radius: 3px;
  background: ${PALETTE.edge};
}
.hc-sheet-head {
  display: flex;
  align-items: center;
  gap: 16px;
}
.hc-sheet-preview {
  flex: 0 0 84px;
  width: 84px;
  height: 84px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16px;
  background: ${PALETTE.card};
}
.hc-sheet-dot {
  border-radius: 50%;
}
.hc-sheet-head-text {
  min-width: 0;
}
.hc-sheet-title {
  margin: 0;
  font-weight: 800;
  font-size: 30px;
  line-height: 1.1;
  color: ${PALETTE.text};
}
.hc-sheet-summary {
  margin: 4px 0 0;
  font-size: 16px;
  line-height: 1.4;
  color: ${PALETTE.muted};
  overflow-wrap: anywhere;
}
.hc-sheet-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.hc-sheet-label {
  margin: 0;
  font-weight: 700;
  font-size: 15px;
  line-height: 20px;
  color: ${PALETTE.muted};
}
.hc-sheet-options {
  display: flex;
  flex-direction: row;
  gap: 8px;
}
button.hc-sheet-option {
  flex: 1 1 0;
  min-width: 0;
  min-height: 60px;
  padding: 0 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 18px;
  font-weight: 700;
  line-height: 1;
  color: ${PALETTE.text};
  background: ${PALETTE.white};
  border: 2px solid ${PALETTE.border};
  border-radius: 14px;
}
button.hc-sheet-option.hc-sheet-option-size {
  min-height: 96px;
}
button.hc-sheet-option[aria-pressed="true"] {
  border-color: ${PALETTE.accent};
  background: ${PALETTE.tint};
}
.hc-sheet-option-dot {
  display: block;
  border-radius: 50%;
}
.hc-sheet-hint {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  color: ${PALETTE.muted};
}
section.start-view,
section:has(> .join-form) {
  box-sizing: border-box;
  width: 100%;
  max-width: 390px;
  min-height: calc(100svh - 64px);
  margin: 0 auto;
  padding: 72px 24px 0;
  display: flex;
  flex-direction: column;
}
.hc-join-head {
  display: contents;
}
.hc-join-brand {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 12px;
}
.hc-join-logo {
  flex: 0 0 52px;
  width: 52px;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  background: ${PALETTE.tint};
}
.hc-join-brand-text {
  min-width: 0;
}
.hc-join-brand-name {
  margin: 0;
  font-weight: 800;
  font-size: 26px;
  line-height: 1.1;
  color: ${PALETTE.text};
}
.hc-join-room {
  margin: 0;
  font-size: 15px;
  line-height: 20px;
  color: ${PALETTE.muted};
  overflow-wrap: anywhere;
}
.hc-join-title {
  margin: 56px 0 0;
  font-weight: 800;
  font-size: 36px;
  line-height: 1.1;
  letter-spacing: -0.5px;
  color: ${PALETTE.text};
}
.hc-join-line {
  margin: 10px 0 0;
  font-size: 17px;
  line-height: 1.4;
  color: ${PALETTE.muted};
}
.hc-join-note {
  order: 1;
  margin-top: auto;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
  padding: 16px;
  border-radius: 16px;
  background: ${PALETTE.card};
}
.hc-join-note svg {
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  fill: none;
  stroke: ${PALETTE.muted};
}
.hc-join-note p {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  color: ${PALETTE.muted};
}
.join-form {
  display: flex;
  flex-direction: column;
  width: 100%;
}
.join-form label {
  display: block;
  font-size: 15px;
  font-weight: 700;
  line-height: 20px;
  color: ${PALETTE.muted};
}
.join-form label:has(input[name="name"]) {
  font-size: 0;
  color: transparent;
}
.join-form input {
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 60px;
  padding: 0 18px;
  font-family: ${ui};
  font-size: 22px;
  font-weight: 700;
  color: ${PALETTE.text};
  background: ${PALETTE.white};
  border: 2px solid ${PALETTE.text};
  border-radius: 16px;
  margin-top: 28px;
}
.join-form label:has(input[name="room"]) {
  margin-top: 28px;
}
.join-form label:has(input[name="room"]) input {
  margin-top: 8px;
}
.join-form button {
  margin-top: 16px;
}
.join-message p {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  color: ${PALETTE.text};
}
.hc-join-head.has-room ~ .join-form:not(:has(.join-message p)) label:has(input[name="room"]) {
  display: none;
}
.start-view .hc-join-title,
.start-view .hc-join-line {
  display: none;
}
.start-view > button {
  margin-top: 56px;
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
