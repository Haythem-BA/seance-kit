import { describe, expect, it } from "vitest";
import { BACKGROUND, FAKE_TELL_CLASS, HEART_PULSE_CLASS, HEART_PULSE_MS, PAGE_CSS } from "./look.ts";

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
}

describe("look (1.7)", () => {
  it("uses the dark page background", () => {
    expect(BACKGROUND).toBe("#07060a");
    expect(luminance(BACKGROUND)).toBeLessThanOrEqual(0.05);
    expect(PAGE_CSS).toContain(`background: ${BACKGROUND}`);
  });

  it("has the Fake_Tell flicker class and the heart pulse class", () => {
    expect(PAGE_CSS).toMatch(new RegExp(`\\.${FAKE_TELL_CLASS}\\s*\\{[^}]*animation:`));
    expect(PAGE_CSS).toMatch(new RegExp(`\\.${HEART_PULSE_CLASS}\\s*\\{[^}]*scale\\(1\\.25\\)[^}]*brightness`));
    expect(HEART_PULSE_MS).toBe(250);
  });

  it("15.3: starts with the [hidden] rule", () => {
    expect(PAGE_CSS.trimStart().startsWith("[hidden] { display: none !important; }")).toBe(true);
  });

  it("loads no other stylesheet", () => {
    expect(PAGE_CSS).not.toMatch(/@import|url\(/);
  });
});
