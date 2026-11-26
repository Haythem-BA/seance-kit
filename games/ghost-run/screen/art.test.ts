import { describe, expect, it } from "vitest";
import { loadGhostRunArt, tintGhostSvg } from "./art.ts";
import type { ArtDeps } from "./art.ts";
import { SEAT_COLOURS } from "../theme.ts";

const GHOST_SVG =
  '<svg><path id="body" fill="#FFF8EC"/><path id="left-arm" fill="#FFF8EC"/>' +
  '<path id="right-arm" fill="#FFF8EC"/><path id="eye" fill="#1A1030"/></svg>';

const ART_URLS = [
  "/art/ghost-run/ghost.svg",
  "/art/ghost-run/moon.svg",
  "/art/ghost-run/tombstone.svg",
  "/art/ghost-run/gate.svg",
  "/art/ghost-run/gate-icon.svg",
  "/art/ghost-run/shroud-body.svg",
  "/art/ghost-run/shroud-arm-upper.svg",
  "/art/ghost-run/shroud-arm-lower.svg",
];

/**
 * A fake of the browser Image: setting `src` records the URL, and `decode` resolves, or rejects
 * for the URLs in `failing`. The log holds every src in the order it was set.
 */
function fakeDeps(failing: readonly string[] = []): {
  deps: ArtDeps;
  srcs: string[];
  fetched: string[];
} {
  const srcs: string[] = [];
  const fetched: string[] = [];
  class FakeImage {
    private url = "";
    set src(value: string) {
      this.url = value;
      srcs.push(value);
    }
    decode(): Promise<void> {
      return failing.includes(this.url) ? Promise.reject(new Error("no decode")) : Promise.resolve();
    }
  }
  const deps: ArtDeps = {
    ImageCtor: FakeImage as unknown as new () => HTMLImageElement,
    fetchText: (url) => {
      fetched.push(url);
      return Promise.resolve(GHOST_SVG);
    },
  };
  return { deps, srcs, fetched };
}

describe("tintGhostSvg (Requirement 1.3)", () => {
  it("replaces all three source fills with the seat colour and nothing else", () => {
    const tinted = tintGhostSvg(GHOST_SVG, "#ff6b6b");
    expect(tinted.split('fill="#ff6b6b"')).toHaveLength(4);
    expect(tinted).not.toContain("#FFF8EC");
    expect(tinted).toContain('<path id="eye" fill="#1A1030"/>');
    expect(tinted).toBe(GHOST_SVG.split('fill="#FFF8EC"').join('fill="#ff6b6b"'));
  });
});

describe("loadGhostRunArt (Requirements 1.1, 1.2, 1.3)", () => {
  it("returns four tinted ghosts and seven pictures, requesting each of the eight URLs once", async () => {
    const { deps, srcs, fetched } = fakeDeps();
    const art = await loadGhostRunArt(deps);

    expect(art).not.toBeNull();
    if (art === null) return;
    expect(art.ghosts).toHaveLength(SEAT_COLOURS.length);
    expect(art.moon).toBeDefined();
    expect(art.tombstone).toBeDefined();
    expect(art.gate).toBeDefined();
    expect(art.gateIcon).toBeDefined();
    expect(art.shroudBody).toBeDefined();
    expect(art.shroudArmUpper).toBeDefined();
    expect(art.shroudArmLower).toBeDefined();

    expect(fetched).toEqual([ART_URLS[0]]);
    const pictureSrcs = srcs.filter((src) => !src.startsWith("data:"));
    expect(pictureSrcs.sort()).toEqual(ART_URLS.slice(1).sort());
    expect(srcs.filter((src) => src.startsWith("data:"))).toHaveLength(SEAT_COLOURS.length);
  });

  it("gives null when one picture fails to decode", async () => {
    const { deps } = fakeDeps(["/art/ghost-run/gate.svg"]);
    await expect(loadGhostRunArt(deps)).resolves.toBeNull();
  });
});
