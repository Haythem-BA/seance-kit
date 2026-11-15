// The look of both Spirit Board pages: the background colour and the CSS text.
// Each page module injects PAGE_CSS as one <style> element. The pages load no
// other stylesheet (the kit demo pages' styles are not used).
import { CLUE_BLINK_MS } from "./constants.ts";

/** Page background. Relative luminance about 0.002 (limit 0.05). */
export const BACKGROUND = "#07060a";

/** Class of a Fake_Clue's text on the Seer's phone: the Fake_Tell. */
export const FAKE_TELL_CLASS = "fake-tell";
/** Class on the whole Clue list while a Clue_Blink runs. Not the Fake_Tell: other class, other element, other effect. */
export const CLUE_BLINK_CLASS = "clue-blink";
/** Class added to the heart button for HEART_PULSE_MS after a Beat_Cue. */
export const HEART_PULSE_CLASS = "heart-pulse";
/** How long the phone keeps HEART_PULSE_CLASS. Shorter than the Beat interval. */
export const HEART_PULSE_MS = 250;

export const PAGE_CSS = `
html, body {
  margin: 0;
  min-height: 100%;
  background: ${BACKGROUND};
  color: #e8e0d0;
  font-family: Georgia, "Times New Roman", serif;
}
#app {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 16px;
}
h1 {
  margin: 0 0 8px;
  font-weight: normal;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
p {
  line-height: 1.4;
}
button {
  min-height: 48px;
  padding: 8px 20px;
  border: 1px solid #8a7f6a;
  border-radius: 8px;
  background: #1a1620;
  color: #e8e0d0;
  font: inherit;
  font-size: 1.1rem;
}
button:disabled {
  opacity: 0.45;
}
canvas.board {
  display: block;
  width: 100%;
  height: 70vh;
  background: ${BACKGROUND};
}

/* Jump scare: a canvas over the whole page, above everything else */
canvas.scare {
  position: fixed;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  z-index: 100;
  background: #000;
}
canvas.scare[hidden] {
  display: none;
}

/* Phone: one block per held Role */
.role-block {
  margin: 0 0 20px;
  padding: 12px;
  border: 1px solid #3a3342;
  border-radius: 10px;
}
.role-block h2 {
  margin: 0 0 6px;
  font-size: 1.2rem;
  font-weight: normal;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.clue-list {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 1.4rem;
}
.clue-list li {
  margin: 6px 0;
}

/* Fake_Tell: only Fake_Clues flicker */
.${FAKE_TELL_CLASS} {
  animation: fake-tell-flicker 0.9s steps(1, end) infinite;
}
@keyframes fake-tell-flicker {
  0% { opacity: 1; }
  20% { opacity: 0.35; }
  35% { opacity: 1; }
  60% { opacity: 0.5; }
  75% { opacity: 1; }
}

/* Clue_Blink: one brightening of the whole Clue list for ${CLUE_BLINK_MS} ms; the text only gets brighter */
.${CLUE_BLINK_CLASS} {
  animation: clue-blink-flash ${CLUE_BLINK_MS}ms ease-in-out 1;
}
@keyframes clue-blink-flash {
  0% { filter: brightness(1); }
  50% { filter: brightness(1.8); }
  100% { filter: brightness(1); }
}
/* Heart button: scale 1.25 and brighter for ${HEART_PULSE_MS} ms */
.heart-button {
  transition: transform 100ms ease-out, filter 100ms ease-out;
}
.heart-button.${HEART_PULSE_CLASS} {
  transform: scale(1.25);
  filter: brightness(1.6);
}
`;
