// The Phone_Style of the Ghost Run Game_Phone: one <style> element with the kit phone CSS (this
// game's colours and the Kit_Font) followed by the Ghost Run block. Only the Ghost Run page calls
// it, so the Spirit Board phone pages keep their own styles.
import { phoneKitCss } from "../../../kit/look/phone-kit.ts";
import type { PhoneKitColours } from "../../../kit/look/phone-kit.ts";
import { SNAG_FLASH_OPACITY } from "../phone/constants.ts";
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "ghost-run-phone-style";

const KIT_COLOURS: PhoneKitColours = {
  night: PALETTE.night,
  nightHigh: PALETTE.denim,
  tile: PALETTE.tile,
  tileFoot: PALETTE.tileFoot,
  tileLine: PALETTE.tileLine,
  pillLine: PALETTE.pillLine,
  shadow: PALETTE.shadow,
  pumpkin: PALETTE.pumpkin,
  pumpkinDark: PALETTE.pumpkinDark,
  ink: PALETTE.ink,
  slime: PALETTE.slime,
  ghostWhite: PALETTE.linen,
  ghostDim: PALETTE.linenShade,
  moon: PALETTE.moon,
  dangerText: PALETTE.dangerText,
  awayBg: PALETTE.awayBg,
  muteBg: PALETTE.muteBg,
  sheetDim: PALETTE.sheetDim,
  star: PALETTE.star,
};

/** The Ghost Run block: the game view, the ghost badge, the end stats and the snag flash layer. */
const GAME_CSS = `#app > section:not([hidden]) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  min-height: calc(100svh - 80px);
  text-align: center;
}
.ghost-run-view { width: 100%; max-width: 390px; margin: 0 auto; }
h2 { font-size: 36px; }
.ghost-run-view svg { max-width: 60%; height: auto; overflow: visible; }
.ghost-run-view > p { font-size: 20px; font-weight: 500; color: ${PALETTE.linenShade}; }
.ghost-run-view .jump-text { font-size: 30px; font-weight: 700; color: ${PALETTE.linen}; }
.ghost-run-view .ready-badge {
  padding: 10px 24px;
  border-radius: 999px;
  background: ${PALETTE.moon};
  color: ${PALETTE.ink};
  font-size: 24px;
  font-weight: 700;
}
.ghost-run-view .end-distance, .ghost-run-view .end-snags {
  width: 100%;
  padding: 14px 18px;
  border-radius: 16px;
  background: ${PALETTE.tile};
  box-shadow: inset 0 0 0 2px ${PALETTE.tileLine};
  font-size: 30px;
  font-weight: 700;
  color: ${PALETTE.moon};
}
.signal-flash { opacity: ${SNAG_FLASH_OPACITY}; }`;

/** The CSS text: the kit phone CSS for this game, then the Ghost Run block. */
export const phoneStyleText = phoneKitCss(KIT_COLOURS, FONTS.textStack) + GAME_CSS;

/** Adds the Phone_Style <style> element to the page once. A second call replaces the first element. */
export function injectPhoneStyle(doc: Document): void {
  doc.getElementById(STYLE_ID)?.remove();
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = phoneStyleText;
  doc.head.appendChild(style);
}
