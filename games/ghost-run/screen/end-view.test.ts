// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createEndView } from "./end-view.ts";
import type { RoundResult } from "../rules/step.ts";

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

describe("end view title and line", () => {
  it("shows ESCAPED! and its line for an ESCAPED result", () => {
    const { end } = makeEnd();
    end.update(ESCAPED);

    expect(end.element.textContent).toContain("ESCAPED!");
    expect(end.element.textContent).toContain("All four in the pocket. Still tied.");
    expect(end.element.textContent).not.toContain("CAUGHT!");
    end.dispose();
  });

  it("shows CAUGHT! and its line for a LOST result", () => {
    const { end } = makeEnd();
    end.update(LOST);

    expect(end.element.textContent).toContain("CAUGHT!");
    expect(end.element.textContent).toContain("The Shroud got the last ghost.");
    expect(end.element.textContent).not.toContain("ESCAPED!");
    end.dispose();
  });
});

describe("end view stat plates", () => {
  it("shows three plates with the rounded distance, clean waves and snags", () => {
    const { end } = makeEnd();
    end.update(ESCAPED);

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
    end.update(LOST);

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
