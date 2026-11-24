// The page look of the Ghost Run Screen: one <style> element with the Theme colours and the two
// font families. The page loads no other stylesheet.
import { FONTS, LOBBY_ART, PALETTE, SHROUD } from "../theme.ts";

/** The CSS text. It uses only the Theme colours and the two font families (Requirement 1.7). */
export function pageStyleText(): string {
  return `html, body {
  margin: 0;
  min-height: 100%;
  background: ${PALETTE.denim};
  color: ${PALETTE.linen};
  font-family: ${FONTS.textStack};
}
html.gr-lobby {
  background: linear-gradient(${LOBBY_ART.shade}, ${LOBBY_ART.shade}), url("${LOBBY_ART.path}") center / cover no-repeat fixed;
}
html.gr-lobby body {
  background: none;
}
h1 {
  font-family: ${FONTS.titleStack};
  font-weight: normal;
  color: ${PALETTE.mustard};
}
button {
  font-family: ${FONTS.titleStack};
  color: ${PALETTE.ink};
  background: ${PALETTE.mustard};
  border: 2px solid ${PALETTE.ink};
}
button:disabled {
  background: ${PALETTE.linenShade};
  color: ${SHROUD.body};
}
`;
}

/** Writes the page <style> element once. A second call replaces the first element. */
export function injectPageStyle(doc: Document): HTMLStyleElement {
  doc.getElementById("ghost-run-look")?.remove();
  const style = doc.createElement("style");
  style.id = "ghost-run-look";
  style.textContent = pageStyleText();
  doc.head.appendChild(style);
  return style;
}
