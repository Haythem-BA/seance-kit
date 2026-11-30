// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClipName } from "../../kit/outputs/clips.ts";
import type { Json } from "../../kit/sync/messages.ts";
import type { LinkEvent } from "../../kit/sync/phone-link.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectPhoneStyle } from "./look/phone-style.ts";
import { SNAG_MS } from "./phone/constants.ts";
import { mountGhostRunPhone, preparePhonePage } from "./phone.ts";
import type { GhostRunPhoneParts } from "./phone.ts";
import { SEAT_COLOURS } from "./theme.ts";

// The two page-prep modules are replaced by mocks so the test can check how preparePhonePage calls them.
vi.mock("./look/fonts.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./look/fonts.ts")>()),
  ensureFonts: vi.fn(() => Promise.resolve()),
}));
vi.mock("./look/phone-style.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./look/phone-style.ts")>()),
  injectPhoneStyle: vi.fn(),
}));

// A link that records setInput calls and lets the test emit events to the phone.
function fakeLink() {
  const listeners = new Set<(ev: LinkEvent) => void>();
  const inputs: number[][] = [];
  return {
    link: {
      on(fn: (ev: LinkEvent) => void) {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      setInput(v: readonly number[]) {
        inputs.push([...v]);
      },
    },
    inputs,
    emitPrivate(p: Json) {
      for (const fn of listeners) fn({ e: "private", p });
    },
    emitJoined() {
      for (const fn of listeners) fn({ e: "joined", room: "R", id: 1, name: "Ann", slot: 0 });
    },
    emitEnded() {
      for (const fn of listeners) fn({ e: "ended", why: "rejoin-failed" });
    },
  };
}

// A fake clips object that records each clip name played.
function fakeClips() {
  const played: string[] = [];
  return {
    played,
    play(name: ClipName): boolean {
      played.push(name);
      return true;
    },
  };
}

// A fake timer with a clock. advance(ms) moves the clock and runs each live timer that is due.
// A cancelled timer never runs.
function fakeTimer() {
  type Entry = { due: number; fn: () => void; live: boolean };
  let now = 0;
  const entries: Entry[] = [];
  return {
    setTimer: (ms: number, fn: () => void) => {
      const entry: Entry = { due: now + ms, fn, live: true };
      entries.push(entry);
      return () => {
        entry.live = false;
      };
    },
    advance(ms: number) {
      now += ms;
      for (const entry of entries.slice()) {
        if (entry.live && entry.due <= now) {
          entry.live = false;
          entry.fn();
        }
      }
    },
    liveCount(): number {
      return entries.filter((e) => e.live).length;
    },
  };
}

function setup(grant: GhostRunPhoneParts["grants"]["shake"]) {
  const fake = fakeLink();
  const view = document.createElement("div");
  const signal = vi.fn();
  const timer = fakeTimer();
  const clips = fakeClips();
  return { fake, view, signal, grant, timer, clips };
}

function mountWith(s: ReturnType<typeof setup>) {
  return mountGhostRunPhone({
    doc: document,
    win: window,
    link: s.fake.link,
    view: s.view,
    grants: { shake: s.grant },
    signal: s.signal,
    moments: { buzz: () => {}, sound: () => {} },
    clips: s.clips,
    audio: { isRunning: () => false, play: () => {} },
    now: () => performance.now(),
    setTimer: s.timer.setTimer,
  });
}

// The Play position text and the jump prompt, read from the view.
function positionOf(view: HTMLElement): string | null {
  return view.querySelector("h2")?.textContent ?? null;
}
function promptOf(view: HTMLElement): string | null {
  return view.querySelector(".jump-text")?.textContent ?? null;
}

// A devicemotion stand-in so the flick input runs in flick mode with the motion grant.
function withMotionSupport(): () => void {
  Object.defineProperty(window, "DeviceMotionEvent", { value: function DeviceMotionEvent() {}, configurable: true });
  return () => Reflect.deleteProperty(window, "DeviceMotionEvent");
}

describe("mountGhostRunPhone", () => {
  let cleanup: Array<() => void> = [];
  afterEach(() => {
    for (const fn of cleanup) fn();
    cleanup = [];
  });

  it("joined with no ghost index shows the Ready view with the ghost text and no buttons", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitJoined();
    expect(s.view.textContent).toContain("You are a ghost");
    expect(s.view.textContent).toContain("I'm ready");
    expect(s.view.querySelectorAll("button")).toHaveLength(0);
    expect(s.view.classList.contains("ghost-run-view")).toBe(true);
    phone.dispose();
  });

  it("ghost-index for indexes 0 to 3 shows the Play view with the position text and the seat colour", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    const positions = ["1st in the row", "2nd in the row", "3rd in the row", "4th in the row"];
    for (let ghost = 0; ghost < 4; ghost += 1) {
      s.fake.emitPrivate({ k: "ghost-index", ghost, seats: 4 });
      expect(positionOf(s.view), `position for ghost ${ghost}`).toBe(positions[ghost]);
      expect(s.view.querySelector("path")?.getAttribute("fill")).toBe(SEAT_COLOURS[ghost]);
    }
    phone.dispose();
  });

  it("ghost-index with a value that is not 0 to 3 is ignored and the current view stays", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 1 });
    const before = s.view.innerHTML;
    for (const ghost of [4, -1, 1.5, "2", null]) {
      s.fake.emitPrivate({ k: "ghost-index", ghost: ghost as Json });
      expect(s.view.innerHTML, `ghost ${String(ghost)}`).toBe(before);
    }
    expect(positionOf(s.view)).toBe("2nd in the row");
    phone.dispose();
  });

  it("a lobby phase clears the held index and shows Ready, so a rejoin shows Ready", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    s.fake.emitPrivate({ k: "phase", ph: "lobby" });
    expect(s.view.textContent).toContain("You are a ghost");
    s.fake.emitJoined();
    expect(s.view.textContent).toContain("You are a ghost");
    phone.dispose();
  });

  it("a rejoin during a round shows Play again with the held index", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 3 });
    s.fake.emitJoined();
    expect(positionOf(s.view)).toBe("4th in the row");
    phone.dispose();
  });

  it("with no motion grant the Play view shows Tap to jump and no flick text or arrow", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    expect(promptOf(s.view)).toBe("Tap to jump");
    expect(s.view.querySelector("svg.flick-arrow")).toBeNull();
    expect(s.view.textContent).not.toContain("Flick up");
    phone.dispose();
  });

  it("onMode re-renders Play in the new mode when the flick input falls back to tap mode", () => {
    cleanup.push(withMotionSupport());
    const s = setup("granted");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 1 });
    expect(promptOf(s.view)).toBe("Flick up to jump");
    expect(s.view.querySelector("svg.flick-arrow")).not.toBeNull();
    // No valid motion reading arrives, so the wait timer ends and the mode becomes tap.
    s.timer.advance(Number.POSITIVE_INFINITY);
    expect(promptOf(s.view)).toBe("Tap to jump");
    expect(s.view.querySelector("svg.flick-arrow")).toBeNull();
    phone.dispose();
  });

  it("taps count as Jumps only while Play is shown", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    expect(s.fake.inputs).toEqual([[0, 1]]);

    document.dispatchEvent(new Event("pointerdown"));
    expect(s.fake.inputs).toEqual([[0, 1]]); // Ready view: not counted

    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    document.dispatchEvent(new Event("pointerdown"));
    expect(s.fake.inputs).toContainEqual([1, 1]);
    phone.dispose();
  });

  it("snag calls signal once and does not call navigator.vibrate", () => {
    const s = setup("denied");
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    try {
      const phone = mountWith(s);
      s.fake.emitPrivate({ k: "snag" });
      expect(s.signal).toHaveBeenCalledTimes(1);
      expect(vibrate).not.toHaveBeenCalled();
      phone.dispose();
    } finally {
      Reflect.deleteProperty(navigator, "vibrate");
    }
  });

  it("setInput is not called before the mount, and starts at [0, 1] with no motion grant", () => {
    const s = setup("denied");
    expect(s.fake.inputs).toEqual([]);

    const phone = mountWith(s);
    // With no motion grant the flick input runs in tap mode (modeCode 1) and starts at jump 0.
    expect(s.fake.inputs[0]).toEqual([0, 1]);
    phone.dispose();
  });

  it("dispose clears the view and no view is drawn after it", () => {
    cleanup.push(withMotionSupport());
    const s = setup("granted");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 2 });
    phone.dispose();
    expect(s.view.childElementCount).toBe(0);

    s.timer.advance(Number.POSITIVE_INFINITY); // the flick wait timer would switch the mode, but dispose stopped it
    s.fake.emitJoined();
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    expect(s.view.childElementCount).toBe(0);
  });
});

