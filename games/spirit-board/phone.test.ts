import { describe, expect, it } from "vitest";
import type { Json } from "../../kit/sync/messages.ts";
import type { LinkEvent } from "../../kit/sync/phone-link.ts";
import { FAKE_TELL_CLASS, HEART_PULSE_CLASS, HEART_PULSE_MS } from "./look.ts";
import { HEART_TEXT, ROLE_NAMES, ROLE_SENTENCES, WAITING_TEXT, mountSpiritBoardPhone } from "./phone.ts";
import type { PhoneParts } from "./phone.ts";
import type { Role } from "./rules.ts";

// ---- a small fake DOM, in the style of clients/phone/demo-controller.test.ts ----

class FakeEl {
  tag: string;
  type = "";
  className = "";
  textContent = "";
  style = { cssText: "", display: "" };
  children: FakeEl[] = [];
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...nodes: FakeEl[]): void {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes: FakeEl[]): void {
    this.children = nodes;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  hasClass(name: string): boolean {
    return this.className.split(" ").includes(name);
  }
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

const asEl = (e: FakeEl) => e as unknown as HTMLElement;

function fakeWin() {
  const listeners = new Map<string, Set<unknown>>();
  const vibrations: unknown[] = [];
  const win = {
    navigator: { vibrate: (p: unknown) => vibrations.push(p) },
    addEventListener(t: string, fn: unknown) {
      const set = listeners.get(t) ?? new Set();
      set.add(fn);
      listeners.set(t, set);
    },
    removeEventListener(t: string, fn: unknown) {
      listeners.get(t)?.delete(fn);
    },
  };
  return { win: win as unknown as Window, count: (t: string) => listeners.get(t)?.size ?? 0, vibrations };
}

function setup() {
  const w = fakeWin();
  const doc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;
  const root = new FakeEl("section");
  let handler: ((ev: LinkEvent) => void) | null = null;
  const sent: Json[] = [];
  const timers: { ms: number; fn: () => void; live: boolean }[] = [];
  let signals = 0;
  let taps = 0;
  const parts: PhoneParts = {
    doc,
    win: w.win,
    link: {
      on(fn) {
        handler = fn;
        return () => {
          handler = null;
        };
      },
      setInput: () => {},
      sendEvent(p) {
        sent.push(p);
        return "sent";
      },
    },
    view: asEl(root),
    grants: { tilt: "granted", shake: "granted" },
    feedback: {
      controllerTap: () => {
        taps += 1;
      },
    },
    signal: () => {
      signals += 1;
    },
    now: () => 0,
    setTimer: (ms, fn) => {
      const t = { ms, fn, live: true };
      timers.push(t);
      return () => {
        t.live = false;
      };
    },
  };
  const game = mountSpiritBoardPhone(parts);
  const emit = (ev: LinkEvent) => handler?.(ev);
  return {
    game,
    root,
    w,
    sent,
    timers,
    emit,
    signals: () => signals,
    taps: () => taps,
    joined: () => emit({ e: "joined", room: "ABCD", id: 1, name: "Ann", slot: 0 }),
    priv: (p: Json) => emit({ e: "private", p }),
    status: (status: "connected" | "screen-away" | "reconnecting") => emit({ e: "status", status }),
    firePending: () => {
      for (const t of timers.splice(0)) if (t.live) t.fn();
    },
    // All visible text, without the <style> element.
    text: () =>
      root
        .all()
        .filter((e) => e.tag !== "style")
        .map((e) => (e.children.length === 0 ? e.textContent : ""))
        .filter((s) => s !== ""),
    byClass: (name: string) => root.all().filter((e) => e.hasClass(name)),
    inputs: () => root.all().filter((e) => ["drag-pad", "shake-button", "tap-button"].some((c) => e.hasClass(c))),
  };
}

const roles = (r: Role[], c?: { t: string; f?: 1 }[]): Json => (c === undefined ? { k: "roles", r } : { k: "roles", r, c });

describe("Role_View", () => {
  it("shows one block per held Role in Roles order with name, sentence and part (10.2)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "seer", "medium", "keeper"], [{ t: "top row" }]));
    const blocks = t.byClass("role-block");
    expect(blocks.map((b) => b.children[0]!.textContent)).toEqual(["Guide", "Seer", "Medium", "Keeper"]);
    expect(blocks.map((b) => b.children[1]!.textContent)).toEqual([
      ROLE_SENTENCES.guide,
      ROLE_SENTENCES.seer,
      ROLE_SENTENCES.medium,
      ROLE_SENTENCES.keeper,
    ]);
    expect(blocks[0]!.children[2]!.hasClass("drag-pad")).toBe(true);
    expect(blocks[1]!.children[2]!.hasClass("clue-list")).toBe(true);
    expect(blocks[2]!.children[2]!.hasClass("shake-button")).toBe(true);
    expect(blocks[3]!.children[2]!.hasClass("tap-button")).toBe(true);
    expect(blocks[3]!.children[2]!.textContent).toBe(HEART_TEXT);
  });

  it("holds nothing of a Role that is not listed (10.2)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "keeper"]));
    expect(t.byClass("role-block").map((b) => b.children[0]!.textContent)).toEqual(["Guide", "Keeper"]);
    const page = t.text().join("\n");
    for (const other of ["seer", "medium"] as const) {
      expect(page).not.toContain(ROLE_NAMES[other]);
      expect(page).not.toContain(ROLE_SENTENCES[other]);
    }
    expect(t.byClass("clue-list")).toHaveLength(0);
    expect(t.byClass("shake-button")).toHaveLength(0);
  });

  it("the same Roles twice leave one deviceorientation and one devicemotion listener (10.9, 11.8)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "medium"]));
    expect(t.w.count("deviceorientation")).toBe(1);
    expect(t.w.count("devicemotion")).toBe(1);
    t.priv(roles(["guide", "medium"]));
    t.joined();
    t.priv(roles(["guide", "medium"]));
    expect(t.w.count("deviceorientation")).toBe(1);
    expect(t.w.count("devicemotion")).toBe(1);
    expect(t.byClass("drag-pad")).toHaveLength(1);
    expect(t.byClass("shake-button")).toHaveLength(1);
  });

  it("dispose removes the listeners and the view", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "medium"]));
    t.game.dispose();
    expect(t.w.count("deviceorientation")).toBe(0);
    expect(t.w.count("devicemotion")).toBe(0);
    expect(t.root.children).toHaveLength(0);
  });
});

