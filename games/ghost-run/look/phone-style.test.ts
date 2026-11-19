// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { FONTS, PALETTE } from "../theme.ts";
import { injectPhoneStyle, phoneStyleText } from "./phone-style.ts";

describe("phoneStyleText", () => {
  it("sets the denim background, linen text, the Figtree body stack, mustard buttons and the sizes", () => {
    expect(phoneStyleText).toContain(`background: ${PALETTE.denim};`);
    expect(phoneStyleText).toContain(`color: ${PALETTE.linen};`);
    expect(phoneStyleText).toContain(`font-family: ${FONTS.textStack};`);
    expect(phoneStyleText).toContain(`font-family: ${FONTS.titleStack};`);
    expect(phoneStyleText).toContain(`background: ${PALETTE.mustard};`);
    expect(phoneStyleText).toContain(`color: ${PALETTE.ink};`);
    expect(phoneStyleText).toContain(`border: 2px solid ${PALETTE.ink};`);
    expect(phoneStyleText).toContain("min-height: 56px;");
    expect(phoneStyleText).toContain("width: 390px;");
    expect(phoneStyleText).toContain("height: 664px;");
    expect(phoneStyleText).toContain("min-height: 100vh;");
    expect(phoneStyleText).toContain("#app > section");
    expect(phoneStyleText).toContain(".ghost-run-view");
    expect(phoneStyleText).toContain(".join-form");
  });
});

describe("injectPhoneStyle", () => {
  it("adds one style element when called twice", () => {
    injectPhoneStyle(document);
    injectPhoneStyle(document);
    const styles = document.querySelectorAll("style#ghost-run-phone-style");
    expect(styles.length).toBe(1);
    expect(styles[0]?.textContent).toBe(phoneStyleText);
    styles[0]?.remove();
  });
});
