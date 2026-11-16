import { describe, expect, it } from "vitest";
import { JOIN_TITLE_TEXT, buildJoinHeader } from "./phone-parts.ts";

class FakeEl {
  tag: string;
  className = "";
  textContent = "";
  children: FakeEl[] = [];
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...nodes: FakeEl[]): void {
    this.children.push(...nodes);
  }
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}
const fakeDoc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;

describe("buildJoinHeader (17.4)", () => {
  it("holds the candle with its flame layers, then the title set with textContent", () => {
    const header = buildJoinHeader(fakeDoc) as unknown as FakeEl;
    const [candle, title] = header.children;
    expect(candle?.className).toBe("join-candle");
    const classes = candle?.children.map((c) => c.className) ?? [];
    expect(classes.filter((c) => c.includes("join-flame"))).toHaveLength(3);
    expect(classes).toContain("join-glow");
    expect(title?.tag).toBe("h1");
    expect(title?.textContent).toBe("Spirit Board");
    expect(JOIN_TITLE_TEXT).toBe("Spirit Board");
  });
});
