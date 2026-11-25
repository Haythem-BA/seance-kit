// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { FONTS, PALETTE } from "../theme.ts";
import { injectPhoneStyle, phoneStyleText } from "./phone-style.ts";

describe("phoneStyleText", () => {
  it("starts with the kit phone CSS and puts the Ghost Run block after it", () => {
    const kitRoot = phoneStyleText.indexOf(":root {");
    const gameBlock = phoneStyleText.indexOf(".ghost-run-view {");
    expect(kitRoot).toBeGreaterThan(-1);
    expect(gameBlock).toBeGreaterThan(kitRoot);
    expect(phoneStyleText.indexOf("body {")).toBeLessThan(kitRoot);
  });

  it("uses the kit night background, the ghost white text and the Kit_Font stack", () => {
    expect(phoneStyleText).toContain(`background: ${PALETTE.night};`);
    expect(phoneStyleText).toContain(`color: ${PALETTE.linen};`);
    expect(phoneStyleText).toContain(`font-family: ${FONTS.textStack};`);
    expect(phoneStyleText).not.toContain("Londrina");
    expect(phoneStyleText).not.toContain("Figtree");
  });

  it("paints the kit pumpkin buttons, not the old mustard ones", () => {
    expect(phoneStyleText).toContain(`background: ${PALETTE.pumpkin};`);
    expect(phoneStyleText).toContain(`box-shadow: 0 6px 0 ${PALETTE.pumpkinDark};`);
    expect(phoneStyleText).not.toContain(`background: ${PALETTE.mustard};`);
  });

  it("keeps the Ghost Run view at a maximum width of 390 px", () => {
    expect(phoneStyleText).toMatch(/\.ghost-run-view \{ width: 100%; max-width: 390px; margin: 0 auto; \}/);
  });

  it("sets the snag flash layer to SNAG_FLASH_OPACITY 0.29", () => {
    expect(phoneStyleText).toContain(".signal-flash { opacity: 0.29; }");
  });

  it("sets the end stat plates to the tile colour with moon values", () => {
    expect(phoneStyleText).toContain(`background: ${PALETTE.tile};`);
    expect(phoneStyleText).toContain(`color: ${PALETTE.moon};`);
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
