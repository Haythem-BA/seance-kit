import { describe, expect, it } from "vitest";
import type { Json } from "../../../kit/sync/messages.ts";
import { clueSetsDiffer, newFakeClue, nextPhoneView } from "./phone-view.ts";
import type { PhoneView, SeerSet } from "./phone-view.ts";

const waiting: PhoneView = { v: "waiting" };
const oldSet: SeerSet = { n: 1, m: 5, clues: [{ t: "old" }] };
const seer: PhoneView = { v: "roles", roles: ["seer"], seer: oldSet };
const medium: PhoneView = { v: "roles", roles: ["medium"], seer: null };
const keeper: PhoneView = { v: "roles", roles: ["keeper"], seer: null };
const guide: PhoneView = { v: "roles", roles: ["guide"], seer: null };
const watch: PhoneView = { v: "watch" };
const end: PhoneView = { v: "end", res: "won", name: "OTTO" };
const none = { rebuild: false, signal: false, pulse: false, blink: false, sting: false, whisper: false, scareBuzz: false, win: false, intensity: null };

describe("nextPhoneView", () => {
  it("joined: waiting and rebuild, from any view (10.1)", () => {
    for (const v of [waiting, seer, watch, end]) {
      expect(nextPhoneView(v, { e: "joined" })).toEqual({ ...none, view: waiting, rebuild: true });
    }
  });

  it("private roles: roles view with the clues or none, rebuild (10.2)", () => {
    expect(nextPhoneView(waiting, { e: "private", p: { k: "roles", r: ["guide", "keeper"] } })).toEqual({
      ...none,
      view: { v: "roles", roles: ["guide", "keeper"], seer: null },
      rebuild: true,
    });
    expect(nextPhoneView(watch, { e: "private", p: { k: "roles", r: ["seer"], c: [{ t: "a" }, { t: "b", f: 1 }], n: 1, m: 5 } })).toEqual({
      ...none,
      view: { v: "roles", roles: ["seer"], seer: { n: 1, m: 5, clues: [{ t: "a" }, { t: "b", f: 1 }] } },
      rebuild: true,
      blink: true,
      whisper: true,
    });
  });

  it("private roles without the Seer drops the old clues; a stray `c` makes the message unreadable (10.2, 10.10, 10.11)", () => {
    const s = nextPhoneView(seer, { e: "private", p: { k: "roles", r: ["guide", "keeper"] } });
    expect(s.view).toEqual({ v: "roles", roles: ["guide", "keeper"], seer: null });
    expect(s.blink).toBe(false);
    expect(s.rebuild).toBe(true);
    const stray = { k: "roles", r: ["guide", "keeper"], c: [{ t: "stray" }], n: 1, m: 5 };
    expect(nextPhoneView(seer, { e: "private", p: stray })).toEqual({ ...none, view: seer });
    const later = nextPhoneView(s.view, { e: "private", p: { k: "clues", c: [{ t: "late" }], n: 1, m: 5 } });
    expect(later).toEqual({ ...none, view: s.view });
  });

  it("private roles with other Roles in a Role_View rebuilds (10.9)", () => {
    const s = nextPhoneView(seer, { e: "private", p: { k: "roles", r: ["seer", "keeper"], c: [{ t: "new" }], n: 1, m: 5 } });
    expect(s.rebuild).toBe(true);
    expect(s.view).toEqual({ v: "roles", roles: ["seer", "keeper"], seer: { n: 1, m: 5, clues: [{ t: "new" }] } });
    expect(s.blink).toBe(true);
  });

  it("private watch: watch view, rebuild (10.5)", () => {
    expect(nextPhoneView(seer, { e: "private", p: { k: "watch" } })).toEqual({ ...none, view: watch, rebuild: true });
  });

  it("private clues while the Seer is held: the Clue_Set replaces the shown one, blink, no rebuild (10.10, 6.15)", () => {
    const both: PhoneView = { v: "roles", roles: ["seer", "medium"], seer: { n: 1, m: 5, clues: [{ t: "old" }, { t: "gone" }] } };
    expect(nextPhoneView(both, { e: "private", p: { k: "clues", c: [{ t: "x" }, { t: "y", f: 1 }], n: 2, m: 5 } })).toEqual({
      ...none,
      view: { v: "roles", roles: ["seer", "medium"], seer: { n: 2, m: 5, clues: [{ t: "x" }, { t: "y", f: 1 }] } },
      blink: true,
      whisper: true,
    });
  });

  describe("the Clue_Blink decision", () => {
    const a = { t: "a" };
    const b = { t: "b", f: 1 as const };
    const rolesMsg = (c: unknown, n = 1): Json => ({ k: "roles", r: ["seer"], c, n, m: 5 }) as Json;
    const cluesMsg = (c: unknown, n = 1): Json => ({ k: "clues", c, n, m: 5 }) as Json;
    const shown = (n: number, clues: SeerSet["clues"]): PhoneView => ({ v: "roles", roles: ["seer"], seer: { n, m: 5, clues } });

    it("the first Clue_Set after the Roles arrive blinks (6.15)", () => {
      const s = nextPhoneView(waiting, { e: "private", p: rolesMsg([a, b]) });
      expect(s.blink).toBe(true);
      expect(s.rebuild).toBe(true);
      expect(s.view).toEqual(shown(1, [a, b]));
    });

    it("the same clue texts with another n blink (6.15)", () => {
      const s = nextPhoneView(shown(1, [a, b]), { e: "private", p: cluesMsg([a, b], 2) });
      expect(s).toEqual({ ...none, view: shown(2, [a, b]), blink: true });
    });

    it("a changed length, text, Fake mark or order blinks (6.15)", () => {
      const from = shown(1, [a, b]);
      const changed: SeerSet["clues"][] = [[a], [a, b, { t: "c" }], [a, { t: "B", f: 1 as const }], [a, { t: "b" }], [b, a]];
      for (const c of changed) {
        const s = nextPhoneView(from, { e: "private", p: cluesMsg(c) });
        expect(s.blink).toBe(true);
        expect(s.rebuild).toBe(false);
        expect(s.view).toEqual(shown(1, c));
      }
    });

    it("the identical Clue_Set again, as clues or as a roles reply, changes nothing (6.17, 10.9)", () => {
      const from = shown(3, [a, b]);
      expect(nextPhoneView(from, { e: "private", p: cluesMsg([a, b], 3) })).toEqual({ ...none, view: from });
      expect(nextPhoneView(from, { e: "private", p: rolesMsg([a, b], 3) })).toEqual({ ...none, view: from });
    });

    it("a roles reply with the same Roles and another Clue_Set blinks without a rebuild (10.9, 6.15)", () => {
      const s = nextPhoneView(shown(1, [a]), { e: "private", p: rolesMsg([b], 2) });
      expect(s).toEqual({ ...none, view: shown(2, [b]), blink: true, whisper: true });
    });

    it("after joined the next Clue_Set blinks again (6.15)", () => {
      const from = shown(1, [a, b]);
      const back = nextPhoneView(from, { e: "joined" }).view;
      expect(nextPhoneView(back, { e: "private", p: rolesMsg([a, b]) }).blink).toBe(true);
    });

    it("a Clue_Set keeps no earlier Clue (10.10)", () => {
      const s = nextPhoneView(shown(1, [a, b]), { e: "private", p: cluesMsg([{ t: "z" }], 2) });
      expect(JSON.stringify(s.view)).not.toContain('"a"');
      expect(JSON.stringify(s.view)).not.toContain('"b"');
    });

    it("clues without the Seer Role are ignored (10.11)", () => {
      for (const v of [waiting, watch, end, guide, medium, keeper]) {
        expect(nextPhoneView(v, { e: "private", p: cluesMsg([a]) })).toEqual({ ...none, view: v });
      }
    });

    it("clueSetsDiffer compares by value", () => {
      expect(clueSetsDiffer(null, { n: 1, m: 5, clues: [] })).toBe(true);
      expect(clueSetsDiffer({ n: 1, m: 5, clues: [a, b] }, { n: 1, m: 5, clues: [{ t: "a" }, { t: "b", f: 1 }] })).toBe(false);
      expect(clueSetsDiffer({ n: 1, m: 5, clues: [a] }, { n: 1, m: 6, clues: [a] })).toBe(true);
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
        scareBuzz: true,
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

  it("broadcast wrong sets sting in a Role_View and the Watcher_View only (20.6, 20.11)", () => {
    for (const v of [seer, medium, keeper, guide, watch]) {
      expect(nextPhoneView(v, { e: "broadcast", p: { k: "wrong" } })).toEqual({ ...none, view: v, sting: true });
    }
    for (const v of [waiting, end]) {
      expect(nextPhoneView(v, { e: "broadcast", p: { k: "wrong" } })).toEqual({ ...none, view: v });
    }
    expect(nextPhoneView(guide, { e: "private", p: { k: "wrong" } })).toEqual({ ...none, view: guide });
  });

  it("private intensity reports i / 20 in any view and changes no view (20.4, 20.11)", () => {
    for (const v of [waiting, seer, medium, guide, watch, end]) {
      expect(nextPhoneView(v, { e: "private", p: { k: "intensity", i: 5 } })).toEqual({ ...none, view: v, intensity: 0.25 });
    }
    expect(nextPhoneView(guide, { e: "broadcast", p: { k: "intensity", i: 5 } })).toEqual({ ...none, view: guide });
  });

  it("private roles with i reports i / 20 (20.4)", () => {
    const s = nextPhoneView(waiting, { e: "private", p: { k: "roles", r: ["guide"], i: 20 } });
    expect(s).toEqual({ ...none, view: guide, rebuild: true, intensity: 1 });
  });

  it("the first Clue_Set with a Fake_Clue sets whisper, the same set again does not (20.3)", () => {
    const fake: Json = [{ t: "a" }, { t: "b", f: 1 }];
    const first = nextPhoneView(waiting, { e: "private", p: { k: "roles", r: ["seer"], c: fake, n: 1, m: 5 } });
    expect(first.whisper).toBe(true);
    const again = nextPhoneView(first.view, { e: "private", p: { k: "clues", c: fake, n: 1, m: 5 } });
    expect(again.whisper).toBe(false);
    const sameFake = nextPhoneView(first.view, { e: "private", p: { k: "clues", c: [{ t: "c" }, { t: "b", f: 1 }], n: 2, m: 5 } });
    expect(sameFake.whisper).toBe(false);
    expect(sameFake.blink).toBe(true);
    const newFake = nextPhoneView(first.view, { e: "private", p: { k: "clues", c: [{ t: "z", f: 1 }], n: 2, m: 5 } });
    expect(newFake.whisper).toBe(true);
    expect(nextPhoneView(waiting, { e: "private", p: { k: "roles", r: ["seer"], c: [{ t: "a" }], n: 1, m: 5 } }).whisper).toBe(false);
  });

  it("newFakeClue compares Fake_Clue texts", () => {
    expect(newFakeClue(null, { n: 1, m: 5, clues: [{ t: "a", f: 1 }] })).toBe(true);
    expect(newFakeClue({ n: 1, m: 5, clues: [{ t: "a", f: 1 }] }, { n: 2, m: 5, clues: [{ t: "a", f: 1 }] })).toBe(false);
  });
});
