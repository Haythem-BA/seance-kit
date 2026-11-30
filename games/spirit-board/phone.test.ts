import { describe, expect, it } from "vitest";
import type { Json } from "../../kit/sync/messages.ts";
import type { LinkEvent } from "../../kit/sync/phone-link.ts";
import type { AudioOut } from "../../kit/outputs/audio.ts";
import type { ClipName, Clips } from "../../kit/outputs/clips.ts";
import { createSignalOutput } from "../../kit/outputs/signal-output.ts";
import { createSoundStatus } from "../../kit/outputs/sound-status.ts";
import type { SoundStatus } from "../../kit/outputs/sound-status.ts";
import type { LoopSpec, SoundSpec } from "../../kit/outputs/sounds.ts";
import { TAP_HAPTIC_MS, createTapHaptic } from "../../kit/outputs/haptic.ts";
import { createTapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import { createFeedback } from "../../kit/outputs/feedback.ts";
import type { Feedback } from "../../kit/outputs/feedback.ts";
import { HAPPY_BUZZ_PATTERN, SCARE_BUZZ_PATTERN } from "../../kit/outputs/feedback-sounds.ts";
import type { BuzzPattern, SoundName } from "../../kit/outputs/feedback-sounds.ts";
import { blend } from "./look/blend.ts";
import { CLUE_BLINK_MS, JUMP_SCARE_MS } from "./constants.ts";
import { FAKE_TELL_FLICK_MS, HEART_BUTTON_SHOWN_MS, RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, SOUND_RAMP_MS } from "./look/motion.ts";
import { dialPlace } from "./phone/guide-dial.ts";
import { DIAL_GEOMETRY, DIAL_PLANCHETTE_RADIUS, LOOK_HINT_TEXT } from "./phone/phone-parts.ts";
import { CHIME, RUMBLE, STING, THUMP, WHISPER } from "./phone/phone-sounds.ts";
import { CLUE_BLINK_CLASS, PHONE_CSS, FAKE_TELL_CLASS, HEART_BUTTON_GLOW_CLASS, HEART_BUTTON_PULSE_CLASS } from "./look/look.ts";
import { HEART_TEXT, ROLE_NAMES, ROLE_SENTENCES, WAITING_TEXT, installPhoneLook, mountSpiritBoardPhone } from "./phone.ts";
import type { PhoneParts } from "./phone.ts";
import type { Role } from "./rules/rules.ts";

// ---- a small fake DOM, in the style of clients/phone/demo-controller.test.ts ----

class FakeEl {
  tag: string;
  type = "";
  className = "";
  textContent = "";
  style = { cssText: "", display: "", transform: "" };
  children: FakeEl[] = [];
  attrs = new Map<string, string>();
  constructor(tag: string) {
    this.tag = tag;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  append(...nodes: FakeEl[]): void {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes: FakeEl[]): void {
    this.children = nodes;
  }
  listeners = new Map<string, Set<() => void>>();
  addEventListener(t: string, fn: () => void): void {
    const set = this.listeners.get(t) ?? new Set();
    set.add(fn);
    this.listeners.set(t, set);
  }
  removeEventListener(t: string, fn: () => void): void {
    this.listeners.get(t)?.delete(fn);
  }
  fire(t: string): void {
    for (const fn of [...(this.listeners.get(t) ?? [])]) fn();
  }
  hasClass(name: string): boolean {
    return this.className.split(" ").includes(name);
  }
  // A canvas context that logs every call: [method, args].
  calls: [string, unknown[]][] = [];
  width = 0;
  height = 0;
  getContext(): unknown {
    const target: Record<string, unknown> = {};
    return new Proxy(target, {
      get: (t, p) => (p in t ? t[p as string] : (...a: unknown[]) => void this.calls.push([String(p), a])),
    });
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
  return {
    win: win as unknown as Window,
    count: (t: string) => listeners.get(t)?.size ?? 0,
    vibrations,
    fire: (t: string, ev: unknown) => {
      for (const fn of [...(listeners.get(t) ?? [])]) (fn as (e: unknown) => void)(ev);
    },
  };
}

function setup(
  tiltGrant: PhoneParts["grants"]["tilt"] = "granted",
  shakeGrant: PhoneParts["grants"]["shake"] = "granted",
  over: {
    audio?: AudioOut;
    feedback?: TapFeedback;
    moments?: Feedback;
    signal?: (sound?: SoundSpec) => void;
    soundStatus?: Pick<SoundStatus, "get">;
    clips?: Pick<Clips, "play">;
  } = {},
) {
  const flashFns = new Set<(lit: boolean) => void>();
  const w = fakeWin();
  // The shell's moments, recorded: every buzz pattern and sound name the game asks for.
  const momentsLog = { buzzes: [] as BuzzPattern[], sounds: [] as SoundName[] };
  const moments: Feedback = over.moments ?? {
    buzz: (p) => {
      momentsLog.buzzes.push(p);
    },
    sound: (name) => {
      momentsLog.sounds.push(name);
    },
  };
  const doc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;
  const root = new FakeEl("section");
  let handler: ((ev: LinkEvent) => void) | null = null;
  let player: { room: string; id: number; name: string; slot: number } | null = null;
  const sent: Json[] = [];
  const clipPlays: ClipName[] = [];
  const setInputs: unknown[] = [];
  const timers: { ms: number; fn: () => void; live: boolean }[] = [];
  let signals = 0;
  let taps = 0;
  const frames: { fn: () => void; live: boolean }[] = [];
  const clock = { t: 0 };
  const parts: PhoneParts = {
    doc,
    win: w.win,
    link: {
      get player() {
        return player;
      },
      on(fn) {
        handler = fn;
        return () => {
          handler = null;
        };
      },
      setInput: (v) => {
        setInputs.push(v);
      },
      sendEvent(p) {
        sent.push(p);
        return "sent";
      },
    },
    view: asEl(root),
    grants: { tilt: tiltGrant, shake: shakeGrant },
    feedback: over.feedback ?? {
      controllerTap: () => {
        taps += 1;
      },
    },
    moments,
    signal: over.signal ?? (() => {
      signals += 1;
    }),
    audio: over.audio ?? ({} as PhoneParts["audio"]),
    clips:
      over.clips ??
      {
        play: (name: ClipName) => {
          clipPlays.push(name);
          return true;
        },
      },
    soundStatus: over.soundStatus,
    onFlash: (fn) => {
      flashFns.add(fn);
      return () => {
        flashFns.delete(fn);
      };
    },
    now: () => clock.t,
    frame: (fn) => {
      const f = { fn, live: true };
      frames.push(f);
      return () => {
        f.live = false;
      };
    },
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
    moments: momentsLog,
    clipPlays,
    signals: () => signals,
    taps: () => taps,
    // Runs the frame callbacks that are waiting now; the ones they schedule wait for the next call.
    setNow: (ms: number) => {
      clock.t = ms;
    },
    runFrame: () => {
      for (const f of frames.splice(0)) if (f.live) f.fn();
    },
    orient: (gamma: number, beta: number) => w.fire("deviceorientation", { gamma, beta }),
    joined: () => {
      player = { room: "ABCD", id: 1, name: "Ann", slot: 1 };
      emit({ e: "joined", room: "ABCD", id: 1, name: "Ann", slot: 1 });
    },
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
    setInputs,
    flash: (lit: boolean) => {
      for (const fn of [...flashFns]) fn(lit);
    },
    byClass: (name: string) => root.all().filter((e) => e.hasClass(name)),
    inputs: () => root.all().filter((e) => ["drag-pad", "shake-button", "tap-button"].some((c) => e.hasClass(c))),
  };
}

const roles = (r: Role[], c?: { t: string; f?: 1 }[]): Json => (c === undefined ? { k: "roles", r } : { k: "roles", r, c, n: 1, m: 5 });

describe("Spirit_Glass", () => {
  const glass = (t: ReturnType<typeof setup>) => t.byClass("spirit-glass")[0]!;
  const lit = (t: ReturnType<typeof setup>) => glass(t).hasClass("lit");

  it("18.10: the glass shows unlit with no Flash", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["medium", "keeper"]));
    expect(t.byClass("spirit-glass")).toHaveLength(1);
    expect(glass(t).tag).toBe("div");
    expect(lit(t)).toBe(false);
  });

  it("18.11: it lights with the Flash and goes dark when the Flash ends", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["medium", "keeper"]));
    t.flash(true);
    expect(lit(t)).toBe(true);
    t.flash(false);
    expect(lit(t)).toBe(false);
  });

  it("18.16: a shake leaves the glass unchanged", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["medium"]));
    const before = glass(t).className;
    t.w.fire("devicemotion", { accelerationIncludingGravity: { x: 30, y: 30, z: 30 } });
    expect(t.sent).toContainEqual({ k: "shake" });
    expect(glass(t).className).toBe(before);
    t.flash(true);
    const litClass = glass(t).className;
    t.setNow(5000);
    t.w.fire("devicemotion", { accelerationIncludingGravity: { x: 30, y: 30, z: 30 } });
    expect(glass(t).className).toBe(litClass);
  });

  it("18.16, 18.12: a Shake_Button press leaves the glass unchanged, and the button shows with the glass", () => {
    const t = setup("granted", "denied");
    t.joined();
    t.priv(roles(["medium"]));
    const button = t.byClass("shake-button")[0]!;
    expect(button.style.display).toBe("block");
    const block = t.byClass("role")[0]!;
    expect(block.children).toContain(glass(t));
    expect(block.children).toContain(button);
    const before = glass(t).className;
    button.fire("click");
    expect(t.sent.length).toBeGreaterThan(0);
    expect(glass(t).className).toBe(before);
    expect(lit(t)).toBe(false);
    t.flash(true);
    button.fire("click");
    expect(lit(t)).toBe(true);
  });
});

