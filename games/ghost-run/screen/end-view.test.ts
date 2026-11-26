// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createEndView } from "./end-view.ts";
import type { GhostRunArt } from "./art.ts";
import type { RoundResult } from "../rules/step.ts";
import { PALETTE, SEAT_COLOURS, SHROUD } from "../theme.ts";

const ESCAPED: RoundResult = { outcome: "ESCAPED", distance: 41.6, cleanWaves: 7, snags: 2 };
const LOST: RoundResult = { outcome: "LOST", distance: 12.2, cleanWaves: 3, snags: 6 };

function makeEnd(playAgain = vi.fn()) {
  const end = createEndView({ doc: document, win: window, host: { playAgain } });
  return { end, playAgain };
}

function plateTexts(element: HTMLElement): { value: string; label: string }[] {
  return [...element.querySelectorAll(".stat-plate")].map((plate) => ({
    value: plate.querySelector(".stat-value")?.textContent ?? "",
    label: plate.querySelector(".stat-label")?.textContent ?? "",
  }));
}

// A fake Art_Set. Each picture has its own src, so a test can tell which picture an image shows.
function srcOf(picture: CanvasImageSource): string {
  return (picture as HTMLImageElement).src;
}

function fakeArt(): GhostRunArt {
  const picture = (name: string): CanvasImageSource =>
    ({ src: `data:test-${name}` }) as unknown as CanvasImageSource;
  return {
    ghosts: SEAT_COLOURS.map((_, k) => picture(`ghost-${String(k)}`)),
    moon: picture("moon"),
    tombstone: picture("tombstone"),
    gate: picture("gate"),
    gateIcon: picture("gate-icon"),
    shroudBody: picture("shroud-body"),
    shroudArmUpper: picture("shroud-arm-upper"),
    shroudArmLower: picture("shroud-arm-lower"),
  };
}

describe("end view title and line", () => {
  it("shows ESCAPED! and its line for an ESCAPED result", () => {
    const { end } = makeEnd();
    end.update(ESCAPED, 4, null);

    expect(end.element.textContent).toContain("Escaped!");
    expect(end.element.textContent).toContain("All four through the gate. Still tied.");
    expect(end.element.textContent).not.toContain("Caught!");
    end.dispose();
  });

  it("shows Caught! and its line for a LOST result", () => {
    const { end } = makeEnd();
    end.update(LOST, 4, null);

    expect(end.element.textContent).toContain("Caught!");
    expect(end.element.textContent).toContain("The Shroud got the last ghost.");
    expect(end.element.textContent).not.toContain("Escaped!");
    end.dispose();
  });

  it("shows the one-ghost End line for ghost count 1", () => {
    const { end } = makeEnd();
    end.update(ESCAPED, 1, null);

    expect(end.element.textContent).toContain("The ghost is through the gate. Still tied.");
    expect(end.element.textContent).not.toContain("All four through the gate");
    end.dispose();
  });

  it("shows the two, three and four ghost End lines for ghost counts 2 to 4", () => {
    const expected = [
      [2, "Both are through the gate. Still tied."],
      [3, "All three through the gate. Still tied."],
      [4, "All four through the gate. Still tied."],
    ] as const;
    for (const [count, line] of expected) {
      const { end } = makeEnd();
      end.update(ESCAPED, count, null);
      expect(end.element.textContent, `ghost count ${String(count)}`).toContain(line);
      end.dispose();
    }
  });
});

describe("end view stat plates", () => {
  it("shows three plates with the rounded distance, clean waves and snags", () => {
    const { end } = makeEnd();
    end.update(ESCAPED, 4, null);

    expect(plateTexts(end.element)).toEqual([
      { value: "42", label: "m run" },
      { value: "7", label: "clean waves" },
      { value: "2", label: "snags" },
    ]);
    end.dispose();
  });
});

describe("end view Another run button", () => {
  it("calls host.playAgain() when pressed", () => {
    const { end, playAgain } = makeEnd();
    end.update(LOST, 4, null);

    const button = [...end.element.querySelectorAll("button")].find(
      (b) => b.textContent === "Another run",
    );
    if (button === undefined) throw new Error("No Another run button");
    button.click();

    expect(playAgain).toHaveBeenCalledTimes(1);
    expect(end.element.textContent).toContain("Start for another run");
    end.dispose();
  });
});

describe("end view look (design section 6)", () => {
  it("sets the title to 96 px Fredoka at weight 700 with the dark title shadow", () => {
    const { end } = makeEnd();
    end.update(ESCAPED, 4, null);

    const title = [...end.element.querySelectorAll<HTMLElement>("div")].find(
      (d) => d.textContent === "Escaped!",
    );
    expect(title?.style.font).toContain("700 96px");
    expect(title?.style.textShadow).toBe("0 6px 0 #221640");
    end.dispose();
  });

  it("draws the gate art on ESCAPED and the Shroud art on CAUGHT", () => {
    const { end } = makeEnd();
    end.update(ESCAPED, 4, null);
    expect(end.element.querySelector('path[d="M536 492 V340 A180 180 0 0 1 896 340 V492 Z"]')).not.toBeNull();
    expect(end.element.querySelector('[stroke-dasharray]')).toBeNull();
    end.dispose();

    const other = makeEnd();
    other.end.update(LOST, 4, null);
    expect(other.end.element.querySelector('path[d="M735,262 Q700,300 705,352"]')).not.toBeNull();
    expect(other.end.element.querySelector('path[d="M536 492 V340 A180 180 0 0 1 896 340 V492 Z"]')).toBeNull();
    other.end.dispose();
  });

  it("builds each ghost from the shared face, with 9 SVG children", () => {
    const { end } = makeEnd();
    end.update(ESCAPED, 4, null);

    const ghosts = [...end.element.querySelectorAll("g")].filter(
      (g) => g.querySelector("path[stroke-linejoin='round']") !== null,
    );
    expect(ghosts.length).toBe(4);
    for (const ghost of ghosts) expect(ghost.children.length).toBe(9);
    end.dispose();
  });
});

describe("end view with the Art_Set (ghost-run-end-art)", () => {
  it("CAUGHT with art: 4 ghost pictures, then the Shroud picture, and no code Shroud or hands", () => {
    const art = fakeArt();
    const { end } = makeEnd();
    end.update(LOST, 4, art);

    const images = [...end.element.querySelectorAll("image")];
    expect(images).toHaveLength(5);
    const ghostHrefs = images.slice(0, 4).map((img) => img.getAttribute("href"));
    expect(ghostHrefs).toEqual(art.ghosts.map((g) => srcOf(g)));
    expect(images[4].getAttribute("href")).toBe(srcOf(art.shroudBody));
    expect(end.element.querySelector('path[stroke-width="16"]')).toBeNull();
    expect(end.element.querySelector(`path[fill="${SHROUD.body}"]`)).toBeNull();
    end.dispose();
  });

  it("ESCAPED with art: 4 ghost pictures and the gate picture, and no code stone", () => {
    const art = fakeArt();
    const { end } = makeEnd();
    end.update(ESCAPED, 4, art);

    const images = [...end.element.querySelectorAll("image")];
    expect(images).toHaveLength(5);
    expect(images[0].getAttribute("href")).toBe(srcOf(art.gate));
    expect(images.slice(1).map((img) => img.getAttribute("href"))).toEqual(
      art.ghosts.map((g) => srcOf(g)),
    );
    expect(end.element.querySelector(`path[fill="${PALETTE.stone}"]`)).toBeNull();
    end.dispose();
  });
});
