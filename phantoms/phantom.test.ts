import { afterEach, describe, expect, it } from "vitest";
import { Phantom } from "./phantom.ts";
import { tiltToValue } from "../kit/inputs/tilt.ts";
import type { LinkEvent, PhoneLink } from "../kit/sync/phone-link.ts";
import type { Json } from "../kit/sync/messages.ts";

const made: Phantom[] = [];
function make(): Phantom {
  const ph = new Phantom({ url: "ws://127.0.0.1:1" });
  made.push(ph);
  return ph;
}
afterEach(() => {
  for (const ph of made.splice(0)) ph.close();
});

describe("Phantom.waitFor", () => {
  it("resolves at once when pred is already true", async () => {
    await expect(make().waitFor(() => true, 100)).resolves.toBeUndefined();
  });

  it("resolves on a later change that emits no link event", async () => {
    let flag = false;
    setTimeout(() => {
      flag = true;
    }, 50);
    await expect(make().waitFor(() => flag, 1000)).resolves.toBeUndefined();
  });

  it("times out when pred never becomes true", async () => {
    await expect(make().waitFor(() => false, 80)).rejects.toThrow(/timed out/);
  });

  it("rejects with the pred's error when pred throws on the first check", async () => {
    await expect(
      make().waitFor(() => {
        throw new Error("boom");
      }, 1000),
    ).rejects.toThrow("boom");
  });

  it("rejects with the pred's error when pred throws on a later check", async () => {
    let armed = false;
    setTimeout(() => {
      armed = true;
    }, 50);
    await expect(
      make().waitFor(() => {
        if (armed) throw new Error("late boom");
        return false;
      }, 1000),
    ).rejects.toThrow("late boom");
  });

  it("rejects a pending wait when the phantom closes", async () => {
    const ph = make();
    const p = ph.waitFor(() => false, 1000);
    ph.close();
    await expect(p).rejects.toThrow(/closed/);
  });
});

function fakeLink(result: "sent" | "not sent" = "sent") {
  const inputs: (readonly number[])[] = [];
  const events: Json[] = [];
  const link = {
    on: () => () => {},
    setInput: (v: readonly number[]) => {
      inputs.push(v);
    },
    sendEvent: (p: Json) => {
      events.push(p);
      return result;
    },
    dispose: () => {},
    status: "idle",
    player: null,
    rejects: [],
    notices: [],
  } as unknown as PhoneLink;
  return { link, inputs, events };
}

function emitLink() {
  let handler: (ev: LinkEvent) => void = () => {};
  const link = {
    on: (fn: (ev: LinkEvent) => void) => {
      handler = fn;
      return () => {};
    },
    dispose: () => {},
    status: "idle",
    player: null,
    rejects: [],
    notices: [],
  } as unknown as PhoneLink;
  const ph = new Phantom({ url: "ws://x", link });
  return {
    ph,
    priv: (p: Json) => handler({ e: "private", p } as LinkEvent),
    bcast: (p: Json) => handler({ e: "broadcast", p } as LinkEvent),
    joined: () => handler({ e: "joined", room: "R", id: 1, name: "a", slot: 0 } as LinkEvent),
  };
}

describe("Phantom signals and Open_Vote", () => {
  it("counts a private signal, not a broadcast one", () => {
    const t = emitLink();
    t.priv({ k: "signal" });
    t.bcast({ k: "signal" });
    expect(t.ph.signals).toBe(1);
    expect(t.ph.privates).toHaveLength(1);
    expect(t.ph.broadcasts).toHaveLength(1);
  });

  it("ignores rejected payloads without throwing", () => {
    const t = emitLink();
    t.bcast({ k: "vote-open", id: 1, ch: ["a"] });
    const bads: Json[] = [null, "x", { k: "signal", extra: 1 }, { k: "vote-open", id: -1, ch: ["a"] }, { k: "nope" }];
    for (const bad of bads) {
      expect(() => t.priv(bad)).not.toThrow();
      expect(() => t.bcast(bad)).not.toThrow();
    }
    expect(t.ph.signals).toBe(0);
    expect(t.ph.openVote).toEqual({ id: 1, ch: ["a"] });
  });

  it("joined clears the Open_Vote but keeps signals", () => {
    const t = emitLink();
    t.priv({ k: "signal" });
    t.bcast({ k: "vote-open", id: 2, ch: ["a", "b"] });
    t.joined();
    expect(t.ph.signals).toBe(1);
    expect(t.ph.openVote).toBeNull();
  });

  it("opens, keeps on a Same_Vote, and clears on a matching close only", () => {
    const t = emitLink();
    t.priv({ k: "vote-open", id: 4, ch: ["x", "y"] });
    t.bcast({ k: "vote-open", id: 4, ch: ["x", "y"] });
    expect(t.ph.openVote).toEqual({ id: 4, ch: ["x", "y"] });
    t.bcast({ k: "vote-close", id: 5 });
    expect(t.ph.openVote).not.toBeNull();
    t.bcast({ k: "vote-close", id: 4 });
    expect(t.ph.openVote).toBeNull();
  });
});

describe("Phantom input methods", () => {
  it("tilt passes the mapped value, NaN becomes 0", () => {
    const f = fakeLink();
    const ph = new Phantom({ url: "ws://x", link: f.link });
    ph.tilt(Number.NaN, 12.3);
    expect(f.inputs).toEqual([tiltToValue(Number.NaN, 12.3)]);
    expect(f.inputs[0]?.[0]).toBe(0);
  });

  it("tap, shake and vote send the exact payload once and return the result", () => {
    for (const result of ["sent", "not sent"] as const) {
      const f = fakeLink(result);
      const ph = new Phantom({ url: "ws://x", link: f.link });
      expect(ph.tap()).toBe(result);
      expect(ph.shake()).toBe(result);
      expect(ph.vote(3, 2)).toBe(result);
      expect(f.events).toEqual([{ k: "tap" }, { k: "shake" }, { k: "vote", id: 3, c: 2 }]);
    }
  });

  it("vote(-1, 0) throws and sends nothing", () => {
    const f = fakeLink();
    const ph = new Phantom({ url: "ws://x", link: f.link });
    expect(() => ph.vote(-1, 0)).toThrow(RangeError);
    expect(f.events).toEqual([]);
  });

  it("raw setInput and sendEvent pass values unchanged", () => {
    const f = fakeLink();
    const ph = new Phantom({ url: "ws://x", link: f.link });
    ph.setInput([1.234, 5]);
    ph.sendEvent("marker");
    expect(f.inputs).toEqual([[1.234, 5]]);
    expect(f.events).toEqual(["marker"]);
  });
});
