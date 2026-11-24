import { describe, expect, it } from "vitest";
import { pageStyleText } from "./look.ts";
import { LOBBY_ART } from "../theme.ts";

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
