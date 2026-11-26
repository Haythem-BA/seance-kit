// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureFonts } from "./fonts.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Fredoka font loading (Requirements 2.2, 2.3)", () => {
  it("adds no <link> to the head when FontFace is missing", async () => {
    vi.stubGlobal("FontFace", undefined);
    await ensureFonts(document);
    expect(document.head.querySelectorAll("link")).toHaveLength(0);
  });

  it("resolves when FontFace is missing", async () => {
    vi.stubGlobal("FontFace", undefined);
    await expect(ensureFonts(document)).resolves.toBeUndefined();
  });

  it("resolves when the font load fails", async () => {
    class FailingFontFace {
      load(): Promise<never> {
        return Promise.reject(new Error("font file not found"));
      }
    }
    vi.stubGlobal("FontFace", FailingFontFace);
    await expect(ensureFonts(document)).resolves.toBeUndefined();
    expect(document.head.querySelectorAll("link")).toHaveLength(0);
  });
});
