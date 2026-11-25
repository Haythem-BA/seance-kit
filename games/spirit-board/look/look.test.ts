import { describe, expect, it } from "vitest";
import * as M from "./motion.ts";
import {
  BACKGROUND,
  FAKE_TELL_CLASS,
  HEART_BUTTON_GLOW_CLASS,
  HEART_BUTTON_PULSE_CLASS,
  PHONE_CSS,
  SCREEN_CSS,
  fontStack,
  screenFontStack,
  themeVars,
} from "./look.ts";
import { THEME } from "../theme.ts";

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
}

describe("look (1.3)", () => {
  it("uses the dark page background", () => {
    expect(BACKGROUND).toBe(THEME.colours.room);
    expect(luminance(THEME.colours.room)).toBeLessThanOrEqual(0.05);
    expect(PHONE_CSS).toContain("background-color: var(--c-phone-bg)");
    expect(luminance(THEME.colours.phoneBg)).toBeLessThanOrEqual(0.05);
    expect(SCREEN_CSS).toContain("background: var(--c-room)");
  });

  it("18.14, 18.7: the Fake_Tell flicker and the heart pulse use the Motion and Theme variables", () => {
    expect(PHONE_CSS).toMatch(new RegExp(`\\.${FAKE_TELL_CLASS}\\.flick\\s*\\{[^}]*background:\\s*var\\(--c-fake-tell\\)`));
    expect(PHONE_CSS).not.toContain("fake-tell-flick");
    expect(PHONE_CSS).toMatch(new RegExp(`\\.${HEART_BUTTON_PULSE_CLASS}\\s*\\{[^}]*animation:[^;]*var\\(--m-pulse-ms\\)`));
    expect(PHONE_CSS).toMatch(new RegExp(`\\.${HEART_BUTTON_GLOW_CLASS}\\s*\\{[^}]*animation:[^;]*var\\(--m-pulse-ms\\)`));
    expect(PHONE_CSS).toMatch(/@keyframes heart-pulse-size\s*\{[^@]*scale\(var\(--m-heart-peak\)\)/);
    expect(PHONE_CSS).toMatch(/@keyframes heart-pulse-glow\s*\{[^@]*var\(--m-heart-peak-glow\)/);
  });

  it("15.3: starts with the [hidden] rule", () => {
    expect(PHONE_CSS.trimStart().startsWith("[hidden] { display: none !important; }")).toBe(true);
    expect(SCREEN_CSS.trimStart().startsWith("[hidden] { display: none !important; }")).toBe(true);
  });

  it("loads no other stylesheet (1.9)", () => {
    expect(PHONE_CSS).not.toMatch(/@import|url\(/);
    expect(SCREEN_CSS).not.toMatch(/@import|url\(/);
  });
});

describe("Theme variables (1.1, 1.3, 1.4)", () => {
  it("every var(--…) in SCREEN_CSS has an entry in themeVars()", () => {
    const vars = themeVars();
    const used = [...SCREEN_CSS.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1] ?? "");
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) expect(Object.keys(vars), name).toContain(name);
  });

  it("every var(--…) in PHONE_CSS has an entry in themeVars() (17.1)", () => {
    const vars = themeVars();
    const used = [...PHONE_CSS.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1] ?? "");
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) expect(Object.keys(vars), name).toContain(name);
  });

  it("PHONE_CSS holds no colour literal and no font name (1.1)", () => {
    expect(PHONE_CSS).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(PHONE_CSS).not.toContain(THEME.fonts.body);
  });

  it("SCREEN_CSS holds no colour literal and no font name", () => {
    expect(SCREEN_CSS).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(SCREEN_CSS).not.toContain(THEME.fonts.body);
  });

  it("sets every Theme colour as --c-<name>", () => {
    const vars = themeVars();
    for (const [name, value] of Object.entries(THEME.colours)) {
      expect(vars[`--c-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`], name).toBe(value);
    }
  });

  it("both stacks come from THEME.fonts", () => {
    const vars = themeVars();
    expect(fontStack(THEME.fonts.body)).toBe(`"${THEME.fonts.body}", ${THEME.fonts.fallback.join(", ")}, ${THEME.fonts.generic}`);
    expect(vars["--f-body"]).toBe(fontStack(THEME.fonts.body));
    expect(vars["--f-caps"]).toBe(fontStack(THEME.fonts.caps));
  });

  it("--f-screen is the Screen_Font stack: Fredoka, Trebuchet MS, sans-serif (1.5)", () => {
    expect(screenFontStack()).toBe(`"Fredoka", "Trebuchet MS", sans-serif`);
    expect(themeVars()["--f-screen"]).toBe(screenFontStack());
  });

  it("sets the kit hooks and the Motion_Values with units", () => {
    const vars = themeVars();
    expect(vars["--signal-flash-bg"]).toBe(THEME.colours.glassLit);
    expect(vars["--away-bg"]).toBe(THEME.colours.overlayBg);
    expect(vars["--away-fg"]).toBe(THEME.colours.overlayText);
    expect(vars["--m-qr-turn"]).toBe("2deg");
    expect(vars["--m-pulse-ms"]).toBe("300ms");
  });

  it("6.9, 6.10: controls have a dark fill, a gold border, a focus outline and a dimmed disabled look with no glow", () => {
    expect(SCREEN_CSS).toMatch(/button[^{]*\{[^}]*background: var\(--c-control-fill\)[^}]*\}/);
    expect(SCREEN_CSS).toMatch(/button[^{]*\{[^}]*border: 1px solid var\(--c-control-border\)/);
    expect(SCREEN_CSS).toMatch(/:focus-visible[^{]*\{[^}]*outline: 2px solid var\(--c-gold-bright\)/);
    expect(SCREEN_CSS).toMatch(/:disabled[^{]*\{[^}]*opacity: var\(--m-disabled\)[^}]*box-shadow: none/);
  });
  it("17.4: the join error text uses --c-danger-text, not --c-danger", () => {
    const m = /\.join-message p \{([^}]*)\}/.exec(PHONE_CSS);
    expect(m).not.toBeNull();
    expect(m![1]).toContain("color: var(--c-danger-text)");
    expect(m![1]).not.toMatch(/--c-danger\)/);
  });

  it("17.4, 18.11: the join glow reaches 0 at the closest side, and the Flash opacity comes from its variable", () => {
    expect(PHONE_CSS).toMatch(/\.join-header\s*\{[^}]*radial-gradient\(ellipse closest-side at 50% 30%/);
    expect(PHONE_CSS).toMatch(/\.signal-flash\s*\{\s*opacity: var\(--m-phone-flash-opacity\);?\s*\}/);
    expect(themeVars()["--m-phone-flash-opacity"]).toBe(`${M.PHONE_FLASH_OPACITY}`);
  });
});

