import { describe, expect, it } from "vitest";
import { createSoundStatus } from "../../kit/outputs/sound-status.ts";
import { createDemoController, delayText } from "./demo-controller.ts";
import type { DemoControllerDeps } from "./demo-controller.ts";

type FakeEl = {
  tag: string;
  type: string;
  className: string;
  textContent: string;
  style: { cssText: string; display: string };
  children: FakeEl[];
  append(...nodes: FakeEl[]): void;
  replaceChildren(...nodes: FakeEl[]): void;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
  setAttribute(name: string, value: string): void;
};

function fakeDoc() {
  const createElement = (tag: string): FakeEl => {
    const el: FakeEl = {
      tag,
      type: "",
      className: "",
      textContent: "",
      style: { cssText: "", display: "" },
      children: [],
      append(...nodes) {
        el.children.push(...nodes);
      },
      replaceChildren(...nodes) {
        el.children = nodes;
      },
      addEventListener() {},
      removeEventListener() {},
      setAttribute() {},
    };
    return el;
  };
  return { createElement } as unknown as Document;
}

function fakeWin() {
  const listeners = new Map<string, Set<unknown>>();
  const win = {
    addEventListener(t: string, fn: unknown) {
      const set = listeners.get(t) ?? new Set();
      set.add(fn);
      listeners.set(t, set);
    },
    removeEventListener(t: string, fn: unknown) {
      listeners.get(t)?.delete(fn);
    },
  };
  return { win: win as unknown as Window, count: (t: string) => listeners.get(t)?.size ?? 0 };
}

function find(el: FakeEl, className: string): FakeEl {
  if (el.className.split(" ").includes(className)) return el;
  for (const c of el.children) {
    const hit = findOrNull(c, className);
    if (hit) return hit;
  }
  throw new Error(`no element with class ${className}`);
}
function findOrNull(el: FakeEl, className: string): FakeEl | null {
  try {
    return find(el, className);
  } catch {
    return null;
  }
}

function setup(over: Partial<DemoControllerDeps> = {}, w = fakeWin()) {
  const soundStatus = createSoundStatus("granted");
  const controller = createDemoController({
    doc: fakeDoc(),
    win: w.win,
    player: { name: "Ann", slot: 0 },
    grants: { tilt: "granted", shake: "granted" },
    now: () => 0,
    setTimer: () => () => {},
    link: { setInput: () => {}, sendEvent: () => "sent" },
    feedback: { controllerTap: () => {} },
    soundStatus,
    ...over,
  });
  const root = controller.element as unknown as FakeEl;
  return { controller, root, soundStatus, w, vote: () => find(root, "vote-input") };
}

const open = (id: number, ...ch: string[]) => ({ k: "vote-open", id, ch });

describe("delayText", () => {
  it("formats the delay sample", () => {
    expect(delayText(null)).toBe("Delay: –");
    expect(delayText(18.4)).toBe("Delay: 18 ms");
  });
});

describe("createDemoController view", () => {
  it("shows the player line, the delay line and the Sound_Status line in one column", () => {
    const t = setup();
    expect(t.root.children[0]!.textContent).toBe("Ann \u2014 slot 1");
    expect(find(t.root, "demo-delay").textContent).toBe("Delay: –");
    expect(find(t.root, "demo-sound").textContent).toBe("Sound: granted");
    expect(find(t.root, "tap-button").textContent).toBe("Heartbeat");
    expect(t.vote().children).toHaveLength(0);
  });

  it("showDelay updates the delay line", () => {
    const t = setup();
    t.controller.showDelay(18.4);
    expect(find(t.root, "demo-delay").textContent).toBe("Delay: 18 ms");
    t.controller.showDelay(null);
    expect(find(t.root, "demo-delay").textContent).toBe("Delay: –");
  });

  it("the Sound_Status line follows onChange", () => {
    const t = setup();
    t.soundStatus.apply({ k: "signal-not-running" });
    expect(find(t.root, "demo-sound").textContent).toBe("Sound: denied");
    t.soundStatus.apply({ k: "resume-settled", running: true });
    expect(find(t.root, "demo-sound").textContent).toBe("Sound: granted");
  });

  it("dispose() stops following the Sound_Status", () => {
    const t = setup();
    t.controller.dispose();
    t.soundStatus.apply({ k: "signal-not-running" });
    expect(find(t.root, "demo-sound").textContent).toBe("Sound: granted");
  });
});

describe("command", () => {
  it("a rejected payload changes nothing", () => {
    const t = setup();
    t.controller.command("broadcast", open(1, "a", "b"));
    expect(t.controller.command("broadcast", { k: "vote-open", id: -1, ch: ["x"] })).toBe("ignored");
    expect(t.controller.command("private", { k: "vote-close", id: 1, extra: 1 })).toBe("ignored");
    expect(t.controller.command("private", null)).toBe("ignored");
    expect(t.controller.command("private", { k: "nope" })).toBe("ignored");
    expect(t.vote().children.map((b) => b.textContent)).toEqual(["a", "b"]);
  });

  it("a broadcast signal is ignored and a private signal is returned", () => {
    const t = setup();
    expect(t.controller.command("broadcast", { k: "signal" })).toBe("ignored");
    expect(t.controller.command("private", { k: "signal" })).toBe("signal");
  });

  it.each(["private", "broadcast"] as const)("vote commands reach the Vote_Input from %s", (where) => {
    const t = setup();
    expect(t.controller.command(where, open(4, "Ann", "Bob"))).toBe("handled");
    expect(t.vote().children.map((b) => b.textContent)).toEqual(["Ann", "Bob"]);
    expect(t.controller.command(where, { k: "vote-close", id: 4 })).toBe("handled");
    expect(t.vote().children).toHaveLength(0);
  });
});

describe("dispose", () => {
  it("removes the deviceorientation and devicemotion listeners", () => {
    const t = setup();
    expect(t.w.count("deviceorientation")).toBe(1);
    expect(t.w.count("devicemotion")).toBe(1);
    t.controller.dispose();
    expect(t.w.count("deviceorientation")).toBe(0);
    expect(t.w.count("devicemotion")).toBe(0);
    t.controller.dispose(); // idempotent
  });

  it("two controllers in a row leave at most one listener of each kind", () => {
    const w = fakeWin();
    const first = setup({}, w);
    first.controller.dispose();
    const second = setup({}, w);
    expect(w.count("deviceorientation")).toBe(1);
    expect(w.count("devicemotion")).toBe(1);
    second.controller.dispose();
    expect(w.count("deviceorientation")).toBe(0);
    expect(w.count("devicemotion")).toBe(0);
  });
});
