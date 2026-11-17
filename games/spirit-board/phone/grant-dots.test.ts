import { describe, expect, it } from "vitest";
import type { Grant } from "../../../kit/inputs/input-mode.ts";
import { createGrantDots, grantDotLook, grantDotName } from "./grant-dots.ts";
import type { GrantKey, GrantLabel } from "./grant-dots.ts";

class FakeEl {
  tag: string;
  className = "";
  textContent = "";
  attrs = new Map<string, string>();
  children: FakeEl[] = [];
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...nodes: FakeEl[]): void {
    this.children.push(...nodes);
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
}

const GRANTS: Grant[] = ["granted", "denied", "not supported"];
const KEYS: [GrantKey, GrantLabel][] = [
  ["tilt", "Tilt"],
  ["shake", "Shake"],
  ["wakeLock", "Wake lock"],
  ["sound", "Sound"],
];

function setup() {
  const doc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;
  const view = createGrantDots(doc);
  const rows = (view.element as unknown as FakeEl).children;
  return { view, rows };
}

describe("Grant_Dots", () => {
  // Feature: spirit-board-look, Requirement 17.6 (example test)
  it("17.6: the three looks differ in shape or fill", () => {
    const { view, rows } = setup();
    const seen = new Set<string>();
    for (const g of GRANTS) {
      view.set("tilt", g);
      const dot = rows[0]!.children[0]!;
      seen.add(`${dot.className}|${dot.textContent}`);
    }
    expect(new Set(GRANTS.map(grantDotLook)).size).toBe(3);
    expect(seen.size).toBe(3);
  });

  // Feature: spirit-board-look, Requirement 17.11 (example test)
  it("17.11: all 12 accessible names, with the label as visible text", () => {
    const { view, rows } = setup();
    for (const [i, [key, label]] of KEYS.entries()) {
      for (const g of GRANTS) {
        view.set(key, g);
        const [dot, text] = rows[i]!.children;
        expect(dot!.attrs.get("role")).toBe("img");
        expect(dot!.attrs.get("aria-label")).toBe(grantDotName(label, g));
        expect(text!.textContent).toBe(label);
      }
    }
    expect(grantDotName("Wake lock", "denied")).toBe("Wake lock: denied");
  });

  const hidden = (r: FakeEl) => (r as unknown as { hidden: boolean }).hidden;

  // Feature: spirit-board-look, Requirement 17.5 (example test)
  it("17.5: a granted row is hidden; a denied or not supported row shows", () => {
    const { view, rows } = setup();
    view.set("tilt", "granted");
    expect(hidden(rows[0]!)).toBe(true);
    view.set("tilt", "denied");
    expect(hidden(rows[0]!)).toBe(false);
    view.set("tilt", "not supported");
    expect(hidden(rows[0]!)).toBe(false);
  });

  // Feature: spirit-board-look, Requirement 17.5 (example test)
  it("17.5: all four granted gives all-granted; a later change shows the row again", () => {
    const { view, rows } = setup();
    const el = view.element as unknown as FakeEl;
    for (const [key] of KEYS) view.set(key, "granted");
    expect(el.className.split(" ")).toContain("all-granted");
    expect(rows.every(hidden)).toBe(true);
    view.set("sound", "denied");
    expect(el.className.split(" ")).not.toContain("all-granted");
    expect(hidden(rows[3]!)).toBe(false);
    expect(rows[3]!.children[0]!.attrs.get("aria-label")).toBe("Sound: denied");
  });

  // Feature: spirit-board-look, Requirement 17.7 (example test)
  it("17.7: accessible names are unchanged for hidden rows", () => {
    const { view, rows } = setup();
    view.set("shake", "granted");
    expect(rows[1]!.children[0]!.attrs.get("aria-label")).toBe("Shake: granted");
    expect(rows[1]!.children[1]!.textContent).toBe("Shake");
  });

  // Feature: spirit-board-look, Requirement 17.7 (example test)
  it("17.7: set changes only one dot", () => {
    const { view, rows } = setup();
    for (const [key] of KEYS) view.set(key, "granted");
    const snap = () => rows.map((r) => `${r.children[0]!.className}|${r.children[0]!.attrs.get("aria-label")}`);
    const before = snap();
    view.set("wakeLock", "denied");
    const after = snap();
    expect(after[2]).not.toBe(before[2]);
    expect([after[0], after[1], after[3]]).toEqual([before[0], before[1], before[3]]);
  });
});
