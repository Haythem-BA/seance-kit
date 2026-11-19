// The Phone_Style of the Ghost Run Game_Phone: one <style> element with the Theme colours and the
// two font stacks. It covers the shell sections (start, join) and the game's view. Only the Ghost
// Run page calls it, so the Spirit Board phone pages keep their own styles.
import { FONTS, PALETTE } from "../theme.ts";

const STYLE_ID = "ghost-run-phone-style";

/** The CSS text. It uses only the Theme colours and the two font stacks (Requirement 1.1). */
export const phoneStyleText = `* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  background: ${PALETTE.denim};
  color: ${PALETTE.linen};
  font-family: ${FONTS.textStack};
  font-size: 18px;
}
h1, h2, h3 {
  font-family: ${FONTS.titleStack};
  font-weight: normal;
  letter-spacing: 0.02em;
  margin: 0;
}
h2 { font-size: 40px; line-height: 1.05; }
#app > section, .ghost-run-view {
  width: 100%;
  max-width: 390px;
  min-height: 100vh;
  margin: 0 auto;
  padding: 24px 20px;
  font-family: ${FONTS.textStack};
}
#app > section:not([hidden]) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  text-align: center;
}
.join-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  text-align: left;
}
.join-form label {
  font-weight: 700;
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PALETTE.linenShade};
}
.join-form input {
  width: 100%;
  min-height: 56px;
  padding: 0 14px;
  margin-bottom: 10px;
  font-family: ${FONTS.textStack};
  font-size: 22px;
  font-weight: 700;
  color: ${PALETTE.ink};
  background: ${PALETTE.linen};
  border: 2px dashed ${PALETTE.linenShade};
  border-radius: 10px;
}
.join-message { min-height: 1.4em; color: ${PALETTE.mustard}; font-weight: 700; }
button {
  min-height: 56px;
  width: 100%;
  font-family: ${FONTS.titleStack};
  font-size: 28px;
  letter-spacing: 0.04em;
  color: ${PALETTE.ink};
  background: ${PALETTE.mustard};
  border: 2px solid ${PALETTE.ink};
  border-radius: 14px;
  box-shadow: 0 4px 0 ${PALETTE.ink};
}
.ghost-run-view svg { max-width: 60%; height: auto; }
.ghost-run-view .jump-text { font-family: ${FONTS.titleStack}; font-size: 34px; margin: 0; }
.ready-badge {
  margin: 0;
  padding: 10px 22px;
  font-family: ${FONTS.titleStack};
  font-size: 28px;
  color: ${PALETTE.ink};
  background: ${PALETTE.mint};
  border: 2px dashed ${PALETTE.ink};
  border-radius: 999px;
}
.end-distance, .end-snags { margin: 0; font-family: ${FONTS.titleStack}; font-size: 36px; }
.upright-note { margin: 0; padding: 6px 12px; font-size: 14px; color: ${PALETTE.linenShade}; text-align: center; }
.grants { position: fixed; bottom: 4px; left: 0; right: 0; font-size: 11px; opacity: 0.5; text-align: center; }
.grants p { margin: 0; }
`;

/** Adds the Phone_Style <style> element to the page once. A second call replaces the first element. */
export function injectPhoneStyle(doc: Document): void {
  doc.getElementById(STYLE_ID)?.remove();
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = phoneStyleText;
  doc.head.appendChild(style);
}
