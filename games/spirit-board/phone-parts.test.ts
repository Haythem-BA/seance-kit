import { describe, expect, it } from "vitest";
import { JOIN_TITLE_TEXT, LOOK_HINT_TEXT, buildCandle, buildJoinHeader, buildSeatView } from "./phone-parts.ts";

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

describe("buildCandle and buildSeatView (17.16, 17.8)", () => {
  it("out has no flame part and one smoke part", () => {
    const candle = buildCandle(fakeDoc, "out") as unknown as FakeEl;
    const classes = candle.children.map((c) => c.className);
    expect(candle.className).toBe("join-candle out");
    expect(classes.filter((c) => c.includes("join-flame"))).toHaveLength(0);
    expect(classes.filter((c) => c === "join-smoke")).toHaveLength(1);
  });

  it("cold has the class cold", () => {
    const candle = buildCandle(fakeDoc, "cold") as unknown as FakeEl;
    expect(candle.className).toBe("join-candle cold");
    expect(candle.children.some((c) => c.className === "join-smoke")).toBe(false);
  });

  it("the seat view holds the candle, the name with the seat, the hint and the message", () => {
    const view = buildSeatView(fakeDoc, { look: "lit", name: "Ada", slot: 3, message: "Waiting", messageClass: "waiting-view" }) as unknown as FakeEl;
    expect(view.className).toBe("seat-view");
    const [candle, name, hint, message] = view.children;
    expect(candle?.className).toBe("join-candle");
    expect(name?.className).toBe("seat-view-name");
    expect(name?.textContent).toContain("Ada");
    expect(name?.textContent).toContain("Seat 3");
    expect(hint?.textContent).toBe(LOOK_HINT_TEXT);
    expect(LOOK_HINT_TEXT).toBe("Look at the screen");
    expect(message?.className).toBe("waiting-view");
    expect(message?.textContent).toBe("Waiting");
  });
});