describe("Lobby style (6.1, 6.5, 6.12)", () => {
  it("SCREEN_CSS has a rule for every class lobby-view.ts uses", () => {
    // The classes that createLobbyView gives its elements (games/ may not read files, so the list is written out).
    const classes = [
      "lobby", "lobby-left", "lobby-middle", "lobby-right", "title", "task", "qr-card", "qr-scan", "qr-canvas",
      "qr-label", "qr-code", "join-url", "warnings", "warning", "status-line", "status-text", "retry",
      "seat-rows", "seat-row", "seat-candle", "lit", "dim", "out", "seat-slot", "seat-name", "empty",
      "phantom-mark", "seat-status", "reserved-row", "option-row", "option", "start", "server-full", "join-failed",
    ];
    for (const c of classes) expect(SCREEN_CSS, c).toContain(`.${c}`);
    expect(SCREEN_CSS).toMatch(/--option-row-h:\s*\d+px/);
  });

  it("the Lobby_Art panel (.lobby-left) takes its background from the overlayBg Theme variable, with no literal (2.6)", () => {
    const m = /\.lobby-left \{([^}]*)\}/.exec(SCREEN_CSS);
    expect(m).not.toBeNull();
    expect(m![1]).toContain("background: var(--c-overlay-bg)");
    expect(m![1]).toContain("border-radius: 18px");
    expect(m![1]).toContain("padding: 16px 18px");
    expect(themeVars()["--c-overlay-bg"]).toBe(THEME.colours.overlayBg);
    expect(SCREEN_CSS).not.toMatch(/url\(|@import/);
    expect(SCREEN_CSS).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  it("the Lobby warnings are muted, not red (6.18)", () => {
    const m = /\.warning, \.server-full, \.join-failed \{([^}]*)\}/.exec(SCREEN_CSS);
    expect(m).not.toBeNull();
    expect(m![1]).toContain("var(--c-muted)");
    expect(m![1]).not.toContain("--c-danger");
  });
});