describe("snag and the Snagged view", () => {
  it("shows the Snagged view with the knot and no name", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    s.fake.emitPrivate({ k: "snag" });
    expect(s.view.querySelector("h2")?.textContent).toBe("Snagged!");
    expect(s.view.textContent).toContain("The team is hauling you over");
    expect(s.view.querySelector("svg.snag-knot")).not.toBeNull();
    for (const name of ["RED", "MUSTARD", "MINT", "SKY-WHITE"]) expect(s.view.textContent).not.toContain(name);
    phone.dispose();
  });

  it("calls signal exactly once per snag", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "snag" });
    expect(s.signal).toHaveBeenCalledTimes(1);
    s.timer.advance(SNAG_MS);
    s.fake.emitPrivate({ k: "snag" });
    expect(s.signal).toHaveBeenCalledTimes(2);
    phone.dispose();
  });

  it("returns to Play after 1000 ms when a Ghost_Index is held", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 2 });
    s.fake.emitPrivate({ k: "snag" });
    s.timer.advance(999);
    expect(s.view.querySelector("h2")?.textContent).toBe("Snagged!");
    s.timer.advance(1);
    expect(positionOf(s.view)).toBe("3rd in the row");
    phone.dispose();
  });

  it("returns to Ready after 1000 ms when no Ghost_Index is held", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "snag" });
    s.timer.advance(999);
    expect(s.view.querySelector("h2")?.textContent).toBe("Snagged!");
    s.timer.advance(1);
    expect(s.view.textContent).toContain("You are a ghost");
    expect(s.view.textContent).toContain("I'm ready");
    phone.dispose();
  });

  it("ended clears the held index, so the next joined view is Ready", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 2 });
    s.fake.emitEnded();
    s.fake.emitJoined();
    expect(s.view.textContent).toContain("I'm ready");
    expect(positionOf(s.view)).not.toBe("3rd in the row");
    phone.dispose();
  });

  it("a second snag cancels the first timer and restarts the 1000 ms wait", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    s.fake.emitPrivate({ k: "snag" });
    s.timer.advance(600);
    s.fake.emitPrivate({ k: "snag" });
    expect(s.signal).toHaveBeenCalledTimes(2);
    s.timer.advance(600); // 1200 ms after the first snag, 600 ms after the second
    expect(s.view.querySelector("h2")?.textContent).toBe("Snagged!");
    s.timer.advance(400);
    expect(positionOf(s.view)).toBe("1st in the row");
    phone.dispose();
  });

  it("a ghost-index during Snagged shows Play and cancels the timer", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    s.fake.emitPrivate({ k: "snag" });
    s.fake.emitPrivate({ k: "ghost-index", ghost: 1 });
    expect(positionOf(s.view)).toBe("2nd in the row");
    s.timer.advance(SNAG_MS);
    expect(positionOf(s.view)).toBe("2nd in the row");
    expect(s.view.textContent).not.toContain("Snagged!");
    expect(s.timer.liveCount()).toBe(0);
    phone.dispose();
  });

  it("a lobby phase during Snagged cancels the timer and keeps Ready", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "snag" });
    s.fake.emitPrivate({ k: "phase", ph: "lobby" });
    s.timer.advance(SNAG_MS);
    expect(s.view.textContent).toContain("You are a ghost");
    expect(s.view.textContent).not.toContain("Snagged!");
    phone.dispose();
  });

  it("dispose cancels the snag timer, so no view is drawn afterwards", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "snag" });
    phone.dispose();
    expect(s.timer.liveCount()).toBe(0);
    s.timer.advance(SNAG_MS);
    expect(s.view.childElementCount).toBe(0);
  });
});

