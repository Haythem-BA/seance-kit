// @vitest-environment happy-dom
// Example tests of the Settings_Sheet (Requirements 6.1 to 6.5). The sheet is mounted in happy-dom,
// the DOM the other phone tests use, and its handlers are recorded.
import { afterEach, describe, expect, it } from "vitest";
import type { SpeedSetting } from "../../../kit/inputs/point.ts";
import { createSettingsSheet } from "./settings-sheet.ts";
import type { SettingsSheet } from "./settings-sheet.ts";

type Recorded = { speeds: SpeedSetting[]; sizes: number[]; opened: boolean[] };

// Builds the sheet with recording handlers. The Brush down flag is kept the way phone.ts keeps it:
// opening the sheet sets it to 0.
function setup(): { sheet: SettingsSheet; rec: Recorded; down: { value: boolean } } {
  const rec: Recorded = { speeds: [], sizes: [], opened: [] };
  const down = { value: true };
  const sheet = createSettingsSheet(document, {
    onSpeed: (s) => rec.speeds.push(s),
    onSize: (size) => rec.sizes.push(size),
    onOpenChange: (open) => {
      rec.opened.push(open);
      if (open) down.value = false;
    },
  });
  document.body.replaceChildren(sheet.element);
  sheet.show({ speed: "normal", size: 1, colour: "#f08a24" });
  return { sheet, rec, down };
}

function option(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll<HTMLButtonElement>(".hc-sheet-option")].find(
    (b) => b.textContent === label,
  );
  if (found === undefined) throw new Error(`no option ${label}`);
  return found;
}

function done(): HTMLButtonElement {
  const el = document.querySelector<HTMLButtonElement>(".hc-sheet-done");
  if (el === null) throw new Error("no Done button");
  return el;
}

function summary(): string {
  return document.querySelector(".hc-sheet-summary")?.textContent ?? "";
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("Settings_Sheet", () => {
  it("is a role=dialog (6.5)", () => {
    setup();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Your brush");
  });

  it("marks Normal and Medium at the start (6.1, 6.2, 6.3)", () => {
    setup();
    expect(option("Normal").getAttribute("aria-pressed")).toBe("true");
    expect(option("Medium").getAttribute("aria-pressed")).toBe("true");
    expect(option("Slow").getAttribute("aria-pressed")).toBe("false");
    expect(option("Fast").getAttribute("aria-pressed")).toBe("false");
    expect(option("Small").getAttribute("aria-pressed")).toBe("false");
    expect(option("Big").getAttribute("aria-pressed")).toBe("false");
  });

  it("calls setSpeed with fast and marks Fast (6.2)", () => {
    const { rec } = setup();
    option("Fast").click();
    expect(rec.speeds).toEqual(["fast"]);
    expect(option("Fast").getAttribute("aria-pressed")).toBe("true");
    expect(option("Normal").getAttribute("aria-pressed")).toBe("false");
  });

  it("sends size 2 for Big (6.3)", () => {
    const { rec } = setup();
    option("Big").click();
    expect(rec.sizes).toEqual([2]);
    expect(option("Big").getAttribute("aria-pressed")).toBe("true");
    expect(option("Medium").getAttribute("aria-pressed")).toBe("false");
  });

  it("updates the summary text after a change (6.1)", () => {
    setup();
    expect(summary()).toBe("Medium brush · Normal speed");
    option("Big").click();
    option("Fast").click();
    expect(summary()).toBe("Big brush · Fast speed");
  });

  it("closes on Done (6.4)", () => {
    const { sheet, rec } = setup();
    expect(sheet.open).toBe(true);
    done().click();
    expect(sheet.open).toBe(false);
    expect(document.querySelector<HTMLElement>(".hc-sheet-dim")?.hidden).toBe(true);
    expect(rec.opened).toEqual([true, false]);
  });

  it("makes down 0 while open (6.4)", () => {
    const { sheet, down, rec } = setup();
    expect(sheet.open).toBe(true);
    expect(rec.opened).toEqual([true]);
    expect(down.value).toBe(false);
  });
});