describe("Role_View", () => {
  it("18.1: each held Role has a section.role with a Role_Header followed directly by its part, in Roles order", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "seer", "medium", "keeper"], [{ t: "top row" }]));
    const blocks = t.byClass("role");
    expect(blocks.every((b) => b.tag === "section")).toBe(true);
    for (const b of blocks) {
      expect(b.children.slice(0, 4).map((c) => [c.tag, c.className])).toEqual([
        ["p", "role-label"],
        ["h2", "role-name"],
        ["div", "role-divider"],
        ["p", "role-instruction"],
      ]);
      expect(b.children[0]!.textContent).toBe("Your role");
    }
    expect(blocks.map((b) => b.children[1]!.textContent)).toEqual(["Guide", "Seer", "Medium", "Keeper"]);
    expect(blocks.map((b) => b.children[3]!.textContent)).toEqual([
      ROLE_SENTENCES.guide,
      ROLE_SENTENCES.seer,
      ROLE_SENTENCES.medium,
      ROLE_SENTENCES.keeper,
    ]);
    expect(blocks[0]!.children[4]!.hasClass("drag-pad")).toBe(true);
    expect(blocks[1]!.children[4]!.hasClass("letter-line")).toBe(true);
    expect(blocks[1]!.children[5]!.hasClass("clue-list")).toBe(true);
    expect(blocks[2]!.children[4]!.hasClass("spirit-glass")).toBe(true);
    expect(blocks[2]!.children[5]!.hasClass("shake-button")).toBe(true);
    expect(blocks[3]!.children[4]!.hasClass("tap-button")).toBe(true);
    expect(blocks[3]!.children[4]!.textContent).toBe(HEART_TEXT);
  });

  it("18.1: a Guide and Seer phone shows two Role_Headers in order and nothing of the other Roles", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "seer"], [{ t: "top row" }]));
    expect(t.byClass("role-name").map((h) => h.textContent)).toEqual(["Guide", "Seer"]);
    expect(t.byClass("role-label")).toHaveLength(2);
    expect(t.byClass("role-divider")).toHaveLength(2);
    expect(t.byClass("role-instruction").map((h) => h.textContent)).toEqual([ROLE_SENTENCES.guide, ROLE_SENTENCES.seer]);
    const page = t.text().join("\n");
    for (const other of ["medium", "keeper"] as const) {
      expect(page).not.toContain(ROLE_NAMES[other]);
      expect(page).not.toContain(ROLE_SENTENCES[other]);
    }
    expect(t.byClass("shake-button")).toHaveLength(0);
    expect(t.byClass("heart-button")).toHaveLength(0);
  });

  it("18.1: holds nothing of a Role that is not listed (10.2)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "keeper"]));
    expect(t.byClass("role-name").map((b) => b.textContent)).toEqual(["Guide", "Keeper"]);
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

  it("18.14: a Beat_Cue adds the pulse and pulse-glow classes for 500 ms and plays nothing", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    const heart = t.byClass("heart-button")[0]!;
    expect(heart.attrs.get("aria-label")).toBe("Heartbeat");
    expect(heart.hasClass(HEART_BUTTON_PULSE_CLASS)).toBe(false);
    expect(heart.hasClass(HEART_BUTTON_GLOW_CLASS)).toBe(false);
    t.priv({ k: "beat" });
    expect(heart.hasClass(HEART_BUTTON_PULSE_CLASS)).toBe(true);
    expect(heart.hasClass(HEART_BUTTON_GLOW_CLASS)).toBe(true);
    expect(HEART_BUTTON_SHOWN_MS).toBe(500);
    expect(t.timers.filter((x) => x.live).map((x) => x.ms)).toContain(500);
    t.firePending();
    expect(heart.hasClass(HEART_BUTTON_PULSE_CLASS)).toBe(false);
    expect(heart.hasClass(HEART_BUTTON_GLOW_CLASS)).toBe(false);
    expect(heart.hasClass("heart-button")).toBe(true);
    expect(t.signals()).toBe(0);
    expect(t.taps()).toBe(0);
    expect(t.w.vibrations).toEqual([]);
  });

  it("4.12, 4.9: Beat_Cues at 0, 520 and 900 ms start pulses at 0 and 520 only", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    const heart = t.byClass("heart-button")[0]!;
    const starts: number[] = [];
    const beatAt = (ms: number) => {
      t.setNow(ms);
      const was = heart.hasClass(HEART_BUTTON_PULSE_CLASS);
      t.priv({ k: "beat" });
      if (!was && heart.hasClass(HEART_BUTTON_PULSE_CLASS)) starts.push(ms);
    };
    beatAt(0);
    t.firePending(); // the 500 ms timer ends the first pulse
    beatAt(520);
    beatAt(900); // the pulse shows: only the timer is re-armed
    expect(heart.hasClass(HEART_BUTTON_PULSE_CLASS)).toBe(true);
    expect(heart.hasClass(HEART_BUTTON_GLOW_CLASS)).toBe(true);
    expect(starts).toEqual([0, 520]);
    expect(t.timers.filter((x) => x.live)).toHaveLength(1);
  });

  it("18.14: a Beat_Cue starts no sound, vibration, Tap_Haptic or Flash", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["medium", "keeper"]));
    const glass = t.byClass("spirit-glass")[0]!;
    t.priv({ k: "beat" });
    expect(t.signals()).toBe(0);
    expect(t.taps()).toBe(0);
    expect(t.w.vibrations).toEqual([]);
    expect(glass.hasClass("lit")).toBe(false);
  });

  it("18.13, 21.1: the Keeper's tap still sends the Tap_Event", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    t.byClass("heart-button")[0]!.fire("click");
    expect(t.sent).toContainEqual({ k: "tap" });
    expect(t.taps()).toBe(1);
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

describe("Keeper's Thump and Medium's Chime (20.1, 20.2, 20.9, 21.4)", () => {
  // A fake AudioOut that records each play. `running.v` is the context state.
  function fakeAudio(running: { v: boolean }) {
    const plays: SoundSpec[] = [];
    const audio = {
      supported: true,
      resume: () => Promise.resolve(),
      isRunning: () => running.v,
      play: (spec: SoundSpec) => {
        plays.push(spec);
      },
    };
    return { audio, plays };
  }

  it("20.1: each Heart_Button tap plays one Thump, on or off the Beat", () => {
    const running = { v: true };
    const { audio, plays } = fakeAudio(running);
    const feedback = createTapFeedback({ haptic: { run: () => {} }, audio, soundStatus: createSoundStatus("granted") });
    const t = setup("granted", "granted", { audio: audio as unknown as AudioOut, feedback });
    t.joined();
    t.priv(roles(["keeper"]));
    const heart = t.byClass("heart-button")[0]!;
    heart.fire("click"); // off the Beat
    t.priv({ k: "beat" });
    expect(heart.hasClass(HEART_BUTTON_PULSE_CLASS)).toBe(true);
    heart.fire("click"); // on the Beat
    expect(plays).toEqual([THUMP, THUMP]);
    expect(t.sent.filter((p) => JSON.stringify(p) === JSON.stringify({ k: "tap" }))).toHaveLength(2);
  });

  it("20.2, 21.4: each Medium_Signal plays one Chime together with the Flash, and never vibrates", () => {
    const running = { v: true };
    const { audio, plays } = fakeAudio(running);
    let shown = 0;
    const out = createSignalOutput({ audio, flash: { show: () => void (shown += 1) } });
    const t = setup("granted", "granted", {
      audio: audio as unknown as AudioOut,
      signal: (sound) => {
        out.signal(sound);
      },
    });
    t.joined();
    t.priv(roles(["medium"]));
    t.priv({ k: "signal" });
    t.priv({ k: "signal" });
    expect(plays).toEqual([CHIME, CHIME]);
    expect(shown).toBe(2);
    expect(t.w.vibrations).toEqual([]);
  });

  it("20.9: no Thump without a granted Sound_Status, and the tap still works", () => {
    const running = { v: true };
    const { audio, plays } = fakeAudio(running);
    const feedback = createTapFeedback({ haptic: { run: () => {} }, audio, soundStatus: createSoundStatus("denied") });
    const t = setup("granted", "granted", { audio: audio as unknown as AudioOut, feedback });
    t.joined();
    t.priv(roles(["keeper"]));
    t.byClass("heart-button")[0]!.fire("click");
    expect(plays).toEqual([]);
    expect(t.sent).toContainEqual({ k: "tap" });
  });

  it("20.9: a Thump and a Chime are not played while the context is stopped, and none is played later", () => {
    const running = { v: false };
    const { audio, plays } = fakeAudio(running);
    let shown = 0;
    const out = createSignalOutput({ audio, flash: { show: () => void (shown += 1) } });
    const feedback = createTapFeedback({ haptic: { run: () => {} }, audio, soundStatus: createSoundStatus("granted") });
    const t = setup("granted", "granted", {
      audio: audio as unknown as AudioOut,
      feedback,
      signal: (sound) => {
        out.signal(sound);
      },
    });
    t.joined();
    t.priv(roles(["medium", "keeper"]));
    t.byClass("heart-button")[0]!.fire("click");
    t.priv({ k: "signal" });
    expect(plays).toEqual([]);
    expect(shown).toBe(1); // the Flash is not a sound and still shows
    running.v = true;
    expect(plays).toEqual([]);
    expect(t.sent).toContainEqual({ k: "tap" });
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
    t.priv({ k: "clues", c: [{ t: "<b>x</b>", f: 1 }, { t: "third" }], n: 2, m: 5 });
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
    t.priv(roles(["guide", "keeper"]));
    const page = () => t.text().join("\n");
    expect(page()).not.toContain("secret");
    expect(t.byClass("clue-list")).toHaveLength(0);
    t.priv({ k: "clues", c: [{ t: "late clue" }], n: 1, m: 5 });
    expect(page()).not.toContain("late clue");
    expect(t.byClass("clue-list")).toHaveLength(0);
  });
});

describe("Letter_Line and Clue_Blink", () => {
  const seerRoles = (n: number, m: number, c: { t: string; f?: 1 }[]): Json => ({ k: "roles", r: ["seer"], c, n, m });
  const cluesMsg = (n: number, m: number, c: { t: string; f?: 1 }[]): Json => ({ k: "clues", c, n, m });
  const list = (t: ReturnType<typeof setup>) => t.byClass("clue-list")[0]!;
  const line = (t: ReturnType<typeof setup>) => t.byClass("letter-line")[0]!;
  const blinkTimers = (t: ReturnType<typeof setup>) => t.timers.filter((x) => x.ms === CLUE_BLINK_MS);
  const live = (t: ReturnType<typeof setup>) => blinkTimers(t).filter((x) => x.live);

  it("shows 'Letter N of M' above the Clue items (6.4)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(2, 5, [{ t: "a" }, { t: "b", f: 1 }]));
    expect(line(t).textContent).toBe("Letter 2 of 5");
    const block = t.byClass("role")[0]!;
    expect(block.children.indexOf(line(t))).toBeLessThan(block.children.indexOf(list(t)));
    expect(list(t).children.map((c) => c.textContent)).toEqual(["a", "b"]);
  });

  it("another n with the same texts blinks the list and changes the line (6.15)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "same" }]));
    t.firePending();
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(false);
    t.priv(cluesMsg(2, 5, [{ t: "same" }]));
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(true);
    expect(line(t).textContent).toBe("Letter 2 of 5");
    expect(line(t).hasClass(CLUE_BLINK_CLASS)).toBe(false);
  });

  it("the first Clue_Set after the Roles blinks, and the class is removed after CLUE_BLINK_MS (6.15, 6.16)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "a" }]));
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(true);
    expect(live(t).map((x) => x.ms)).toEqual([CLUE_BLINK_MS]);
    t.firePending();
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(false);
    expect(list(t).hasClass("clue-list")).toBe(true);
  });

  it("a second differing Clue_Set during the blink restarts the timer (6.16)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "a" }]));
    const first = blinkTimers(t)[0]!;
    t.priv(cluesMsg(2, 5, [{ t: "b" }]));
    expect(first.live).toBe(false);
    expect(live(t)).toHaveLength(1);
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(true);
    first.fn(); // a cancelled timer must not end the new blink: the phone never calls it
    t.firePending();
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(false);
  });

  it("an identical repeat sets no class and leaves a running blink and its timer unchanged (6.17)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "a" }]));
    t.firePending();
    t.priv(seerRoles(1, 5, [{ t: "a" }])); // State_Request reply
    t.priv(cluesMsg(1, 5, [{ t: "a" }]));
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(false);
    expect(live(t)).toHaveLength(0);
    // during a running blink
    t.priv(cluesMsg(2, 5, [{ t: "b" }]));
    const running = live(t);
    expect(running).toHaveLength(1);
    t.priv(cluesMsg(2, 5, [{ t: "b" }]));
    t.priv(seerRoles(2, 5, [{ t: "b" }]));
    expect(live(t)).toEqual(running);
    expect(blinkTimers(t)).toHaveLength(1); // no new timer was set
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(true);
  });

  it("the Fake_Tell stays on Fake_Clue items only and the blink adds or removes none (6.16)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "real" }, { t: "fake", f: 1 }]));
    const tells = () => list(t).children.map((c) => c.hasClass(FAKE_TELL_CLASS));
    expect(tells()).toEqual([false, true]);
    expect(list(t).hasClass(FAKE_TELL_CLASS)).toBe(false);
    expect(list(t).children.some((c) => c.hasClass(CLUE_BLINK_CLASS))).toBe(false);
    t.firePending();
    expect(tells()).toEqual([false, true]);
    expect(list(t).children.some((c) => c.hasClass(CLUE_BLINK_CLASS))).toBe(false);
  });

  it("Clue_Cards come in Clue_Set order, turned anticlockwise first and then alternating (18.6)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "a" }, { t: "b", f: 1 }, { t: "c" }]));
    const cards = list(t).children;
    expect(cards.map((c) => [c.tag, c.textContent, c.hasClass("clue-card")])).toEqual([
      ["li", "a", true],
      ["li", "b", true],
      ["li", "c", true],
    ]);
    expect(cards.map((c) => c.style.transform)).toEqual([
      "rotate(calc(-1 * var(--m-clue-turn)))",
      "rotate(var(--m-clue-turn))",
      "rotate(calc(-1 * var(--m-clue-turn)))",
    ]);
    expect(cards.map((c) => c.attrs.has("data-fake"))).toEqual([false, true, false]);
  });

  it("a 40-character Clue is shown in full and the card may wrap it (18.6)", () => {
    const t = setup();
    t.joined();
    const long = "abcdefghij".repeat(4);
    t.priv(seerRoles(1, 5, [{ t: long }]));
    expect(list(t).children[0]!.textContent).toBe(long);
    expect(long).toHaveLength(40);
    expect(PHONE_CSS).toMatch(/\.clue-card\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(PHONE_CSS).not.toMatch(/\.clue-card\s*\{[^}]*text-overflow/);
  });

  it("the blink class is on the list only, never on the Letter_Line (18.9)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "a" }]));
    expect(list(t).hasClass(CLUE_BLINK_CLASS)).toBe(true);
    expect(line(t).hasClass(CLUE_BLINK_CLASS)).toBe(false);
    expect(t.byClass(CLUE_BLINK_CLASS)).toEqual([list(t)]);
  });

  it("a second blink re-arms the timer and does not remove and re-add the class (4.9)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "a" }]));
    const el = list(t);
    const writes: string[] = [];
    let cls = el.className;
    Object.defineProperty(el, "className", {
      get: () => cls,
      set: (v: string) => {
        writes.push(v);
        cls = v;
      },
    });
    const first = blinkTimers(t)[0]!;
    t.priv(cluesMsg(2, 5, [{ t: "b" }]));
    expect(writes.filter((w) => !w.includes(CLUE_BLINK_CLASS))).toEqual([]);
    expect(el.hasClass(CLUE_BLINK_CLASS)).toBe(true);
    expect(first.live).toBe(false);
    expect(live(t)).toHaveLength(1);
  });

  it("a new Clue_Set replaces every item and the line (10.10)", () => {
    const t = setup();
    t.joined();
    t.priv(seerRoles(1, 5, [{ t: "one" }, { t: "two" }, { t: "three", f: 1 }]));
    t.priv(cluesMsg(2, 5, [{ t: "four" }]));
    expect(list(t).children.map((c) => c.textContent)).toEqual(["four"]);
    expect(t.byClass("letter-line")).toHaveLength(1);
    expect(t.text().join("\n")).not.toContain("three");
    expect(t.text()).toContain("Letter 2 of 5");
    expect(t.text()).not.toContain("Letter 1 of 5");
  });

  it("a phone without the Seer Role shows no Letter_Line (10.2)", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "keeper"]));
    t.priv(cluesMsg(1, 5, [{ t: "late" }]));
    expect(t.byClass("letter-line")).toHaveLength(0);
    expect(t.text().join("\n")).not.toMatch(/Letter \d/);
    t.priv(seerRoles(3, 5, [{ t: "x" }]));
    expect(line(t).textContent).toBe("Letter 3 of 5");
    t.priv(roles(["guide", "keeper"]));
    expect(t.byClass("letter-line")).toHaveLength(0);
    expect(live(t)).toHaveLength(0);
  });
});
describe("Fake_Tell flicks", () => {
  const cards = (t: ReturnType<typeof setup>) => t.byClass("clue-list")[0]!.children;
  // Steps the fake clock by 100 ms and runs one frame; ends a flick when its timer is due.
  function run(t: ReturnType<typeof setup>, to: number, seen: (at: number) => void): void {
    for (let at = 0; at <= to; at += 100) {
      t.setNow(at);
      t.runFrame();
      seen(at);
      for (const x of t.timers.filter((y) => y.ms === FAKE_TELL_FLICK_MS && y.live)) {
        x.live = false;
        x.fn();
      }
    }
  }

  it("18.7, 18.8: flicks start on the Fake_Clue card only, never on a Real_Clue card, also in a Clue_Blink", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["seer"], [{ t: "real" }, { t: "fake", f: 1 }]));
    expect(t.byClass("clue-blink")).toHaveLength(1); // the first Clue_Set blinks
    const starts: number[] = [];
    let realFlicked = false;
    run(t, 4000, (at) => {
      const [real, fake] = cards(t);
      if (real!.hasClass("flick")) realFlicked = true;
      if (fake!.hasClass("flick")) starts.push(at);
      expect(real!.hasClass("flick")).toBe(false);
    });
    expect(realFlicked).toBe(false);
    expect(starts).toEqual([1300, 2600, 3900]);
    expect(t.byClass("clue-blink")).toHaveLength(1);
  });

  it("4.9: flicks after a long gap are at least 1000 ms apart", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["seer"], [{ t: "fake", f: 1 }]));
    t.setNow(5000); // no frame for a long time: the flick due at 3900 starts now
    t.runFrame();
    const starts: number[] = [];
    if (cards(t)[0]!.hasClass("flick")) starts.push(5000);
    for (let at = 5100; at <= 9000; at += 100) {
      for (const x of t.timers.filter((y) => y.ms === FAKE_TELL_FLICK_MS && y.live)) {
        x.live = false;
        x.fn();
      }
      t.setNow(at);
      t.runFrame();
      if (cards(t)[0]!.hasClass("flick")) starts.push(at);
    }
    expect(starts.slice(0, 2)).toEqual([5000, 6000]); // the flick due at 5200 waits for 6000
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(1000);
  });
});

