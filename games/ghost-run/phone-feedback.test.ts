// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createFeedback } from "../../kit/outputs/feedback.ts";
import type { Feedback } from "../../kit/outputs/feedback.ts";
import type { BuzzPattern, SoundName } from "../../kit/outputs/feedback-sounds.ts";
import { HAPPY_BUZZ_PATTERN, LOW_BUZZ_PATTERN, SNAG_BUZZ_PATTERN } from "../../kit/outputs/feedback-sounds.ts";
import type { Json } from "../../kit/sync/messages.ts";
import type { LinkEvent } from "../../kit/sync/phone-link.ts";
import { mountGhostRunPhone } from "./phone.ts";
import type { GhostRunPhoneParts } from "./phone.ts";

// A link that lets the test emit private messages to the phone.
function fakeLink() {
  const listeners = new Set<(ev: LinkEvent) => void>();
  return {
    link: {
      on(fn: (ev: LinkEvent) => void) {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      setInput() {},
    },
    emitPrivate(p: Json) {
      for (const fn of listeners) fn({ e: "private", p });
    },
  };
}

function momentsSpy() {
  return { buzz: vi.fn<(pattern: BuzzPattern) => void>(), sound: vi.fn<(name: SoundName) => void>() };
}

function mountWith(moments: Feedback, signal = vi.fn()) {
  const fake = fakeLink();
  const view = document.createElement("div");
  const parts: GhostRunPhoneParts = {
    doc: document,
    win: window,
    link: fake.link,
    view,
    grants: { shake: "denied" },
    signal,
    moments,
    clips: { play: () => false },
    audio: { isRunning: () => false, play: () => {} },
    now: () => 0,
    setTimer: () => () => {},
  };
  const phone = mountGhostRunPhone(parts);
  return { fake, signal, phone };
}

describe("snag moments", () => {
  it("snag calls buzz([100]) and sound(\"thud\") (3.1)", () => {
    const moments = momentsSpy();
    const { fake, phone } = mountWith(moments);
    fake.emitPrivate({ k: "snag" });
    expect(moments.buzz).toHaveBeenCalledTimes(1);
    expect(moments.buzz).toHaveBeenCalledWith(SNAG_BUZZ_PATTERN);
    expect(SNAG_BUZZ_PATTERN).toEqual([100]);
    expect(moments.sound).toHaveBeenCalledTimes(1);
    expect(moments.sound).toHaveBeenCalledWith("thud");
    phone.dispose();
  });

  it("the flash still shows while muted: signal runs once and no buzz or sound plays (2.4)", () => {
    const vibrate = vi.fn(() => true);
    const play = vi.fn();
    const muted = createFeedback({ vibrate, audio: { isRunning: () => true, play }, muted: () => true });
    const signal = vi.fn();
    const { fake, phone } = mountWith(muted, signal);
    fake.emitPrivate({ k: "snag" });
    expect(signal).toHaveBeenCalledTimes(1);
    expect(signal).toHaveBeenCalledWith(null);
    expect(vibrate).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    phone.dispose();
  });
});

describe("clean moment", () => {
  it("clean calls sound(\"tick\") once and no buzz (3.2)", () => {
    const moments = momentsSpy();
    const { fake, signal, phone } = mountWith(moments);
    fake.emitPrivate({ k: "clean" });
    expect(moments.sound).toHaveBeenCalledTimes(1);
    expect(moments.sound).toHaveBeenCalledWith("tick");
    expect(moments.buzz).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
    phone.dispose();
  });
});

describe("round-end moments", () => {
  it("ESCAPED calls the happy buzz and sound(\"chime\") (3.3)", () => {
    const moments = momentsSpy();
    const { fake, phone } = mountWith(moments);
    fake.emitPrivate({ k: "round-end", outcome: "ESCAPED", distance: 10, snags: 0 });
    expect(moments.buzz).toHaveBeenCalledTimes(1);
    expect(moments.buzz).toHaveBeenCalledWith(HAPPY_BUZZ_PATTERN);
    expect(moments.sound).toHaveBeenCalledTimes(1);
    expect(moments.sound).toHaveBeenCalledWith("chime");
    phone.dispose();
  });

  it("LOST calls buzz([600]) and sound(\"moan\") (3.4)", () => {
    const moments = momentsSpy();
    const { fake, phone } = mountWith(moments);
    fake.emitPrivate({ k: "round-end", outcome: "LOST", distance: 10, snags: 2 });
    expect(moments.buzz).toHaveBeenCalledTimes(1);
    expect(moments.buzz).toHaveBeenCalledWith(LOW_BUZZ_PATTERN);
    expect(LOW_BUZZ_PATTERN).toEqual([600]);
    expect(moments.sound).toHaveBeenCalledTimes(1);
    expect(moments.sound).toHaveBeenCalledWith("moan");
    phone.dispose();
  });

  it("any other outcome plays nothing (3.5)", () => {
    const moments = momentsSpy();
    const { fake, phone } = mountWith(moments);
    fake.emitPrivate({ k: "round-end", outcome: "DRAW", distance: 1, snags: 1 });
    fake.emitPrivate({ k: "round-end" });
    expect(moments.buzz).not.toHaveBeenCalled();
    expect(moments.sound).not.toHaveBeenCalled();
    phone.dispose();
  });
});
