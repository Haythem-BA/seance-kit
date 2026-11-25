import { describe, expect, it } from "vitest";
import { pageStyleText } from "./look.ts";
import { FONTS, LOBBY_ART, PALETTE } from "../theme.ts";

describe("pageStyleText lobby rule (Requirements 3.1, 3.2)", () => {
  it("has an html.gr-lobby rule with the shade over the lobby picture, covering the page, fixed", () => {
    const css = pageStyleText();
    const rule = css.match(/html\.gr-lobby \{[^}]*\}/)?.[0] ?? "";

    expect(rule).toContain(LOBBY_ART.path);
    expect(rule).toContain(LOBBY_ART.shade);
    expect(rule).toContain("cover");
    expect(rule).toContain("fixed");
  });

  it("clears the denim body background only while the lobby class is on the page", () => {
    expect(pageStyleText()).toMatch(/html\.gr-lobby body \{\s*background: none;\s*\}/);
  });
});

describe("pageStyleText buttons and headings (Requirement 1.5)", () => {
  it("sets the bold linen h1, the pumpkin button with no border, the disabled button and the focus ring", () => {
    const css = pageStyleText();
    const rule = (selector: string): string =>
      css.match(new RegExp(`${selector.replace(/[:()]/g, "\\$&")} \\{[^}]*\\}`))?.[0] ?? "";

    expect(rule("h1")).toContain("font-weight: 700;");
    expect(rule("h1")).toContain(`color: ${PALETTE.linen};`);

    expect(rule("button")).toContain(`font-family: ${FONTS.titleStack};`);
    expect(rule("button")).toContain("font-weight: 700;");
    expect(rule("button")).toContain(`color: ${PALETTE.ink};`);
    expect(rule("button")).toContain(`background: ${PALETTE.pumpkin};`);
    expect(rule("button")).toContain("border: none;");

    expect(rule("button:disabled")).toContain(`background: ${PALETTE.tileFoot};`);
    expect(rule("button:disabled")).toContain(`color: ${PALETTE.linenShade};`);

    expect(rule("button:focus-visible")).toContain(`outline: 3px solid ${PALETTE.slime};`);
    expect(rule("button:focus-visible")).toContain("outline-offset: 2px;");
  });
});