describe("other views", () => {
  it("the Waiting_View shows its text and holds no input (10.1, 10.7)", () => {
    const t = setup();
    expect(t.text()).toContain(WAITING_TEXT);
    t.joined();
    t.priv(roles(["guide", "medium", "keeper"]));
    t.priv({ k: "phase", ph: "lobby" });
    expect(t.byClass("waiting-view").map((e) => e.textContent)).toEqual([WAITING_TEXT]);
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
    expect(t.byClass("role")).toHaveLength(0);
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

describe("Waiting_View and End_View seat view (17.1, 17.16)", () => {
  it("the Waiting_View shows the name and the hint, the lost End_View the out candle and the won one the cold candle", () => {
    const t = setup();
    t.joined();
    expect(t.byClass("seat-view-name").map((e) => e.textContent)).toEqual(["Ann \u00b7 Seat 1"]);
    expect(t.byClass("seat-view-hint").map((e) => e.textContent)).toEqual([LOOK_HINT_TEXT]);
    expect(t.byClass("waiting-view").map((e) => e.textContent)).toEqual([WAITING_TEXT]);
    expect(t.byClass("join-candle")[0]!.hasClass("out")).toBe(false);
    t.priv({ k: "phase", ph: "lost", name: "EDITH" });
    expect(t.byClass("join-candle")[0]!.hasClass("out")).toBe(true);
    expect(t.byClass("end-view").map((e) => e.textContent)).toEqual(["Lost: EDITH"]);
    t.priv({ k: "phase", ph: "won", name: "EDITH" });
    expect(t.byClass("join-candle")[0]!.hasClass("cold")).toBe(true);
    expect(t.byClass("end-view").map((e) => e.textContent)).toEqual(["Won: EDITH"]);
  });
});

describe("Game_Phone page style (17.1, 17.2)", () => {
  it("17.2: installPhoneLook adds one style before the first view, and the mount adds none", () => {
    const props = new Map<string, string>();
    const head = new FakeEl("head");
    const doc = {
      createElement: (tag: string) => new FakeEl(tag),
      documentElement: { style: { setProperty: (k: string, v: string) => props.set(k, v) } },
      head,
      fonts: { add: () => {} },
    } as unknown as Document;
    installPhoneLook(doc);
    expect(head.children.filter((e) => e.tag === "style")).toHaveLength(1);
    expect(head.children[0]!.textContent).toContain("[hidden]");
    expect(props.get("--c-phone-bg")).toBeDefined();
    expect(props.get("--f-body")).toBeDefined();
    const t = setup();
    expect(t.root.all().some((e) => e.tag === "style")).toBe(false);
  });

  it("17.1: each Phone_View of the game shows its own view class", () => {
    const t = setup();
    expect(t.byClass("waiting-view")).toHaveLength(1);
    t.joined();
    t.priv({ k: "watch" });
    expect(t.byClass("watcher-view")).toHaveLength(1);
    t.emit({ e: "broadcast", p: { k: "phase", ph: "won", name: "Ada" } });
    expect(t.byClass("end-view")).toHaveLength(1);
    t.priv({ k: "phase", ph: "lost", name: "Ada" });
    expect(t.byClass("end-view")[0]!.textContent).toMatch(/^Lost/);
    t.priv(roles(["keeper"]));
    expect(t.byClass("role")).toHaveLength(1);
    expect(t.byClass("end-view")).toHaveLength(0);
  });
});

describe("Guide_Dial", () => {
  const dialOf = (t: ReturnType<typeof setup>) => t.byClass("guide-dial")[0]!;
  const drawCount = (d: FakeEl) => d.calls.filter(([m]) => m === "clearRect").length;
  const planchette = (d: FakeEl) => {
    const arcs = d.calls.filter(([m, a]) => m === "arc" && a[2] === DIAL_PLANCHETTE_RADIUS);
    const last = arcs[arcs.length - 1]![1];
    return { x: last[0], y: last[1] };
  };

  it("22.8: two tilts before a frame give one drawing, at the place of the latest tilt", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide"]));
    const d = dialOf(t);
    const before = drawCount(d);
    t.orient(10, 5);
    t.orient(20, 15);
    expect(drawCount(d)).toBe(before);
    t.runFrame();
    expect(drawCount(d)).toBe(before + 1);
    expect(planchette(d)).toEqual(dialPlace([20, 15], DIAL_GEOMETRY));
    t.runFrame(); // no new tilt: no new drawing
    expect(drawCount(d)).toBe(before + 1);
  });

  it("22.8: the input handler draws nothing and hands the values to setInput in order", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide"]));
    const d = dialOf(t);
    const callsBefore = d.calls.length;
    t.orient(3, 4);
    t.orient(-8, 9);
    expect(d.calls.length).toBe(callsBefore);
    expect(t.setInputs).toEqual([
      [3, 4],
      [-8, 9],
    ]);
  });

  it("18.5, 22.7: the dial sends no event and no extra input", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide"]));
    const sentBefore = t.sent.length;
    t.orient(25, -25);
    t.runFrame();
    t.runFrame();
    expect(t.sent.length).toBe(sentBefore);
    expect(t.setInputs).toHaveLength(1);
  });

  it("18.2: the dial is a canvas that draws its parts at the first drawing", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide"]));
    const d = dialOf(t);
    expect(d.tag).toBe("canvas");
    const methods = new Set(d.calls.map(([m]) => m));
    for (const m of ["arc", "moveTo", "lineTo", "stroke", "fill"]) expect(methods.has(m)).toBe(true);
    expect(planchette(d)).toEqual({ x: 0, y: 0 });
  });

  it("18.4: the Drag_Pad shows with the dial and gets the Theme look by its class", () => {
    const t = setup("denied");
    t.joined();
    t.priv(roles(["guide"]));
    const block = t.byClass("role")[0]!;
    const pad = block.children.find((c) => c.hasClass("drag-pad"))!;
    expect(pad.style.display).toBe("flex");
    expect(block.children.some((c) => c.hasClass("guide-dial"))).toBe(true);
    expect(PHONE_CSS).toMatch(/\.drag-pad\s*\{/);
  });

  it("22.8: a rebuild or dispose stops the frame loop", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide"]));
    const d = dialOf(t);
    t.priv(roles(["keeper"]));
    t.orient(1, 1);
    t.runFrame();
    expect(drawCount(d)).toBe(1);
  });
});

