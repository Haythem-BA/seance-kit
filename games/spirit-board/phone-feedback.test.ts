// Spirit Board phone feedback through the shell's moments (Requirements 4.1, 4.2, 4.3, 5.4).
import { describe, expect, it } from "vitest";
import type { Feedback } from "../../kit/outputs/feedback.ts";
import { HAPPY_BUZZ_PATTERN, SCARE_BUZZ_PATTERN } from "../../kit/outputs/feedback-sounds.ts";
import type { BuzzPattern, SoundName } from "../../kit/outputs/feedback-sounds.ts";
import type { AudioOut } from "../../kit/outputs/audio.ts";
import type { ClipName, Clips } from "../../kit/outputs/clips.ts";
import type { Json } from "../../kit/sync/messages.ts";
import type { LinkEvent } from "../../kit/sync/phone-link.ts";
import { nextPhoneView } from "./phone/phone-view.ts";
import { mountSpiritBoardPhone } from "./phone.ts";
import type { PhoneParts } from "./phone.ts";
import type { Role } from "./rules/rules.ts";

// A minimal DOM: enough for the Role_Views these tests show.
class FakeEl {
  tag: string;
  className = "";
  textContent = "";
  style = { cssText: "", display: "", transform: "" };
  children: FakeEl[] = [];
  listeners = new Map<string, Set<() => void>>();
  constructor(tag: string) {
    this.tag = tag;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  attrs = new Map<string, string>();
  append(...nodes: FakeEl[]): void {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes: FakeEl[]): void {
    this.children = nodes;
  }
  addEventListener(t: string, fn: () => void): void {
    const set = this.listeners.get(t) ?? new Set();
    set.add(fn);
    this.listeners.set(t, set);
  }
  removeEventListener(t: string, fn: () => void): void {
    this.listeners.get(t)?.delete(fn);
  }
  hasClass(name: string): boolean {
    return this.className.split(" ").includes(name);
  }
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

const roles = (r: Role[]): Json => ({ k: "roles", r });
const won: Json = { k: "phase", ph: "won", name: "OTTO" };
const lost: Json = { k: "phase", ph: "lost", name: "EDITH" };

function mount(over: { moments?: Feedback } = {}) {
  const buzzes: BuzzPattern[] = [];
  const sounds: SoundName[] = [];
  const moments: Feedback = over.moments ?? {
    buzz: (p) => {
      buzzes.push(p);
    },
    sound: (name) => {
      sounds.push(name);
    },
  };
  const win = {
    navigator: { vibrate: () => true },
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as Window;
  const doc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;
  const root = new FakeEl("section");
  let handler: ((ev: LinkEvent) => void) | null = null;
  const silentAudio = { isRunning: () => false, play: () => {} };
  const parts: PhoneParts = {
    doc,
    win,
    link: {
      get player() {
        return { room: "ABCD", id: 1, name: "Ann", slot: 1 };
      },
      on(fn) {
        handler = fn;
        return () => {
          handler = null;
        };
      },
      setInput: () => {},
      sendEvent: () => "sent",
    },
    view: root as unknown as HTMLElement,
    grants: { tilt: "granted", shake: "granted" },
    feedback: { controllerTap: () => {} },
    moments,
    audio: silentAudio as unknown as AudioOut,
    clips: { play: () => false },
    onFlash: () => () => {},
    signal: () => {},
    now: () => 0,
    frame: () => () => {},
    setTimer: () => () => {},
  };
  const game = mountSpiritBoardPhone(parts);
  const emit = (ev: LinkEvent) => handler?.(ev);
  return {
    game,
    buzzes,
    sounds,
    joined: () => emit({ e: "joined", room: "ABCD", id: 1, name: "Ann", slot: 1 }),
    priv: (p: Json) => emit({ e: "private", p }),
    broadcast: (p: Json) => emit({ e: "broadcast", p }),
    byClass: (name: string) => root.all().filter((e) => e.hasClass(name)),
  };
}

describe("win moment (4.1)", () => {
  it("ph won sets win in the step", () => {
    const step = nextPhoneView({ v: "roles", roles: ["keeper"], seer: null }, { e: "broadcast", p: won });
    expect(step.win).toBe(true);
    const lostStep = nextPhoneView({ v: "roles", roles: ["keeper"], seer: null }, { e: "broadcast", p: lost });
    expect(lostStep.win).toBe(false);
  });

  it("ph won plays the chime and the happy buzz", () => {
    const t = mount();
    t.joined();
    t.priv(roles(["keeper"]));
    t.broadcast(won);
    expect(t.sounds).toEqual(["chime"]);
    expect(t.buzzes).toEqual([HAPPY_BUZZ_PATTERN]);
  });
});

describe("Lost moment (4.2)", () => {
  it("ph lost on a Role_View calls buzz of the Scare_Buzz pattern once and no sound", () => {
    const t = mount();
    t.joined();
    t.priv(roles(["keeper"]));
    t.broadcast(lost);
    expect(t.buzzes).toEqual([SCARE_BUZZ_PATTERN]);
    expect(t.sounds).toEqual([]);
  });

  it("ph lost on the Watcher_View calls buzz of the Scare_Buzz pattern once and no sound", () => {
    const t = mount();
    t.joined();
    t.priv(roles(["seer"]));
    t.priv({ k: "watch" });
    t.broadcast(lost);
    expect(t.buzzes).toEqual([SCARE_BUZZ_PATTERN]);
    expect(t.sounds).toEqual([]);
  });
});

describe("no-buzz cues (4.3)", () => {
  it("wrong, beat, signal and intensity make no buzz call", () => {
    const t = mount();
    t.joined();
    t.priv(roles(["seer", "keeper", "medium"]));
    t.broadcast({ k: "wrong" });
    t.priv({ k: "beat" });
    t.priv({ k: "signal" });
    t.priv({ k: "intensity", i: 10 });
    expect(t.buzzes).toEqual([]);
  });
});
