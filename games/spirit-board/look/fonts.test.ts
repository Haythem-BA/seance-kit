import { afterEach, describe, expect, it } from "vitest";
import { FONT_FILES, loadScreenFont, loadThemeFonts } from "./fonts.ts";
import { THEME } from "../theme.ts";

type FakeFace = { family: string; bytes: ArrayBuffer };

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function setup(loadImpl: () => Promise<void>) {
  const added: FakeFace[] = [];
  class FakeFontFace {
    family: string;
    bytes: ArrayBuffer;
    constructor(family: string, bytes: ArrayBuffer) {
      this.family = family;
      this.bytes = bytes;
    }
    load() {
      return loadImpl().then(() => this);
    }
  }
  (globalThis as { FontFace?: unknown }).FontFace = FakeFontFace;
  const doc = { fonts: { add: (f: FakeFace) => added.push(f) } } as unknown as Document;
  return { added, doc };
}

afterEach(() => {
  delete (globalThis as { FontFace?: unknown }).FontFace;
});

describe("loadScreenFont", () => {
  it("fetches Fredoka and adds it with the weight range 300 to 700 (1.5)", async () => {
    const constructed: Array<{ family: string; descriptors: unknown }> = [];
    const added: FakeFace[] = [];
    class FakeFontFace {
      family: string;
      constructor(family: string, _bytes: ArrayBuffer, descriptors?: unknown) {
        this.family = family;
        constructed.push({ family, descriptors });
      }
      load() {
        return Promise.resolve(this);
      }
    }
    (globalThis as { FontFace?: unknown }).FontFace = FakeFontFace;
    const doc = { fonts: { add: (f: FakeFace) => added.push(f) } } as unknown as Document;
    const paths: string[] = [];
    loadScreenFont(doc, async (p) => {
      paths.push(p);
      return new ArrayBuffer(1);
    });
    await flush();
    expect(FONT_FILES.screen).toBe("/fonts/Fredoka-Variable.ttf");
    expect(paths).toEqual([FONT_FILES.screen]);
    expect(constructed).toEqual([{ family: THEME.fonts.screen, descriptors: { weight: "300 700" } }]);
    expect(added.map((f) => f.family)).toEqual([THEME.fonts.screen]);
  });
});

describe("loadThemeFonts", () => {
  it("adds nothing before load() resolves, then adds both faces", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { added, doc } = setup(() => gate);
    loadThemeFonts(doc, async () => new ArrayBuffer(4));
    await flush();
    expect(added).toHaveLength(0);
    release();
    await flush();
    expect(added.map((f) => f.family).sort()).toEqual(
      [THEME.fonts.body, THEME.fonts.caps].sort(),
    );
  });

  it("fetches both root-relative paths", async () => {
    const { doc } = setup(async () => {});
    const paths: string[] = [];
    loadThemeFonts(doc, async (p) => {
      paths.push(p);
      return new ArrayBuffer(1);
    });
    await flush();
    expect(paths.sort()).toEqual([FONT_FILES.body, FONT_FILES.caps].sort());
    for (const p of paths) expect(p.startsWith("/")).toBe(true);
    expect(paths.every((p) => !p.includes("//") && !/^[a-z]+:/i.test(p))).toBe(true);
  });

  it("adds nothing and throws nothing when the fetch fails", async () => {
    const { added, doc } = setup(async () => {});
    expect(() =>
      loadThemeFonts(doc, async () => {
        throw new Error("404");
      }),
    ).not.toThrow();
    await flush();
    expect(added).toHaveLength(0);
  });

  it("adds nothing and throws nothing when load() fails", async () => {
    const { added, doc } = setup(async () => {
      throw new Error("bad font");
    });
    expect(() => loadThemeFonts(doc, async () => new ArrayBuffer(1))).not.toThrow();
    await flush();
    expect(added).toHaveLength(0);
  });

  it("adds nothing and throws nothing when FontFace is missing", async () => {
    const { added, doc } = setup(async () => {});
    delete (globalThis as { FontFace?: unknown }).FontFace;
    expect(() => loadThemeFonts(doc, async () => new ArrayBuffer(1))).not.toThrow();
    await flush();
    expect(added).toHaveLength(0);
  });
});