describe("Whisper and Sting (20.3, 20.6, 20.9, 20.11)", () => {
  // A fake AudioOut that records each play. `state` is read at each call, like the real context.
  function soundRig(granted: boolean, running = true) {
    const state = { running };
    const plays: SoundSpec[] = [];
    const audio = {
      supported: true,
      resume: () => Promise.resolve(),
      isRunning: () => state.running,
      play: (spec: SoundSpec) => {
        plays.push(spec);
      },
    };
    const soundStatus = createSoundStatus(granted ? "granted" : "denied");
    return { state, plays, audio: audio as unknown as AudioOut, soundStatus };
  }
  const wrong = (t: ReturnType<typeof setup>) => t.emit({ e: "broadcast", p: { k: "wrong" } });
  const seerRoles = (c: { t: string; f?: 1 }[], n = 1): Json => ({ k: "roles", r: ["seer"], c, n, m: 5 });

  it("20.3: one Whisper for a new Fake_Clue, none for a repeat of it, and one for the next new Fake_Clue", () => {
    const rig = soundRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(seerRoles([{ t: "real" }, { t: "fake", f: 1 }]));
    expect(rig.plays).toEqual([WHISPER]);
    t.priv(seerRoles([{ t: "real" }, { t: "fake", f: 1 }])); // State_Request reply, same Clue_Set
    t.priv({ k: "clues", c: [{ t: "real" }, { t: "fake", f: 1 }], n: 1, m: 5 }); // same Fake_Clue text
    expect(rig.plays).toEqual([WHISPER]);
    t.priv({ k: "clues", c: [{ t: "real two" }, { t: "fake two", f: 1 }], n: 2, m: 5 });
    expect(rig.plays).toEqual([WHISPER, WHISPER]);
  });

  it("20.3: a Clue_Set without a Fake_Clue plays no Whisper", () => {
    const rig = soundRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(seerRoles([{ t: "real" }]));
    t.priv({ k: "clues", c: [{ t: "another real" }], n: 2, m: 5 });
    expect(rig.plays).toEqual([]);
  });

  it("20.6: one Sting per Wrong_Notice in a Role_View and in the Watcher_View", () => {
    const rig = soundRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(roles(["guide"]));
    wrong(t);
    expect(rig.plays).toEqual([STING]);
    wrong(t);
    expect(rig.plays).toEqual([STING, STING]);
    t.priv({ k: "watch" });
    wrong(t);
    expect(rig.plays).toEqual([STING, STING, STING]);
  });

  it("20.11: no Sting in the Waiting_View or the End_View", () => {
    const rig = soundRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    wrong(t);
    expect(rig.plays).toEqual([]);
    t.emit({ e: "broadcast", p: { k: "phase", ph: "won", name: "OTTO" } });
    wrong(t);
    expect(rig.plays).toEqual([]);
    expect(t.text().join("\n")).toContain("Won: OTTO");
  });

  it("20.9: no Whisper or Sting while the Sound_Status is not granted, and the views still work", () => {
    const rig = soundRig(false);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(seerRoles([{ t: "real" }, { t: "fake", f: 1 }]));
    wrong(t);
    expect(rig.plays).toEqual([]);
    expect(t.byClass("clue-list")).toHaveLength(1);
    expect(t.byClass("clue-list")[0]!.children.map((c) => c.textContent)).toEqual(["real", "fake"]);
  });

  it("20.9: a Whisper or Sting missed while the audio context is stopped is not played later", () => {
    const rig = soundRig(true, false);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(seerRoles([{ t: "real" }, { t: "fake", f: 1 }]));
    wrong(t);
    expect(rig.plays).toEqual([]);
    rig.state.running = true;
    expect(rig.plays).toEqual([]);
    wrong(t);
    expect(rig.plays).toEqual([STING]);
  });
});

