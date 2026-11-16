import { describe, expect, it } from "vitest";
import { FLASH_COLOUR, FLASH_MS, createFlash, mountFlash } from "./flash.ts";

function fakeTimer() {
  let now = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  let next = 0;
  return {
    setTimer(ms: number, fn: () => void) {
      const id = next++;
      pending.set(id, { at: now + ms, fn });
      return () => {
        pending.delete(id);
      };
    },
    advanceTo(t: number) {
      while (true) {
        const due = [...pending.entries()].filter(([, p]) => p.at <= t).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = t;
    },
    get pending() {
      return pending.size;
    },
  };
}

function setup() {
  const timer = fakeTimer();
  const log: string[] = [];
  const flash = createFlash({ show: () => log.push("show"), hide: () => log.push("hide") }, timer.setTimer);
  return { timer, log, flash };
}

describe("flash", () => {
  it("shows at once and hides at 300 ms", () => {
    const { timer, log, flash } = setup();
    flash.show();
    expect(FLASH_MS).toBe(300);
    expect(log).toEqual(["show"]);
    timer.advanceTo(299);
    expect(log).toEqual(["show"]);
    timer.advanceTo(300);
    expect(log).toEqual(["show", "hide"]);
  });

  it("a second signal at 200 ms keeps it shown until 500 ms with no hide between", () => {
    const { timer, log, flash } = setup();
    flash.show();
    timer.advanceTo(200);
    flash.show();
    timer.advanceTo(499);
    expect(log).toEqual(["show", "show"]);
    timer.advanceTo(500);
    expect(log).toEqual(["show", "show", "hide"]);
  });

  it("dispose cancels the pending hide", () => {
    const { timer, log, flash } = setup();
    flash.show();
    flash.dispose();
    expect(timer.pending).toBe(0);
    timer.advanceTo(1000);
    expect(log).toEqual(["show"]);
  });

  it("mountFlash builds a hidden, click-through layer toggled by style.display", () => {
    const el = { className: "", style: { cssText: "", display: "" }, setAttribute() {} };
    let css = "";
    Object.defineProperty(el.style, "cssText", {
      get: () => css,
      set: (v: string) => {
        css = v;
        el.style.display = /display:\s*([a-z]+)/.exec(v)?.[1] ?? "";
      },
    });
    const doc = { createElement: () => el } as unknown as Document;
    const { element, view } = mountFlash(doc);
    expect(element.style.display).toBe("none");
    expect(css).toContain("pointer-events:none");
    expect(css).toContain("z-index:1001");
    expect(css).toContain(FLASH_COLOUR);
    expect(css).toContain(`background:var(--signal-flash-bg, ${FLASH_COLOUR})`);
    view.show();
    expect(element.style.display).toBe("block");
    view.hide();
    expect(element.style.display).toBe("none");
  });
});
