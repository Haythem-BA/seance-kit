import { describe, expect, it } from "vitest";
import { TAP_HAPTIC_MS, createTapHaptic, mountSwitchHaptic } from "./haptic.ts";

// Minimal fake DOM: enough for mountSwitchHaptic.
function fakeDoc() {
  const make = (tag: string) => {
    const el = {
      tag,
      type: "",
      style: { cssText: "" },
      attrs: {} as Record<string, string>,
      children: [] as unknown[],
      clicks: 0,
      setAttribute(k: string, v: string) {
        el.attrs[k] = v;
      },
      append(...c: unknown[]) {
        el.children.push(...c);
      },
      click() {
        el.clicks++;
      },
    };
    return el;
  };
  const body = make("body");
  const doc = { createElement: make, body } as unknown as Document;
  return { doc, body };
}

describe("createTapHaptic", () => {
  it("vibrates 20 ms and does not click the switch when vibrate exists", () => {
    const calls: number[] = [];
    let clicks = 0;
    createTapHaptic({
      vibrate: (ms) => (calls.push(ms), true),
      clickSwitch: () => void clicks++,
    }).run();
    expect(TAP_HAPTIC_MS).toBe(20);
    expect(calls).toEqual([20]);
    expect(clicks).toBe(0);
  });

  it("clicks the switch once when vibrate is missing", () => {
    let clicks = 0;
    createTapHaptic({ vibrate: null, clickSwitch: () => void clicks++ }).run();
    expect(clicks).toBe(1);
  });

  it("catches a throwing vibrate", () => {
    const h = createTapHaptic({
      vibrate: () => {
        throw new Error("no");
      },
      clickSwitch: () => {},
    });
    expect(() => h.run()).not.toThrow();
  });

  it("catches a throwing clickSwitch", () => {
    const h = createTapHaptic({
      vibrate: null,
      clickSwitch: () => {
        throw new Error("no");
      },
    });
    expect(() => h.run()).not.toThrow();
  });
});

describe("mountSwitchHaptic", () => {
  it("appends one hidden, aria-hidden label with a switch checkbox to body", () => {
    const { doc, body } = fakeDoc();
    mountSwitchHaptic(doc);
    expect(body.children).toHaveLength(1);
    const label = body.children[0] as ReturnType<typeof fakeDoc>["body"];
    expect(label.tag).toBe("label");
    expect(label.attrs["aria-hidden"]).toBe("true");
    expect(label.style.cssText).toContain("opacity:0");
    expect(label.style.cssText).toContain("pointer-events:none");
    expect(label.style.cssText).not.toContain("display");
    const input = label.children[0] as ReturnType<typeof fakeDoc>["body"];
    expect(input.tag).toBe("input");
    expect(input.type).toBe("checkbox");
    expect("switch" in input.attrs).toBe(true);
  });

  it("clickSwitch clicks the label", () => {
    const { doc, body } = fakeDoc();
    mountSwitchHaptic(doc).clickSwitch();
    expect((body.children[0] as { clicks: number }).clicks).toBe(1);
  });
});