describe("Rumble (20.4, 20.6, 20.9, 20.11, 20.13)", () => {
  // A fake AudioOut with a Sound_Status. Each loop records its levels and stops; each play is recorded.
  function rumbleRig(granted: boolean, running = true) {
    const state = { running };
    const plays: SoundSpec[] = [];
    const loops: { spec: LoopSpec; levels: [number, number][]; stops: number[] }[] = [];
    const audio = {
      supported: true,
      resume: () => Promise.resolve(),
      isRunning: () => state.running,
      play: (spec: SoundSpec) => {
        plays.push(spec);
      },
      loop: (spec: LoopSpec) => {
        const rec = { spec, levels: [] as [number, number][], stops: [] as number[] };
        loops.push(rec);
        return {
          setLevel: (level: number, rampMs: number) => void rec.levels.push([level, rampMs]),
          stop: (rampMs: number) => void rec.stops.push(rampMs),
        };
      },
    };
    return { state, plays, loops, audio: audio as unknown as AudioOut, soundStatus: createSoundStatus(granted ? "granted" : "denied") };
  }
  const calm = blend(RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, 0);

  it("20.4: the Rumble starts at the Calm level before any notice and ramps on a notice", () => {
    const rig = rumbleRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(roles(["guide"]));
    expect(rig.loops).toHaveLength(1);
    expect(rig.loops[0]!.spec).toBe(RUMBLE);
    expect(rig.loops[0]!.levels).toEqual([[calm, SOUND_RAMP_MS]]);
    t.priv({ k: "intensity", i: 10 });
    expect(rig.loops[0]!.levels[1]).toEqual([blend(RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, 0.5), SOUND_RAMP_MS]);
    t.priv({ k: "intensity", i: 20 });
    expect(rig.loops[0]!.levels[2]).toEqual([RUMBLE_LEVEL_FRENZY, SOUND_RAMP_MS]);
    expect(rig.loops).toHaveLength(1);
    expect(rig.loops[0]!.stops).toEqual([]);
  });

  it("20.11: a notice kept outside a Guide view is used when the Guide view shows", () => {
    const rig = rumbleRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(roles(["medium"]));
    t.priv({ k: "intensity", i: 10 });
    expect(rig.loops).toEqual([]);
    t.priv(roles(["guide"]));
    expect(rig.loops).toHaveLength(1);
    expect(rig.loops[0]!.levels).toEqual([[blend(RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, 0.5), SOUND_RAMP_MS]]);
  });

  it("20.13: leaving the Guide view stops the Rumble in that handler, and a Guide view again starts a new loop", () => {
    const rig = rumbleRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(roles(["guide"]));
    expect(rig.loops[0]!.stops).toEqual([]);
    t.priv(roles(["medium"]));
    expect(rig.loops[0]!.stops).toEqual([SOUND_RAMP_MS]);
    t.priv({ k: "watch" });
    expect(rig.loops).toHaveLength(1);
    t.priv(roles(["guide"]));
    expect(rig.loops).toHaveLength(2);
    expect(rig.loops[0]!.stops).toEqual([SOUND_RAMP_MS]);
    t.emit({ e: "broadcast", p: { k: "phase", ph: "won", name: "OTTO" } });
    expect(rig.loops[1]!.stops).toEqual([SOUND_RAMP_MS]);
  });

  it("20.9: no Rumble when the Guide view is built without sound, and none starts later for that view", () => {
    const denied = rumbleRig(false);
    const td = setup("granted", "granted", { audio: denied.audio, soundStatus: denied.soundStatus });
    td.joined();
    td.priv(roles(["guide"]));
    expect(denied.loops).toEqual([]);

    const off = rumbleRig(true, false);
    const t = setup("granted", "granted", { audio: off.audio, soundStatus: off.soundStatus });
    t.joined();
    t.priv(roles(["guide"]));
    expect(off.loops).toEqual([]);
    off.state.running = true;
    t.priv({ k: "intensity", i: 5 });
    expect(off.loops).toEqual([]);
    t.priv(roles(["medium"]));
    t.priv(roles(["guide"]));
    expect(off.loops).toHaveLength(1);
    expect(off.loops[0]!.levels).toEqual([[blend(RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, 0.25), SOUND_RAMP_MS]]);
  });

  it("20.6: a playing Rumble goes on during a Sting", () => {
    const rig = rumbleRig(true);
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(roles(["guide"]));
    t.emit({ e: "broadcast", p: { k: "wrong" } });
    expect(rig.plays).toEqual([STING]);
    expect(rig.loops).toHaveLength(1);
    expect(rig.loops[0]!.stops).toEqual([]);
  });
});

