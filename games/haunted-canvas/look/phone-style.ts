// The Phone_Style of the Haunted Canvas Game_Phone: one <style> element. It is the shared kit phone
// CSS (kit/look/phone-kit.ts) with this game's colours and the UI font, then the Haunted Canvas
// phone block. The Vote view, the Paint view, the Settings_Sheet and the join views use the classes
// below. Only the Haunted Canvas phone page calls it.
import { phoneKitCss, type PhoneKitColours } from "../../../kit/look/phone-kit.ts";
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "haunted-canvas-phone-style";

/** The phone kit colours from this game's PALETTE. */
export const KIT_COLOURS: PhoneKitColours = {
  night: PALETTE.page,
  nightHigh: PALETTE.pageHigh,
  tile: PALETTE.card,
  tileFoot: PALETTE.cardFoot,
  tileLine: PALETTE.line,
  pillLine: PALETTE.border,
  shadow: PALETTE.sheetShadow,
  pumpkin: PALETTE.accent,
  pumpkinDark: PALETTE.accentDark,
  ink: PALETTE.ink,
  slime: PALETTE.slime,
  ghostWhite: PALETTE.text,
  ghostDim: PALETTE.muted,
  moon: PALETTE.moon,
  dangerText: PALETTE.dangerText,
  awayBg: PALETTE.awayBg,
  muteBg: PALETTE.muteBg,
  sheetDim: PALETTE.dim,
  star: PALETTE.star,
};

