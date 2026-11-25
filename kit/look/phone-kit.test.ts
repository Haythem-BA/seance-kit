import { describe, expect, it } from "vitest";
import { PHONE_KIT_COLOURS, PHONE_KIT_DISABLED_OPACITY, phoneKitCss } from "./phone-kit.ts";
import type { PhoneKitColours } from "./phone-kit.ts";

// The shared phone CSS. Each check reads the text that phoneKitCss returns.

const KEYS = Object.keys(PHONE_KIT_COLOURS) as (keyof PhoneKitColours)[];
// Keys whose colour is not used by the shared CSS (game parts only).
const UNUSED = ["tile", "tileLine", "shadow", "sheetDim"];

/** Every key gets its own value #0000NN, so each colour in the text can be traced to its key. */
function fakeColours(): { colours: PhoneKitColours; values: string[] } {
  const colours = {} as Record<keyof PhoneKitColours, string>;
  const values: string[] = [];
  KEYS.forEach((key, i) => {
    const value = `#0000${String(i + 1).padStart(2, "0")}`;
    colours[key] = value;
    values.push(value);
  });
  return { colours, values };
}

describe("phone kit tokens", () => {
  it("PHONE_KIT_COLOURS has the 19 token values of design.md Tokens", () => {
    expect(PHONE_KIT_COLOURS).toEqual({
      night: "#1b1038", nightHigh: "#2d1a5c", tile: "#2a1d4f", tileFoot: "#221640",
      tileLine: "#ffffff14", pillLine: "#ffffff30", shadow: "#00000066",
      pumpkin: "#ff8a2a", pumpkinDark: "#d9621a", ink: "#2a1300", slime: "#8cf06a",
      ghostWhite: "#f4f0ff", ghostDim: "#c9bfe8", moon: "#f3d98a", dangerText: "#ff9d8f",
      awayBg: "#1b1038e6", muteBg: "#221640ee", sheetDim: "#0a0618b3", star: "#ffffff99",
    });
    expect(KEYS).toHaveLength(19);
  });

  it("PHONE_KIT_DISABLED_OPACITY is 0.45", () => {
    expect(PHONE_KIT_DISABLED_OPACITY).toBe(0.45);
  });
});

describe("phoneKitCss", () => {
  it("uses only the passed colours and transparent, with no rgb, rgba or hsl (Property 1, 1.3, 1.5)", () => {
    const { colours, values } = fakeColours();
    const css = phoneKitCss(colours, "F");
    const found = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(found.length).toBeGreaterThan(0);
    for (const hex of found) expect(values).toContain(hex);
    for (const [key, value] of Object.entries(colours)) {
      if (UNUSED.includes(key)) continue;
      expect(css, key).toContain(value);
    }
    expect(css).not.toMatch(/rgb\(|rgba\(|hsl\(/);
  });

  it("holds no url(, @import, @media, animation, transition or @keyframes (Property 2, 1.4)", () => {
    const { colours } = fakeColours();
    const css = phoneKitCss(colours, "F");
    for (const word of ["url(", "@import", "@media", "animation", "transition", "@keyframes"]) {
      expect(css, word).not.toContain(word);
    }
  });

  it("sets the six custom properties on :root, with --mute-radius 999px (1.6)", () => {
    const { colours } = fakeColours();
    const css = phoneKitCss(colours, "F");
    expect(css).toContain(":root {");
    expect(css).toContain("--away-bg: #0000");
    expect(css).toContain("--away-fg: ");
    expect(css).toContain("--mute-bg: ");
    expect(css).toContain("--mute-fg: ");
    expect(css).toContain("--mute-line: ");
    expect(css).toContain("--mute-radius: 999px;");
  });

  it("uses the passed font stack and the disabled opacity 0.45", () => {
    const { colours } = fakeColours();
    const css = phoneKitCss(colours, "F");
    expect(css).toContain("font-family: F");
    expect(css).toContain("opacity: 0.45");
  });

  it("holds no colour literal when the colours are var() strings (the #app selector is not a colour)", () => {
    const colours = Object.fromEntries(KEYS.map((key) => [key, `var(--c-${key})`])) as PhoneKitColours;
    const css = phoneKitCss(colours, "F");
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g)).toBeNull();
    expect(css).not.toMatch(/rgb\(|rgba\(|hsl\(/);
  });
});