describe("haptics (21.1, 21.2, 21.3, 21.5, 21.6)", () => {
  // A fake AudioOut that records each play. `running.v` is the context state.
  function hapticAudio(running: { v: boolean }) {
    const plays: SoundSpec[] = [];
    const audio = {
      supported: true,
      resume: () => Promise.resolve(),
      isRunning: () => running.v,
      play: (spec: SoundSpec) => {
        plays.push(spec);
      },
    };
    return { audio, plays };
  }

  // A fake navigator.vibrate that records each duration.
  const recordingVibrate = (buzzes: number[]) => (ms: number) => {
    buzzes.push(ms);
    return true;
  };

  it("21.1, 21.2: each Heart_Button tap runs one Short_Buzz of TAP_HAPTIC_MS, inside the click handler, and the Tap_Event is sent", () => {
    const running = { v: true };
    const { audio, plays } = hapticAudio(running);
    const buzzes: number[] = [];
    const feedback = createTapFeedback({
      haptic: createTapHaptic({ vibrate: recordingVibrate(buzzes), clickSwitch: () => {} }),
      audio,
      soundStatus: createSoundStatus("granted"),
    });
    const t = setup("granted", "granted", { audio: audio as unknown as AudioOut, feedback });
    t.joined();
    t.priv(roles(["keeper"]));
    const heart = t.byClass("heart-button")[0]!;
    heart.fire("click");
    // The test body is synchronous, so this check also shows the buzz came before any await.
    expect(buzzes).toEqual([TAP_HAPTIC_MS]);
    heart.fire("click");
    expect(buzzes).toEqual([TAP_HAPTIC_MS, TAP_HAPTIC_MS]);
    expect(t.sent.filter((p) => JSON.stringify(p) === JSON.stringify({ k: "tap" }))).toHaveLength(2);
    expect(plays).toEqual([THUMP, THUMP]);
    expect(t.w.vibrations).toEqual([]); // the phone never calls navigator.vibrate itself
  });

  it("21.1, 21.5: a Heart_Button tap buzzes with no sound: the context is stopped, or the Sound_Status is not granted", () => {
    const stopped = hapticAudio({ v: false });
    const buzzes: number[] = [];
    const stoppedFeedback = createTapFeedback({
      haptic: createTapHaptic({ vibrate: recordingVibrate(buzzes), clickSwitch: () => {} }),
      audio: stopped.audio,
      soundStatus: createSoundStatus("granted"),
    });
    const a = setup("granted", "granted", { audio: stopped.audio as unknown as AudioOut, feedback: stoppedFeedback });
    a.joined();
    a.priv(roles(["keeper"]));
    a.byClass("heart-button")[0]!.fire("click");
    expect(buzzes).toEqual([TAP_HAPTIC_MS]);
    expect(stopped.plays).toEqual([]);
    expect(a.sent).toContainEqual({ k: "tap" });

    const denied = hapticAudio({ v: true });
    const deniedFeedback = createTapFeedback({
      haptic: createTapHaptic({ vibrate: recordingVibrate(buzzes), clickSwitch: () => {} }),
      audio: denied.audio,
      soundStatus: createSoundStatus("denied"),
    });
    const b = setup("granted", "granted", { audio: denied.audio as unknown as AudioOut, feedback: deniedFeedback });
    b.joined();
    b.priv(roles(["keeper"]));
    b.byClass("heart-button")[0]!.fire("click");
    expect(buzzes).toEqual([TAP_HAPTIC_MS, TAP_HAPTIC_MS]);
    expect(denied.plays).toEqual([]);
    expect(b.sent).toContainEqual({ k: "tap" });
  });

  it("21.2: with no navigator.vibrate the kit Tap_Haptic clicks the switch once per tap instead", () => {
    const running = { v: true };
    const { audio } = hapticAudio(running);
    let clicks = 0;
    const haptic = createTapHaptic({ vibrate: null, clickSwitch: () => void (clicks += 1) });
    const feedback = createTapFeedback({ haptic, audio, soundStatus: createSoundStatus("granted") });
    const t = setup("granted", "granted", { audio: audio as unknown as AudioOut, feedback });
    t.joined();
    t.priv(roles(["keeper"]));
    t.byClass("heart-button")[0]!.fire("click");
    expect(clicks).toBe(1);
    expect(t.w.vibrations).toEqual([]);
  });

  it("21.3: no message from the screen starts a vibration: Medium_Signal, Wrong_Notice, Beat_Cue, Intensity_Notice, Clue_Set or the join", () => {
    const running = { v: true };
    const { audio } = hapticAudio(running);
    const buzzes: number[] = [];
    let clicks = 0;
    const haptic = createTapHaptic({ vibrate: recordingVibrate(buzzes), clickSwitch: () => void (clicks += 1) });
    const feedback = createTapFeedback({ haptic, audio, soundStatus: createSoundStatus("granted") });
    // The Medium_Signal goes through the real signal output, which has no haptic port.
    const out = createSignalOutput({ audio, flash: { show: () => {} } });
    const t = setup("granted", "granted", {
      audio: audio as unknown as AudioOut,
      feedback,
      signal: (sound) => {
        out.signal(sound);
      },
    });
    // The Start_Tap lives in clients/phone/start-tap.ts; the join is the nearest step inside this module.
    t.joined();
    expect(buzzes).toEqual([]);
    t.priv(roles(["guide", "seer", "medium", "keeper"]));
    expect(buzzes).toEqual([]);
    t.priv({ k: "signal" }); // Medium_Signal
    expect(buzzes).toEqual([]);
    t.emit({ e: "broadcast", p: { k: "wrong" } }); // Wrong_Notice
    expect(buzzes).toEqual([]);
    t.priv({ k: "beat" }); // Beat_Cue
    expect(buzzes).toEqual([]);
    t.priv({ k: "intensity", i: 10 }); // Intensity_Notice
    expect(buzzes).toEqual([]);
    t.priv({ k: "clues", c: [{ t: "a clue" }], n: 2, m: 5 }); // Clue_Set
    expect(buzzes).toEqual([]);
    expect(clicks).toBe(0);
    expect(t.w.vibrations).toEqual([]);
    expect(t.sent).not.toContainEqual({ k: "tap" });
  });

  it("21.6: a Tap_Haptic that throws, or does nothing, leaves the tap, the Thump and the Tap_Event working", () => {
    const throwing = createTapHaptic({
      vibrate: () => {
        throw new Error("vibrate failed");
      },
      clickSwitch: () => {
        throw new Error("switch failed");
      },
    });
    const idle = createTapHaptic({ vibrate: () => false, clickSwitch: () => {} });
    for (const haptic of [throwing, idle]) {
      const running = { v: true };
      const { audio, plays } = hapticAudio(running);
      const feedback = createTapFeedback({ haptic, audio, soundStatus: createSoundStatus("granted") });
      const t = setup("granted", "granted", { audio: audio as unknown as AudioOut, feedback });
      t.joined();
      t.priv(roles(["keeper"]));
      expect(() => t.byClass("heart-button")[0]!.fire("click")).not.toThrow();
      expect(plays).toEqual([THUMP]);
      expect(t.sent).toContainEqual({ k: "tap" });
    }
  });
});