/** The CSS text: the kit phone CSS for this game, then the Haunted Canvas phone block. */
export function phoneStyleText(): string {
  const ui = `'${FONTS.ui}', 'Trebuchet MS', sans-serif`;
  return `${phoneKitCss(KIT_COLOURS, ui)}
#app > section.hc-phone-view {
  min-height: calc(100svh - 64px);
  padding: 28px 20px 16px;
  display: flex; flex-direction: column; gap: 14px;
  text-align: left;
}
.hc-wait { margin: auto 0; font-size: 22px; font-weight: 600; line-height: 1.3; color: ${PALETTE.text}; text-align: center; }
.hc-vote, .hc-paint { display: flex; flex-direction: column; width: 100%; flex: 1; }
.hc-p-name, .hc-paint-head { margin: 0; font-size: 15px; font-weight: 600; line-height: 20px; color: ${PALETTE.muted}; overflow-wrap: anywhere; }
.hc-p-title, .hc-paint-name { margin: 2px 0 0; font-size: 32px; overflow-wrap: anywhere; }
.hc-p-line { margin: 6px 0 16px; font-size: 16px; line-height: 1.4; color: ${PALETTE.muted}; }
.hc-vote-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
button.hc-vote-card {
  box-sizing: border-box; width: 100%; height: 132px; min-height: 0; margin: 0; padding: 10px 6px 8px;
  border: 3px solid transparent; border-radius: 18px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
  cursor: pointer; touch-action: manipulation;
  background: ${PALETTE.card}; color: ${PALETTE.text};
  box-shadow: inset 0 0 0 2px ${PALETTE.line};
  font: inherit;
}
button.hc-vote-card.marked { background: ${PALETTE.tint}; border-color: ${PALETTE.moon}; box-shadow: none; }
.hc-vote-card svg { width: 70px; height: 70px; fill: none; stroke: ${PALETTE.text}; stroke-linejoin: round; stroke-linecap: round; }
.hc-vote-card path { stroke-width: 5; }
.hc-vote-card:nth-child(1) svg { stroke: ${PALETTE.picPumpkin}; }
.hc-vote-card:nth-child(2) svg { stroke: ${PALETTE.picGhost}; }
.hc-vote-card:nth-child(3) svg { stroke: ${PALETTE.picBat}; }
.hc-vote-card:nth-child(4) svg { stroke: ${PALETTE.picHouse}; }
.hc-vote-card:nth-child(5) svg { stroke: ${PALETTE.picCat}; }
.hc-vote-card:nth-child(6) svg { stroke: ${PALETTE.picHat}; }
.hc-vote-card-name { font-weight: 600; font-size: 15px; line-height: 18px; text-align: center; overflow-wrap: anywhere; }
.hc-vote-foot { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; margin-top: auto; padding-top: 14px; font-size: 15px; font-weight: 600; color: ${PALETTE.muted}; }
.hc-foot-row { display: flex; flex-wrap: wrap; gap: 4px; }
.hc-foot-value { color: ${PALETTE.moon}; overflow-wrap: anywhere; }
/* Paint view */
.hc-paint-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.hc-paint-text { min-width: 0; }
button.hc-gear { width: 52px; height: 52px; min-height: 52px; flex: 0 0 52px; padding: 0; display: flex; align-items: center; justify-content: center; border-radius: 50%; }
button.hc-gear svg { width: 26px; height: 26px; fill: none; stroke: ${PALETTE.text}; stroke-linecap: round; stroke-linejoin: round; }
.hc-colours { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 0; justify-items: center; margin-top: 20px; }
button.hc-colour, button.hc-colour.hc-colour-bone {
  width: min(72px, 22vw); height: min(72px, 22vw); min-height: 0; padding: 0;
  border-radius: 50%; border: 3px solid ${PALETTE.muted};
  background: var(--swatch);
}
button.hc-colour[aria-pressed="true"] { border-color: ${PALETTE.ink}; box-shadow: 0 0 0 5px ${PALETTE.text}; }
.hc-pad {
  position: relative; flex: 1; margin-top: 20px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  overflow: hidden; border-radius: 22px;
  background: ${PALETTE.cardFoot}; border: 3px dashed ${PALETTE.accent};
  touch-action: none; user-select: none; -webkit-user-select: none; text-align: center;
}
.hc-pad.down { border: 3px solid ${PALETTE.accent}; background: ${PALETTE.tint}; }
.hc-pad-dot { position: absolute; border-radius: 50%; transform: translate(-50%, -50%); box-sizing: border-box; border: 3px solid ${PALETTE.white}; box-shadow: 0 0 0 2px ${PALETTE.ink}; pointer-events: none; }
.hc-pad-text, .hc-pad-line { position: relative; pointer-events: none; margin: 0; }
.hc-pad-text { font-weight: 700; font-size: 28px; color: ${PALETTE.text}; }
.hc-pad-line { font-size: 16px; color: ${PALETTE.muted}; }
button.hc-center { margin-top: 14px; }
/* Settings sheet */
.hc-sheet-dim { position: fixed; inset: 0; z-index: 10; display: flex; align-items: flex-end; justify-content: center; background: ${PALETTE.dim}; }
.hc-sheet {
  width: 100%; max-width: 390px; max-height: 100svh; overflow-y: auto;
  display: flex; flex-direction: column; gap: 20px;
  padding: 12px 20px 72px; border-radius: 24px 24px 0 0;
  background: ${PALETTE.card};
  box-shadow: 0 -10px 30px ${PALETTE.sheetShadow}, inset 0 2px 0 ${PALETTE.border};
}
.hc-sheet-handle { align-self: center; width: 44px; height: 5px; border-radius: 3px; background: ${PALETTE.border}; }
.hc-sheet-head { display: flex; align-items: center; gap: 16px; }
.hc-sheet-preview { flex: 0 0 84px; width: 84px; height: 84px; display: flex; align-items: center; justify-content: center; border-radius: 16px; background: ${PALETTE.white}; box-shadow: 0 0 0 3px ${PALETTE.ink}; }
.hc-sheet-dot, .hc-sheet-option-dot { display: block; border-radius: 50%; }
.hc-sheet-option-dot { box-shadow: 0 0 0 2px ${PALETTE.text}; }
.hc-sheet-head-text { min-width: 0; }
.hc-sheet-title { font-size: 30px; }
.hc-sheet-summary { margin: 4px 0 0; font-size: 16px; line-height: 1.4; color: ${PALETTE.muted}; overflow-wrap: anywhere; }
.hc-sheet-group { display: flex; flex-direction: column; gap: 10px; }
.hc-sheet-label { font-weight: 600; font-size: 15px; line-height: 20px; color: ${PALETTE.muted}; }
.hc-sheet-options { display: flex; flex-direction: row; gap: 8px; }
button.hc-sheet-option { flex: 1 1 0; min-width: 0; min-height: 60px; padding: 0 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; font-size: 18px; border-radius: 16px; }
button.hc-sheet-option.hc-sheet-option-size { min-height: 96px; }
button.hc-sheet-option[aria-pressed="true"] { border-color: ${PALETTE.moon}; background: ${PALETTE.moon}; color: ${PALETTE.ink}; }
button.hc-sheet-option[aria-pressed="true"] .hc-sheet-option-dot { box-shadow: 0 0 0 2px ${PALETTE.ink}; }
.hc-sheet-hint { font-size: 15px; line-height: 1.4; color: ${PALETTE.muted}; }
button.hc-sheet-done { min-height: 64px; border: none; border-radius: 20px; background: ${PALETTE.accent}; color: ${PALETTE.ink}; font-size: 24px; font-weight: 700; box-shadow: 0 6px 0 ${PALETTE.accentDark}; }
/* Start and join views */
#app > section.start-view, #app > section:has(> .join-form) {
  min-height: calc(100svh - 64px);
  padding: 40px 20px 16px;
  display: flex; flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 0;
}
.hc-join-head { display: contents; }
.hc-join-brand { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 12px; }
.hc-join-logo { flex: 0 0 52px; width: 52px; height: 52px; display: flex; align-items: center; justify-content: center; border-radius: 14px; background: ${PALETTE.card}; box-shadow: inset 0 0 0 2px ${PALETTE.line}; }
.hc-join-logo svg { stroke: ${PALETTE.picPumpkin}; }
.hc-join-brand-text { min-width: 0; }
.hc-join-brand-name { font-weight: 700; font-size: 26px; line-height: 1.1; color: ${PALETTE.text}; }
.hc-join-room { font-size: 15px; font-weight: 600; line-height: 20px; color: ${PALETTE.moon}; overflow-wrap: anywhere; }
.hc-join-title { margin: 44px 0 0; font-size: 34px; }
.hc-join-line { margin: 10px 0 0; font-size: 17px; line-height: 1.4; color: ${PALETTE.muted}; }
.hc-join-note { order: 1; margin-top: auto; display: flex; flex-direction: row; align-items: center; gap: 10px; padding: 14px 16px; border-radius: 16px; background: ${PALETTE.stepFill}; }
.hc-join-note svg { flex: 0 0 22px; width: 22px; height: 22px; fill: none; stroke: ${PALETTE.muted}; }
.hc-join-note p { font-size: 15px; line-height: 1.4; color: ${PALETTE.muted}; }
.join-form label:has(input[name="name"]) { margin-top: 22px; font-size: 0; color: transparent; }
.hc-join-head.has-room ~ .join-form:not(:has(.join-message p)) label:has(input[name="room"]) { display: none; }
.hc-join-head:not(.has-room) ~ .join-form label:has(input[name="room"]), .join-form:has(.join-message p) label:has(input[name="room"]) { margin-top: 22px; }
.join-form:has(.join-message p) label:has(input[name="name"]), .hc-join-head:not(.has-room) ~ .join-form label:has(input[name="name"]) { margin-top: 0; }
.join-form button { margin-top: 2px; }
.join-message { margin-bottom: 14px; }
.start-view .hc-join-title, .start-view .hc-join-line { display: none; }
.start-view .ready-steps { margin-top: 28px !important; }
.start-view > button { margin-top: 6px; margin-bottom: 16px; }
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
