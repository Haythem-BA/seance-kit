import { describe, expect, it } from "vitest";
import type { Grant } from "../../kit/inputs/input-mode.ts";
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
