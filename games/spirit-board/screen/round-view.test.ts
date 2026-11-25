import { describe, expect, it } from "vitest";
import { createRoundView, PLAY_AGAIN_LABEL, ROUND_TITLE_TEXT } from "./round-view.ts";
import type { RoundData } from "./round-view.ts";
import { sceneLayout } from "./scene-layout.ts";
import { initialFrameState, stepFrame } from "./screen-frame.ts";
import type { FrameInput } from "./screen-frame.ts";
import type { HostView } from "../host/round-host.ts";
import { startRound } from "../rules/rules.ts";
import type { RoundState } from "../rules/rules.ts";

type Listener = () => void;

class FakeEl {
  tag: string;
  className = "";
  textContent = "";
  hidden = false;
  type = "";
  style: Record<string, string> = {};
  children: FakeEl[] = [];
  listeners = new Map<string, Listener[]>();
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...nodes: FakeEl[]): void {
    this.children.push(...nodes);
  }
  addEventListener(type: string, fn: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  /** A press by pointer, or by Enter or Space on a focused native button: both end as a click. */
  click(): void {
    for (const fn of this.listeners.get("click") ?? []) fn();
  }
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

function setup() {
  const doc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;
  let presses = 0;
  const view = createRoundView({ doc, onPlayAgain: () => void (presses += 1) });
  const root = view.root as unknown as FakeEl;
  const find = (cls: string): FakeEl => root.all().find((e) => e.className === cls)!;
  return { view, find, presses: () => presses };
}

const layout = sceneLayout(1280, 720);
const round = (over: Partial<RoundData> = {}): RoundData => ({ status: "", roomCode: "ABCD", playAgain: false, ...over });

describe("Round_Screen DOM (round-view.ts)", () => {
  it("5.2: the corners show \"Spirit Board\" and \"Room \" plus the code, placed from the layout", () => {
    const t = setup();
    t.view.update(round(), layout);
    expect(t.find("corner-title").textContent).toBe(ROUND_TITLE_TEXT);
    expect(t.find("corner-title").textContent).toBe("Spirit Board");
    expect(t.find("corner-room").textContent).toBe("Room ABCD");
    expect(t.find("corner-title").style.left).toBe(`${layout.cornerTitle.x}px`);
    expect(t.find("corner-room").style.top).toBe(`${layout.cornerRoom.y}px`);
    expect(t.find("round-status").style.top).toBe(`${layout.status.y}px`);
  });

  it("3.1: the corners use the Screen_Font, the Corner_Title in ghostWhite, the Corner_Room in moon, the status in ghostDim", () => {
    const t = setup();
    t.view.update(round({ status: "A warning" }), layout);
    expect(t.find("corner-title").style.fontFamily).toBe("var(--f-screen)");
    expect(t.find("corner-title").style.color).toBe("var(--c-ghost-white)");
    expect(t.find("corner-room").style.fontFamily).toBe("var(--f-screen)");
    expect(t.find("corner-room").style.color).toBe("var(--c-moon)");
    expect(t.find("round-status").style.color).toBe("var(--c-ghost-dim)");
  });

  it("5.2, 13.6: the corner and \"Play again\" font sizes equal layout.text", () => {
    const t = setup();
    t.view.update(round(), layout);
    expect(t.find("corner-title").style.fontSize).toBe(`${layout.text.corner}px`);
    expect(t.find("corner-room").style.fontSize).toBe(`${layout.text.corner}px`);
    expect(t.find("play-again").style.fontSize).toBe(`${layout.text.playAgain}px`);
  });

  it("5.2: the placement changes only when the layout object changes", () => {
    const t = setup();
    t.view.update(round(), layout);
    const title = t.find("corner-title");
    title.style.left = "marker";
    t.view.update(round(), layout);
    expect(title.style.left).toBe("marker");
    const bigger = sceneLayout(1920, 1080);
    t.view.update(round(), bigger);
    expect(title.style.left).toBe(`${bigger.cornerTitle.x}px`);
  });

  it("5.8: the status line holds the full text, wraps with no ellipsis and hides when empty", () => {
    const t = setup();
    const long = ["a warning", "another warning", "x".repeat(300)].join(" \u00b7 ");
    t.view.update(round({ status: long }), layout);
    const line = t.find("round-status");
    expect(line.textContent).toBe(long);
    expect(line.hidden).toBe(false);
    expect(line.style.whiteSpace).toBe("normal");
    expect(line.style.overflow).toBe("hidden");
    expect(line.style.textOverflow).toBeUndefined();
    expect(line.style.justifyContent).toBe("flex-end");
    expect(line.style.fontSize).toBe(`${layout.text.status}px`);
    t.view.update(round({ status: "" }), layout);
    expect(line.hidden).toBe(true);
  });

  it("13.6: \"Play again\" is a styled button that works by click and keyboard", () => {
    const t = setup();
    t.view.update(round({ playAgain: true }), layout);
    const b = t.find("play-again");
    expect(b.tag).toBe("button");
    expect(b.type).toBe("button");
    expect(b.textContent).toBe(PLAY_AGAIN_LABEL);
    expect(b.hidden).toBe(false);
    expect(b.style.left).toBe(`${layout.playAgain.x}px`);
    // A native button turns Enter and Space into a click, so the click handler serves both.
    b.click();
    expect(t.presses()).toBe(1);
  });

  it("15.7: after the first press the button is hidden and a second press does nothing until a later Round's end", () => {
    const t = setup();
    t.view.update(round({ playAgain: true }), layout);
    const b = t.find("play-again");
    b.click();
    expect(b.hidden).toBe(true);
    b.click();
    expect(t.presses()).toBe(1);
    // A frame that still says "show" does not arm it again.
    t.view.update(round({ playAgain: true }), layout);
    expect(b.hidden).toBe(true);
    b.click();
    expect(t.presses()).toBe(1);
    // The Lobby, then a later Round's end, show it again.
    t.view.update(null, layout);
    t.view.update(round({ playAgain: true }), layout);
    expect(b.hidden).toBe(false);
    b.click();
    expect(t.presses()).toBe(2);
  });

  it("14.8: \"Play again\" shows in the same frame as the first Lost-look frame", () => {
    const t = setup();
    const s: RoundState = (() => {
      const r = startRound({ humans: [1, 2, 3, 4].map((id) => ({ id, slot: id })), phantoms: [], mode: "share", seed: 1, now: 0 });
      if (!r.ok) throw new Error("no round");
      return r.state;
    })();
    const lostView: HostView = { phase: "lost", waiting: false, joinFailed: false, state: { ...s, phase: "lost", candle: 0 } };
    const playingView: HostView = { phase: "playing", waiting: false, joinFailed: false, state: s };
    const base = { win: { w: 1280, h: 720 }, shell: { status: "", retry: false, room: null, serverFull: false }, phantoms: { live: new Set<number>(), gone: new Set<number>() }, players: [], humans: 1 };
    const frame = (now: number, view: HostView, reports: FrameInput["reports"] = []): FrameInput => ({ ...base, now, view, reports });
    const lostReport = { wrongLock: null, offBeat: 0, missed: 0, offFlash: 0, beat: null, signal: false, cluesChanged: false, ended: "lost" } as const;
    const show = (out: ReturnType<typeof stepFrame>): void => t.view.update(out.dom.round, out.dom.layout);

    let out = stepFrame(initialFrameState(), frame(0, playingView));
    out = stepFrame(out.state, frame(1000, lostView, [lostReport]));
    show(out);
    expect(out.scene.lostText).toBeUndefined(); // the scare is running
    expect(t.find("play-again").hidden).toBe(true);
    out = stepFrame(out.state, frame(3000, lostView));
    show(out);
    expect(out.scene.lostText).toBeDefined();
    expect(t.find("play-again").hidden).toBe(false);
  });
});
