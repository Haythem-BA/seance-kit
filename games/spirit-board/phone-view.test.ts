import { describe, expect, it } from "vitest";
import type { Json } from "../../kit/sync/messages.ts";
import { nextPhoneView } from "./phone-view.ts";
import type { PhoneView } from "./phone-view.ts";

const waiting: PhoneView = { v: "waiting" };
const seer: PhoneView = { v: "roles", roles: ["seer"], clues: [{ t: "old" }] };
const medium: PhoneView = { v: "roles", roles: ["medium"], clues: [] };
const keeper: PhoneView = { v: "roles", roles: ["keeper"], clues: [] };
const guide: PhoneView = { v: "roles", roles: ["guide"], clues: [] };
const watch: PhoneView = { v: "watch" };
const end: PhoneView = { v: "end", res: "won", name: "OTTO" };
const none = { rebuild: false, signal: false, pulse: false, cluesChanged: false };

describe("nextPhoneView", () => {
  it("joined: waiting and rebuild, from any view (10.1)", () => {
    for (const v of [waiting, seer, watch, end]) {
      expect(nextPhoneView(v, { e: "joined" })).toEqual({ ...none, view: waiting, rebuild: true });
    }
  });

  it("private roles: roles view with the clues or none, rebuild (10.2)", () => {
    expect(nextPhoneView(waiting, { e: "private", p: { k: "roles", r: ["guide", "keeper"] } })).toEqual({
      ...none,
      view: { v: "roles", roles: ["guide", "keeper"], clues: [] },
      rebuild: true,
    });
    expect(nextPhoneView(watch, { e: "private", p: { k: "roles", r: ["seer"], c: [{ t: "a" }, { t: "b", f: 1 }], n: 1, m: 5 } })).toEqual({
      ...none,
      view: { v: "roles", roles: ["seer"], clues: [{ t: "a" }, { t: "b", f: 1 }] },
      rebuild: true,
    });
  });

  it("private roles without the Seer drops the old clues; a stray `c` makes the message unreadable (10.2, 10.10, 10.11)", () => {
    const s = nextPhoneView(seer, { e: "private", p: { k: "roles", r: ["guide", "keeper"] } });
    expect(s.view).toEqual({ v: "roles", roles: ["guide", "keeper"], clues: [] });
    expect(s.rebuild).toBe(true);
    const stray = { k: "roles", r: ["guide", "keeper"], c: [{ t: "stray" }], n: 1, m: 5 };
    expect(nextPhoneView(seer, { e: "private", p: stray })).toEqual({ ...none, view: seer });
    const later = nextPhoneView(s.view, { e: "private", p: { k: "clues", c: [{ t: "late" }], n: 1, m: 5 } });
    expect(later).toEqual({ ...none, view: s.view });
  });

  it("private roles again in a Role_View rebuilds (10.9)", () => {
    const s = nextPhoneView(seer, { e: "private", p: { k: "roles", r: ["seer"], c: [{ t: "new" }], n: 1, m: 5 } });
    expect(s.rebuild).toBe(true);
    expect(s.view).toEqual({ v: "roles", roles: ["seer"], clues: [{ t: "new" }] });
  });

  it("private watch: watch view, rebuild (10.5)", () => {
    expect(nextPhoneView(seer, { e: "private", p: { k: "watch" } })).toEqual({ ...none, view: watch, rebuild: true });
  });

  it("private clues while the Seer is held: new clues, cluesChanged, no rebuild (10.10)", () => {
    const both: PhoneView = { v: "roles", roles: ["seer", "medium"], clues: [{ t: "old" }] };
    expect(nextPhoneView(both, { e: "private", p: { k: "clues", c: [{ t: "x" }, { t: "y", f: 1 }], n: 2, m: 5 } })).toEqual({
      ...none,
      view: { v: "roles", roles: ["seer", "medium"], clues: [{ t: "x" }, { t: "y", f: 1 }] },
      cluesChanged: true,
    });
  });

  it("private signal while the Medium is held: unchanged, signal (10.3)", () => {
    expect(nextPhoneView(medium, { e: "private", p: { k: "signal" } })).toEqual({ ...none, view: medium, signal: true });
  });

  it("private beat while the Keeper is held: unchanged, pulse (10.4)", () => {
    expect(nextPhoneView(keeper, { e: "private", p: { k: "beat" } })).toEqual({ ...none, view: keeper, pulse: true });
  });

  it("phase lobby, private or broadcast: waiting, rebuild (10.7)", () => {
    for (const e of ["private", "broadcast"] as const) {
      expect(nextPhoneView(end, { e, p: { k: "phase", ph: "lobby" } })).toEqual({ ...none, view: waiting, rebuild: true });
    }
  });

  it("phase won or lost, private or broadcast: end view with the name, rebuild (10.6)", () => {
    for (const e of ["private", "broadcast"] as const) {
      expect(nextPhoneView(keeper, { e, p: { k: "phase", ph: "lost", name: "EDITH" } })).toEqual({
        ...none,
        view: { v: "end", res: "lost", name: "EDITH" },
        rebuild: true,
      });
      expect(nextPhoneView(seer, { e, p: { k: "phase", ph: "won", name: "OTTO" } }).view).toEqual({
        v: "end",
        res: "won",
        name: "OTTO",
      });
    }
  });

  it("signal in the wrong view is ignored (10.11)", () => {
    for (const v of [waiting, watch, end, guide, keeper, seer]) {
      expect(nextPhoneView(v, { e: "private", p: { k: "signal" } })).toEqual({ ...none, view: v });
    }
  });

  it("beat in the wrong view is ignored (10.11)", () => {
    for (const v of [waiting, watch, end, guide, medium, seer]) {
      expect(nextPhoneView(v, { e: "private", p: { k: "beat" } })).toEqual({ ...none, view: v });
    }
  });

  it("clues in the wrong view are ignored (10.11)", () => {
    for (const v of [waiting, watch, end, guide, medium, keeper]) {
      expect(nextPhoneView(v, { e: "private", p: { k: "clues", c: [{ t: "x" }], n: 1, m: 5 } })).toEqual({ ...none, view: v });
    }
  });

  it("broadcast roles, watch, clues, signal and beat are ignored (10.11)", () => {
    const msgs: Json[] = [
      { k: "roles", r: ["medium"] },
      { k: "watch" },
      { k: "clues", c: [{ t: "x" }], n: 1, m: 5 },
      { k: "signal" },
      { k: "beat" },
    ];
    for (const p of msgs) {
      for (const v of [waiting, seer, medium, keeper]) {
        expect(nextPhoneView(v, { e: "broadcast", p })).toEqual({ ...none, view: v });
      }
    }
  });

  it("an unreadable payload keeps the view and sets no flag (10.11)", () => {
    const bad: Json[] = [null, 7, "signal", [], { k: "nope" }, { k: "signal", x: 1 }, { k: "roles", r: ["ghost"] }, { k: "phase", ph: "won" }];
    for (const p of bad) {
      for (const v of [waiting, seer, medium, keeper]) {
        expect(nextPhoneView(v, { e: "private", p })).toEqual({ ...none, view: v });
      }
    }
  });
});
