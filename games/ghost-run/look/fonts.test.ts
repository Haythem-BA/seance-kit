import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureFonts, FONT_FILES } from "./fonts.ts";

// Node has no FontFace or document.fonts, so these two browser APIs are replaced by recording
// stand-ins for the duration of each test.
class RecordingFace {
  loaded = false;
  readonly family: string;
  readonly source: string;
  readonly descriptors?: FontFaceDescriptors;
  constructor(family: string, source: string, descriptors?: FontFaceDescriptors) {
    this.family = family;
    this.source = source;
    this.descriptors = descriptors;
  }
  load(): Promise<this> {
    this.loaded = true;
    return Promise.resolve(this);
  }
}

class FailingFace {
  readonly family: string;
  readonly source: string;
  readonly descriptors?: FontFaceDescriptors;
  constructor(family: string, source: string, descriptors?: FontFaceDescriptors) {
    this.family = family;
    this.source = source;
    this.descriptors = descriptors;
  }
  load(): Promise<never> {
    return Promise.reject(new Error("font file missing"));
  }
}

/** A document whose `fonts.add` records each face and whether it had loaded when added. */
function fakeDocument(): { doc: Document; added: { face: object; loaded: boolean }[] } {
  const added: { face: object; loaded: boolean }[] = [];
  const doc = {
    fonts: {
      add(face: RecordingFace) {
        added.push({ face, loaded: face.loaded });
      },
    },
  } as unknown as Document;
  return { doc, added };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ensureFonts (Requirement 1.6)", () => {
  it("loads the one Fredoka face with the weight range 300 to 700 and adds it after it loaded", async () => {
    const created: RecordingFace[] = [];
    vi.stubGlobal(
      "FontFace",
      class extends RecordingFace {
        constructor(family: string, source: string, descriptors?: FontFaceDescriptors) {
          super(family, source, descriptors);
          created.push(this);
        }
      },
    );
    const { doc, added } = fakeDocument();

    await ensureFonts(doc);

    expect(created).toHaveLength(1);
    const [face] = created;
    expect(face?.family).toBe("Fredoka");
    expect(face?.source).toBe("url(/fonts/Fredoka-Variable.ttf)");
    expect(face?.descriptors).toEqual({ weight: "300 700" });
    expect(added).toEqual([{ face, loaded: true }]);
  });

  it("resolves and adds nothing when the font fails to load", async () => {
    vi.stubGlobal("FontFace", FailingFace);
    const { doc, added } = fakeDocument();

    await expect(ensureFonts(doc)).resolves.toBeUndefined();
    expect(added).toEqual([]);
  });
});

describe("FONT_FILES", () => {
  it("names the one Fredoka file under the kit key", () => {
    expect(FONT_FILES).toEqual({ kit: "/fonts/Fredoka-Variable.ttf" });
  });
});