describe("State_Request", () => {
  it("sends one sync per joined (11.1)", () => {
    const t = setup();
    t.joined();
    expect(t.sent).toEqual([{ k: "sync" }]);
    t.joined();
    expect(t.sent).toEqual([{ k: "sync" }, { k: "sync" }]);
  });

  it("sends one sync after the screen is back, and none for other statuses (11.9)", () => {
    const t = setup();
    t.joined();
    t.sent.length = 0;
    t.status("connected");
    t.status("reconnecting");
    t.status("connected");
    expect(t.sent).toEqual([]);
    t.status("screen-away");
    expect(t.sent).toEqual([]);
    t.status("connected");
    expect(t.sent).toEqual([{ k: "sync" }]);
    t.status("connected");
    expect(t.sent).toEqual([{ k: "sync" }]);
  });
});

describe("cues", () => {
  it("a Medium_Signal calls parts.signal once and never vibrates (10.3)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["medium"]));
    t.priv({ k: "signal" });
    expect(t.signals()).toBe(1);
    expect(t.w.vibrations).toEqual([]);
    expect(t.taps()).toBe(0);
  });

  it("a Beat_Cue adds the pulse class for 250 ms and plays nothing (10.4)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    const heart = t.byClass("heart-button")[0]!;
    expect(heart.hasClass(HEART_PULSE_CLASS)).toBe(false);
    t.priv({ k: "beat" });
    expect(heart.hasClass(HEART_PULSE_CLASS)).toBe(true);
    expect(t.timers.filter((x) => x.live).map((x) => x.ms)).toContain(HEART_PULSE_MS);
    t.firePending();
    expect(heart.hasClass(HEART_PULSE_CLASS)).toBe(false);
    expect(heart.hasClass("heart-button")).toBe(true);
    expect(t.signals()).toBe(0);
    expect(t.taps()).toBe(0);
    expect(t.w.vibrations).toEqual([]);
  });

  it("a signal or beat for a phone without that Role does nothing (10.11)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide"]));
    t.priv({ k: "signal" });
    t.priv({ k: "beat" });
    expect(t.signals()).toBe(0);
  });
});

