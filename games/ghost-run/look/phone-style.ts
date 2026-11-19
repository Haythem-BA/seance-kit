// The Phone_Style of the Ghost Run Game_Phone: one <style> element with the Theme colours and the
// two font stacks. It covers the shell sections (start, join) and the game's view. Only the Ghost
// Run page calls it, so the Spirit Board phone pages keep their own styles.
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "ghost-run-phone-style";

/** The CSS text. It uses only the Theme colours and the two font stacks (Requirement 1.1). */
export const phoneStyleText = `body {
  margin: 0;
  min-height: 100%;
  background: ${PALETTE.denim};
  color: ${PALETTE.linen};
  font-family: ${FONTS.textStack};
}
h1, h2, h3 {
  font-family: ${FONTS.titleStack};
  font-weight: normal;
}
#app > section, .ghost-run-view, .join-form {
  box-sizing: border-box;
  width: 390px;
  max-width: 100%;
  height: 664px;
  margin: 0 auto;
  overflow: hidden;
  font-family: ${FONTS.textStack};
}
.ghost-run-view {
  min-height: 100vh;
  height: auto;
}
button {
  box-sizing: border-box;
  min-height: 56px;
  font-family: ${FONTS.titleStack};
  color: ${PALETTE.ink};
  background: ${PALETTE.mustard};
  border: 2px solid ${PALETTE.ink};
}
`;

/** Adds the Phone_Style <style> element to the page once. A second call replaces the first element. */
export function injectPhoneStyle(doc: Document): void {
  doc.getElementById(STYLE_ID)?.remove();
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = phoneStyleText;
  doc.head.appendChild(style);
}
