// Feature: controller (Tap_Input examples)
import { describe, expect, it } from "vitest";
import { createTapInput, mountTapInput } from "./tap-input.ts";
import type { TapInputDeps } from "./tap-input.ts";
import type { TapEvent } from "./events.ts";

function setup(result: "sent" | "not sent" = "sent", throws = false) {
  const log: string[] = [];
  const sent: TapEvent[] = [];
  const deps: TapInputDeps = {
    sendEvent: (p) => {
      sent.push(p);
      log.push("send");
      if (throws) throw new Error("link broke");
      return result;
    },
    feedback: {
      controllerTap: (withSound) => {
        log.push(`feedback:${withSound}`);
      },
    },
  };
  return { deps, log, sent };
}

describe("createTapInput", () => {
  it("one tap sends one tap event, then gives feedback with sound", () => {
    const { deps, log, sent } = setup();
    createTapInput(deps).tap();
    expect(sent).toEqual([{ k: "tap" }]);
    expect(log).toEqual(["send", "feedback:true"]);
  });

  it("a 'not sent' result still gives feedback and the next tap sends again", () => {
    const { deps, log, sent } = setup("not sent");
    const input = createTapInput(deps);
    input.tap();
    input.tap();
    expect(sent).toHaveLength(2);
    expect(log).toEqual(["send", "feedback:true", "send", "feedback:true"]);
  });

  it("a throwing sendEvent still gives feedback", () => {
    const { deps, log } = setup("sent", true);
    expect(() => createTapInput(deps).tap()).not.toThrow();
    expect(log).toEqual(["send", "feedback:true"]);
  });

  it("three taps 0 ms apart send three times", () => {
    const { deps, sent, log } = setup();
    const input = createTapInput(deps);
    input.tap();
    input.tap();
    input.tap();
    expect(sent).toEqual([{ k: "tap" }, { k: "tap" }, { k: "tap" }]);
    expect(log.filter((l) => l === "feedback:true")).toHaveLength(3);
  });
});

describe("createTapInput sound (20.1)", () => {
  it("passes the chosen sound to controllerTap; none passes undefined", () => {
    const got: unknown[] = [];
    const base = { sendEvent: () => "sent" as const };
    const mine = { wave: "sine" as const, hz: 200, peak: 0.2, attackMs: 5, releaseMs: 50 };
    createTapInput({ ...base, feedback: { controllerTap: (_w, s) => void got.push(s) }, sound: mine }).tap();
    createTapInput({ ...base, feedback: { controllerTap: (_w, s) => void got.push(s) } }).tap();
    expect(got).toEqual([mine, undefined]);
  });
});
describe("mountTapInput", () => {
  function fakeDoc() {
    const handlers = new Map<string, Array<() => void>>();
    const el = {
      type: "",
      className: "",
      textContent: "",
      disabled: false,
      style: { cssText: "" },
      addEventListener(type: string, fn: () => void) {
        handlers.set(type, [...(handlers.get(type) ?? []), fn]);
      },
    };
    const doc = { createElement: () => el } as unknown as Document;
    return { doc, el, handlers };
  }

  it("builds a manipulation-friendly button that is never disabled and sends on click", () => {
    const d = fakeDoc();
    const { deps, sent, log } = setup();
    const { element } = mountTapInput(d.doc, deps);
    expect(element.type).toBe("button");
    expect(element.style.cssText).toContain("touch-action:manipulation");
    for (const fn of d.handlers.get("click") ?? []) fn();
    expect(sent).toEqual([{ k: "tap" }]);
    expect(log).toEqual(["send", "feedback:true"]);
    expect(element.disabled).toBe(false);
  });
});