describe("Clue_Set", () => {
  it("a new Clue_Set replaces the old one and only Fake_Clues flicker (6.4, 10.10)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["seer"], [{ t: "first" }, { t: "second", f: 1 }]));
    const list = () => t.byClass("clue-list")[0]!;
    expect(list().children.map((c) => c.textContent)).toEqual(["first", "second"]);
    expect(list().children.map((c) => c.hasClass(FAKE_TELL_CLASS))).toEqual([false, true]);
    t.priv({ k: "clues", c: [{ t: "<b>x</b>", f: 1 }, { t: "third" }] });
    expect(t.byClass("clue-list")).toHaveLength(1);
    expect(list().children.map((c) => c.textContent)).toEqual(["<b>x</b>", "third"]);
    expect(list().children.map((c) => c.hasClass(FAKE_TELL_CLASS))).toEqual([true, false]);
    expect(list().children.every((c) => c.children.length === 0)).toBe(true);
    expect(t.text().join("\n")).not.toContain("second");
  });

  it("a roles message without the Seer removes the clues, and a later Clue_Set shows nothing (10.2, 10.10)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "seer"], [{ t: "secret one" }, { t: "secret two", f: 1 }]));
    expect(t.text()).toContain("secret one");
    t.priv(roles(["guide", "keeper"], [{ t: "stray" }]));
    const page = () => t.text().join("\n");
    expect(page()).not.toContain("secret");
    expect(page()).not.toContain("stray");
    expect(t.byClass("clue-list")).toHaveLength(0);
    t.priv({ k: "clues", c: [{ t: "late clue" }] });
    expect(page()).not.toContain("late clue");
    expect(t.byClass("clue-list")).toHaveLength(0);
  });
});

describe("other views", () => {
  it("the Waiting_View shows its text and holds no input (10.1, 10.7)", () => {
    const t = setup();
    expect(t.text()).toEqual([WAITING_TEXT]);
    t.joined();
    t.priv(roles(["guide", "medium", "keeper"]));
    t.priv({ k: "phase", ph: "lobby" });
    expect(t.text()).toEqual([WAITING_TEXT]);
    expect(t.inputs()).toHaveLength(0);
    expect(t.w.count("deviceorientation")).toBe(0);
    expect(t.w.count("devicemotion")).toBe(0);
  });

  it("the Watcher_View holds no input, Role name or Clue (10.5)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "seer", "medium"], [{ t: "a clue" }]));
    t.priv({ k: "watch" });
    expect(t.inputs()).toHaveLength(0);
    expect(t.byClass("role-block")).toHaveLength(0);
    expect(t.text().join("\n")).not.toContain("a clue");
    expect(t.w.count("deviceorientation")).toBe(0);
    expect(t.w.count("devicemotion")).toBe(0);
  });

  it("the End_View shows won or lost with the name and holds no input (10.6)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "medium", "keeper"]));
    t.emit({ e: "broadcast", p: { k: "phase", ph: "won", name: "OTTO" } });
    expect(t.text().join(" ")).toMatch(/won/i);
    expect(t.text().join(" ")).toContain("OTTO");
    expect(t.inputs()).toHaveLength(0);
    expect(t.w.count("deviceorientation")).toBe(0);
    expect(t.w.count("devicemotion")).toBe(0);
    t.priv({ k: "phase", ph: "lost", name: "EDITH" });
    expect(t.text().join(" ")).toMatch(/lost/i);
    expect(t.text().join(" ")).toContain("EDITH");
  });
});
