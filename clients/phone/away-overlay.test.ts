import { describe, expect, it } from "vitest";
import { createAwayOverlay } from "./away-overlay.ts";

// Minimal fake DOM: enough for createAwayOverlay. No cascade, so the test checks the inline style itself.
function fakeDoc() {
  const make = () => {
    const listeners = new Map<string, ((ev: unknown) => void)[]>();
    const el = {
      className: "",
      textContent: "",
      style: { cssText: "", display: "" } as { cssText: string; display: string },
      children: [] as unknown[],
      append(...c: unknown[]) {
        el.children.push(...c);
      },
      addEventListener(t: string, fn: (ev: unknown) => void) {
        listeners.set(t, [...(listeners.get(t) ?? []), fn]);
      },
      fire(t: string, ev: unknown) {
        for (const fn of listeners.get(t) ?? []) fn(ev);
      },
    };
    // Setting cssText replaces the inline display, as a browser does.
    let css = "";
    Object.defineProperty(el.style, "cssText", {
      get: () => css,
      set: (v: string) => {
        css = v;
        el.style.display = /display:\s*([a-z]+)/.exec(v)?.[1] ?? "";
      },
    });
    return el;
  };
  return { createElement: make } as unknown as Document;
}

describe("away overlay", () => {
  it("is hidden on creation, so it does not cover the Touch to start button", () => {
    const o = createAwayOverlay(fakeDoc());
    expect(o.element.style.display).toBe("none");
  });

  it("shows while the screen is away and hides when it is back", () => {
    const o = createAwayOverlay(fakeDoc());
    o.setAway(true);
    expect(o.element.style.display).toBe("flex");
    o.setAway(false);
    expect(o.element.style.display).toBe("none");
  });

  it("1.11, 23.6: colours come from settable variables with today's colours as fallback", () => {
    const o = createAwayOverlay(fakeDoc());
    const css = o.element.style.cssText;
    expect(css).toContain("background:var(--away-bg, rgba(0,0,0,0.85))");
    expect(css).toContain("color:var(--away-fg, #fff)");
  });
  it("swallows pointerdown and click", () => {
    const o = createAwayOverlay(fakeDoc());
    for (const type of ["pointerdown", "click"]) {
      const calls: string[] = [];
      (o.element as unknown as { fire(t: string, e: unknown): void }).fire(type, {
        preventDefault: () => calls.push("p"),
        stopPropagation: () => calls.push("s"),
      });
      expect(calls).toEqual(["p", "s"]);
    }
  });
});
