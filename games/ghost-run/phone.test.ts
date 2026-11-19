// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { Json } from "../../kit/sync/messages.ts";
import type { LinkEvent } from "../../kit/sync/phone-link.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectPhoneStyle } from "./look/phone-style.ts";
import { GHOST_COLOURS, mountGhostRunPhone, preparePhonePage } from "./phone.ts";
import type { GhostRunPhoneParts } from "./phone.ts";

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
  };
}

function setup(grant: GhostRunPhoneParts["grants"]["shake"]) {
  const fake = fakeLink();
  const view = document.createElement("div");
  const signal = vi.fn();
  return { fake, view, signal, grant };
}

function mountWith(s: ReturnType<typeof setup>) {
  return mountGhostRunPhone({
    doc: document,
    win: window,
    link: s.fake.link,
    view: s.view,
    grants: { shake: s.grant },
    signal: s.signal,
    now: () => performance.now(),
    setTimer: () => () => {},
  });
}

describe("mountGhostRunPhone", () => {
  it("ghost-index for indexes 0 to 3 shows the number and a box, and the four colours differ", () => {
    const s = setup("denied");
    const phone = mountWith(s);
    const colours: string[] = [];

    for (let ghost = 0; ghost < 4; ghost += 1) {
      s.fake.emitPrivate({ k: "ghost-index", ghost, seats: 4 });
      const box = s.view.querySelector<HTMLElement>(".ghost-box");
      expect(box, `box for ghost ${ghost}`).not.toBeNull();
      expect(box?.textContent).toBe(String(ghost));
      expect(box?.style.backgroundColor).not.toBe("");
      colours.push(box?.style.backgroundColor ?? "");
    }

    expect(new Set(colours).size).toBe(4);
    expect(new Set(GHOST_COLOURS).size).toBe(4);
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

  it("setInput is not called before the mount, and is called with [jump, modeCode] after the input moves", () => {
    const s = setup("denied");
    expect(s.fake.inputs).toEqual([]);

    const phone = mountWith(s);
    // With no motion grant the flick input runs in tap mode (modeCode 1) and starts at jump 0.
    expect(s.fake.inputs[0]).toEqual([0, 1]);

    document.dispatchEvent(new Event("pointerdown"));
    expect(s.fake.inputs).toContainEqual([1, 1]);
    phone.dispose();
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
