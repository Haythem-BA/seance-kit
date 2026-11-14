import { describe, expect, it } from "vitest";
import { UPRIGHT_TEXT, createUprightNote, isLandscape } from "./upright-note.ts";

function fakeEnv(width: number, height: number) {
  const listeners = new Map<string, Set<() => void>>();
  const win = {
    innerWidth: width,
    innerHeight: height,
    addEventListener(t: string, fn: () => void) {
      const set = listeners.get(t) ?? new Set();
      set.add(fn);
      listeners.set(t, set);
    },
    removeEventListener(t: string, fn: () => void) {
      listeners.get(t)?.delete(fn);
    },
    fire(t: string) {
      for (const fn of [...(listeners.get(t) ?? [])]) fn();
    },
  };
  const doc = {
    createElement: () => ({ className: "", textContent: "", style: { display: "" } }),
  };
  const count = (t: string) => listeners.get(t)?.size ?? 0;
  return { win, doc, count };
}

describe("isLandscape", () => {
  it("is true when the viewport is wider than tall", () => {
    expect(isLandscape(800, 400)).toBe(true);
  });
  it("is false when the viewport is taller than wide", () => {
    expect(isLandscape(400, 800)).toBe(false);
  });
  it("is false for a square viewport", () => {
    expect(isLandscape(500, 500)).toBe(false);
  });
});

describe("upright note", () => {
  it("shows the text and starts hidden in portrait", () => {
    const { win, doc } = fakeEnv(400, 800);
    const n = createUprightNote(doc as unknown as Document, win as unknown as Window);
    expect(n.element.textContent).toBe(UPRIGHT_TEXT);
    expect(n.element.style.display).toBe("none");
  });

  it("starts shown when the page loads in landscape", () => {
    const { win, doc } = fakeEnv(800, 400);
    const n = createUprightNote(doc as unknown as Document, win as unknown as Window);
    expect(n.element.style.display).toBe("block");
  });

  it("toggles on resize and on orientationchange", () => {
    const { win, doc } = fakeEnv(400, 800);
    const n = createUprightNote(doc as unknown as Document, win as unknown as Window);
    win.innerWidth = 800;
    win.innerHeight = 400;
    win.fire("resize");
    expect(n.element.style.display).toBe("block");
    win.innerWidth = 400;
    win.innerHeight = 800;
    win.fire("orientationchange");
    expect(n.element.style.display).toBe("none");
  });

  it("dispose() removes both listeners and stops updates", () => {
    const { win, doc, count } = fakeEnv(400, 800);
    const n = createUprightNote(doc as unknown as Document, win as unknown as Window);
    expect(count("resize")).toBe(1);
    expect(count("orientationchange")).toBe(1);
    n.dispose();
    expect(count("resize")).toBe(0);
    expect(count("orientationchange")).toBe(0);
    win.innerWidth = 800;
    win.innerHeight = 400;
    win.fire("resize");
    expect(n.element.style.display).toBe("none");
  });
});