describe("watch and round end", () => {
  it("a watch message shows the watch text", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "watch" });
    expect(s.view.textContent).toBe("You are watching this round");
    phone.dispose();
  });

  it("an ESCAPED round end shows Escaped! with the distance and snags", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    s.fake.emitPrivate({ k: "round-end", outcome: "ESCAPED", distance: 42.9, snags: 3 });
    expect(s.view.querySelector("h2")?.textContent).toBe("Escaped!");
    expect(s.view.querySelector(".end-distance")?.textContent).toBe("42 m run");
    expect(s.view.querySelector(".end-snags")?.textContent).toBe("3 snags");
    phone.dispose();
  });

  it("a LOST round end shows Caught!", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "round-end", outcome: "LOST", distance: 7, snags: 0 });
    expect(s.view.querySelector("h2")?.textContent).toBe("Caught!");
    phone.dispose();
  });

  it("NaN and string distance or snags values show 0", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "round-end", outcome: "ESCAPED", distance: Number.NaN, snags: "2" });
    expect(s.view.querySelector(".end-distance")?.textContent).toBe("0 m run");
    expect(s.view.querySelector(".end-snags")?.textContent).toBe("0 snags");
    phone.dispose();
  });

  it("markup in a message is shown as literal text and creates no elements", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "round-end", outcome: "ESCAPED", distance: "<img src=x>", snags: "<b>1</b>" });
    expect(s.view.querySelector(".end-distance")?.textContent).toBe("0 m run");
    expect(s.view.querySelectorAll("img, b")).toHaveLength(0);
    phone.dispose();
  });

  it("dispose after the End view clears it, and no view is drawn afterwards", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "round-end", outcome: "ESCAPED", distance: 5, snags: 1 });
    phone.dispose();
    expect(s.view.childElementCount).toBe(0);
    s.fake.emitPrivate({ k: "watch" });
    s.fake.emitPrivate({ k: "round-end", outcome: "LOST", distance: 1, snags: 1 });
    s.fake.emitPrivate({ k: "snag" });
    expect(s.view.childElementCount).toBe(0);
  });
});