describe("Scare_Buzz (21.7, 21.8)", () => {
  const lost: Json = { k: "phase", ph: "lost", name: "EDITH" };
  const won: Json = { k: "phase", ph: "won", name: "OTTO" };
  const silentAudio = { isRunning: () => false, play: () => {} };

  it("21.7: a Lost broadcast in a Role_View runs one buzz of the Scare_Buzz pattern through moments, with no sound", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    t.emit({ e: "broadcast", p: lost });
    expect(t.moments.buzzes).toEqual([SCARE_BUZZ_PATTERN]);
    expect(t.moments.sounds).toEqual([]);
    expect(t.w.vibrations).toEqual([]);
  });

  it("21.7: a Lost broadcast in the Watcher_View runs one buzz of the Scare_Buzz pattern through moments, with no sound", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["guide", "seer"]));
    t.priv({ k: "watch" });
    t.emit({ e: "broadcast", p: lost });
    expect(t.moments.buzzes).toEqual([SCARE_BUZZ_PATTERN]);
    expect(t.moments.sounds).toEqual([]);
  });

  it("21.7: a Won broadcast in a Role_View runs no Scare_Buzz", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    t.emit({ e: "broadcast", p: won });
    expect(t.moments.buzzes).not.toContainEqual(SCARE_BUZZ_PATTERN);
    expect(t.w.vibrations).toEqual([]);
  });

  it("21.7: a Lost broadcast in the Waiting_View runs no buzz, before or after the join", () => {
    const before = setup();
    before.emit({ e: "broadcast", p: lost });
    expect(before.moments.buzzes).toEqual([]);

    const after = setup();
    after.joined();
    after.emit({ e: "broadcast", p: lost });
    expect(after.moments.buzzes).toEqual([]);
  });

  it("21.7: a Lost broadcast in the End_View runs no Scare_Buzz", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    t.emit({ e: "broadcast", p: won });
    t.emit({ e: "broadcast", p: lost });
    expect(t.moments.buzzes).toEqual([HAPPY_BUZZ_PATTERN]); // only the win moment, not a second buzz
  });

  it("21.8: with no navigator.vibrate (the shell's moments makes no buzz) a Lost broadcast throws nothing and shows the End_View", () => {
    const moments = createFeedback({ vibrate: null, audio: silentAudio, muted: () => false });
    const t = setup("granted", "granted", { moments });
    t.joined();
    t.priv(roles(["keeper"]));
    expect(() => t.emit({ e: "broadcast", p: lost })).not.toThrow();
    expect(t.byClass("end-view").map((e) => e.textContent)).toEqual(["Lost: EDITH"]);
  });

  it("21.8: with a moments buzz that throws a Lost broadcast throws nothing and shows the End_View", () => {
    const moments: Feedback = {
      buzz: () => {
        throw new Error("vibrate failed");
      },
      sound: () => {},
    };
    const t = setup("granted", "granted", { moments });
    t.joined();
    t.priv(roles(["keeper"]));
    expect(() => t.emit({ e: "broadcast", p: lost })).not.toThrow();
    expect(t.byClass("end-view").map((e) => e.textContent)).toEqual(["Lost: EDITH"]);
  });
});

