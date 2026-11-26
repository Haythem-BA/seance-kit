import { describe, expect, it } from "vitest";
import { THEME } from "../theme.ts";
import { DIAL_DISC_RADIUS, DIAL_GEOMETRY, DIAL_PLANCHETTE_RADIUS, DIAL_SIZE, JOIN_TITLE_TEXT, LOOK_HINT_TEXT, buildCandle, buildJoinHeader, buildSeatView, guideDial } from "./phone-parts.ts";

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

describe("guideDial colours and widths (4.1)", () => {
  type Paint = { op: "fill" | "stroke"; color: unknown; width: number; r: number | null };

  // Records each fill and stroke with the style in force and the radius of the last arc in its path.
  function recordDial(): Paint[] {
    const paints: Paint[] = [];
    const state = { fillStyle: "" as unknown, strokeStyle: "" as unknown, lineWidth: 1, r: null as number | null };
    const ctx = {
      get fillStyle() {
        return state.fillStyle;
      },
      set fillStyle(v: unknown) {
        state.fillStyle = v;
      },
      get strokeStyle() {
        return state.strokeStyle;
      },
      set strokeStyle(v: unknown) {
        state.strokeStyle = v;
      },
      get lineWidth() {
        return state.lineWidth;
      },
      set lineWidth(v: number) {
        state.lineWidth = v;
      },
      save() {},
      restore() {},
      translate() {},
      clearRect() {},
      beginPath() {
        state.r = null;
      },
      moveTo() {},
      lineTo() {},
      arc(_x: number, _y: number, r: number) {
        state.r = r;
      },
      fill() {
        paints.push({ op: "fill", color: state.fillStyle, width: state.lineWidth, r: state.r });
      },
      stroke() {
        paints.push({ op: "stroke", color: state.strokeStyle, width: state.lineWidth, r: state.r });
      },
    };
    const doc = {
      createElement: () => ({
        className: "",
        width: 0,
        height: 0,
        getContext: () => ctx,
      }),
    } as unknown as Document;
    guideDial(doc); // the first drawing happens in the constructor
    return paints;
  }

  it("keeps the canvas size and the dial geometry", () => {
    expect(DIAL_SIZE).toBe(200);
    expect(DIAL_GEOMETRY).toEqual({ inner: 28, rim: 80 });
    expect(DIAL_DISC_RADIUS).toBe(96);
    expect(DIAL_PLANCHETTE_RADIUS).toBe(14);
  });

  it("draws the wood disc, grain, wood-rim line, ink outline, crosshair and pumpkin planchette in order", () => {
    const c = THEME.colours;
    expect(recordDial()).toEqual([
      { op: "fill", color: c.wood, width: 1, r: 96 },
      { op: "stroke", color: c.woodGrainLine, width: 2, r: 56 },
      { op: "stroke", color: c.woodGrainLine, width: 2, r: 72 },
      { op: "stroke", color: c.boardRim, width: 4, r: 89 },
      { op: "stroke", color: c.ink, width: 4, r: 96 },
      { op: "stroke", color: c.boardRim, width: 1.5, r: null },
      { op: "stroke", color: c.boardRim, width: 1.5, r: 28 },
      { op: "fill", color: c.pumpkin, width: 1.5, r: 14 },
      { op: "stroke", color: c.ink, width: 3, r: 14 },
      { op: "fill", color: c.goldCream, width: 3, r: 3 },
    ]);
  });
});