describe("preparePhonePage", () => {
  it("calls ensureFonts and injectPhoneStyle once each, with the document", () => {
    preparePhonePage(document);
    expect(ensureFonts).toHaveBeenCalledTimes(1);
    expect(ensureFonts).toHaveBeenCalledWith(document);
    expect(injectPhoneStyle).toHaveBeenCalledTimes(1);
    expect(injectPhoneStyle).toHaveBeenCalledWith(document);
  });
});

describe("full phone check", () => {
  it("runs ghost-index, snag, round-end and lobby in order and shows each view", () => {
    const s = setup("denied");
    const phone = mountWith(s);

    s.fake.emitPrivate({ k: "ghost-index", ghost: 2 });
    expect(positionOf(s.view)).toBe("3rd in the row");

    s.fake.emitPrivate({ k: "snag" });
    expect(s.view.querySelector("h2")?.textContent).toBe("Snagged!");
    expect(s.view.textContent).toContain("The team is hauling you over");
    s.timer.advance(1000);
    expect(positionOf(s.view)).toBe("3rd in the row"); // the held Ghost_Index returns the Phone to Play

    s.fake.emitPrivate({ k: "round-end", outcome: "ESCAPED", distance: 42.9, snags: 3 });
    expect(s.view.querySelector("h2")?.textContent).toBe("Escaped!");
    expect(s.view.querySelector(".end-distance")?.textContent).toBe("42 m run");
    expect(s.view.querySelector(".end-snags")?.textContent).toBe("3 snags");

    s.fake.emitPrivate({ k: "phase", ph: "lobby" });
    expect(s.view.textContent).toContain("You are a ghost");
    phone.dispose();
  });
});

describe("ghost-run clips", () => {
  it("snag plays behind-you once, with the buzz, thud and flash (3.1)", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "snag" });
    expect(s.clips.played).toEqual(["behind-you"]);
    expect(s.signal).toHaveBeenCalledTimes(1);
    phone.dispose();
  });

  it("the first ghost-index while none is held plays wind (3.2)", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 2 });
    expect(s.clips.played).toEqual(["wind"]);
    phone.dispose();
  });

  it("a ghost-index while one is already held plays no clip (3.2)", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 2 });
    s.clips.played.length = 0;
    s.fake.emitPrivate({ k: "ghost-index", ghost: 3 });
    expect(s.clips.played).toEqual([]);
    phone.dispose();
  });

  it("a ghost-index after a lobby phase plays wind again, because no index is held (3.2)", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    s.fake.emitPrivate({ k: "ghost-index", ghost: 0 });
    s.fake.emitPrivate({ k: "phase", ph: "lobby" });
    s.clips.played.length = 0;
    s.fake.emitPrivate({ k: "ghost-index", ghost: 1 });
    expect(s.clips.played).toEqual(["wind"]);
    phone.dispose();
  });
});
