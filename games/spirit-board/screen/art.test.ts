import { describe, expect, it } from "vitest";
import { ART_FILES, loadSpiritBoardArt } from "./art.ts";

/** A fake `Image` class: records each `src` it is asked to decode; `decode` rejects for `failSrc`. */
function fakeImageCtor(failSrc?: string) {
  const requested: string[] = [];
  class FakeImage {
    src = "";
    decode(): Promise<void> {
      requested.push(this.src);
      return this.src === failSrc ? Promise.reject(new Error("decode failed")) : Promise.resolve();
    }
  }
  return { Ctor: FakeImage as unknown as new () => HTMLImageElement, requested };
}

describe("loadSpiritBoardArt (1.1, 1.2, 1.4)", () => {
  it("loads all six pictures once and resolves the Art_Set with each one", async () => {
    const { Ctor, requested } = fakeImageCtor();
    const art = await loadSpiritBoardArt(Ctor);
    expect(art).not.toBeNull();
    expect(Object.keys(art ?? {}).sort()).toEqual(Object.keys(ART_FILES).sort());
    expect([...requested].sort()).toEqual(Object.values(ART_FILES).sort());
    expect(requested).toHaveLength(6);
  });

  it("resolves null when one picture fails to decode", async () => {
    const { Ctor } = fakeImageCtor(ART_FILES.heart);
    await expect(loadSpiritBoardArt(Ctor)).resolves.toBeNull();
  });
});