describe("Spirit Board clips (4.1, 4.2, 4.3)", () => {
  const lostPhase: Json = { k: "phase", ph: "lost", name: "EDITH" };
  const granted = () => {
    const plays: SoundSpec[] = [];
    const audio = {
      supported: true,
      resume: () => Promise.resolve(),
      isRunning: () => true,
      play: (spec: SoundSpec) => {
        plays.push(spec);
      },
    };
    return { plays, audio: audio as unknown as AudioOut, soundStatus: createSoundStatus("granted") };
  };

  it("4.1: psst plays with the Whisper for a new Fake_Clue, and not for a Clue_Set without one", () => {
    const rig = granted();
    const t = setup("granted", "granted", { audio: rig.audio, soundStatus: rig.soundStatus });
    t.joined();
    t.priv(roles(["seer"], [{ t: "real" }, { t: "fake", f: 1 }]));
    expect(rig.plays).toEqual([WHISPER]);
    expect(t.clipPlays).toEqual(["psst"]);
    t.priv(roles(["seer"], [{ t: "real two" }]));
    expect(t.clipPlays).toEqual(["psst"]);
  });

  it("4.2: wooo plays at once on the Scare_Buzz and laugh plays JUMP_SCARE_MS later through setTimer", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    t.emit({ e: "broadcast", p: lostPhase });
    expect(t.clipPlays).toEqual(["wooo"]);
    const laugh = t.timers.find((x) => x.ms === JUMP_SCARE_MS);
    expect(laugh).toBeDefined();
    expect(t.clipPlays).toEqual(["wooo"]);
    laugh!.fn();
    expect(t.clipPlays).toEqual(["wooo", "laugh"]);
  });

  it("4.3: disposing before JUMP_SCARE_MS cancels the laugh", () => {
    const t = setup();
    t.joined();
    t.priv(roles(["keeper"]));
    t.emit({ e: "broadcast", p: lostPhase });
    const laugh = t.timers.find((x) => x.ms === JUMP_SCARE_MS);
    expect(laugh).toBeDefined();
    t.game.dispose();
    expect(laugh!.live).toBe(false);
    t.firePending();
    expect(t.clipPlays).toEqual(["wooo"]);
  });
});
