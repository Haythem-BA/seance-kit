import { describe, expect, it } from "vitest";
import {
  addLogEntry,
  closeVote,
  EVENT_LOG_SIZE,
  INITIAL_DEBUG_VOTE_STATE,
  logText,
  mountDebugControls,
  openTestVote,
} from "./debug-controls.ts";
import type { DebugLink, EventLogEntry } from "./debug-controls.ts";
import { isDebugOn } from "./delay-panel.ts";
import { createPlayerListView } from "./player-list-view.ts";
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";

type FakeEl = {
  tag: string;
  className: string;
  textContent: string;
  type: string;
  dataset: Record<string, string>;
  children: (FakeEl | string)[];
  ownerDocument: unknown;
  append(...c: (FakeEl | string)[]): void;
  replaceChildren(...c: (FakeEl | string)[]): void;
  addEventListener(t: string, fn: () => void): void;
  click(): void;
};

function fakeDoc(): Document {
  const doc: { createElement(tag: string): FakeEl } = {
    createElement(tag) {
      const handlers: (() => void)[] = [];
      const el: FakeEl = {
        tag,
        className: "",
        textContent: "",
        type: "",
        dataset: {},
        children: [],
        ownerDocument: doc,
        append(...c) {
          el.children.push(...c);
        },
        replaceChildren(...c) {
          el.children = [...c];
        },
        addEventListener(_t, fn) {
          handlers.push(fn);
        },
        click() {
          for (const h of handlers) h();
        },
      };
      return el;
    },
  };
  return doc as unknown as Document;
}

function findAll(root: FakeEl, pred: (e: FakeEl) => boolean): FakeEl[] {
  const out: FakeEl[] = [];
  for (const c of root.children) {
    if (typeof c === "string") continue;
    if (pred(c)) out.push(c);
    out.push(...findAll(c, pred));
  }
  return out;
}

function fakeLink(players: PlayerEntry[]) {
  const sent: { kind: "private" | "broadcast"; to?: number; p: unknown }[] = [];
  let listener: ((from: number, p: unknown, seq: number) => void) | null = null;
  const link = {
    players,
    broadcast(p: unknown) {
      sent.push({ kind: "broadcast", p });
      return "sent" as const;
    },
    sendPrivate(to: number, p: unknown) {
      sent.push({ kind: "private", to, p });
      return "sent" as const;
    },
    onEvent(fn: (from: number, p: unknown, seq: number) => void) {
      listener = fn;
      return () => {};
    },
  };
  return { link: link as unknown as DebugLink, sent, emit: (from: number, p: unknown) => listener?.(from, p, 0) };
}

function mount(players: PlayerEntry[]) {
  const doc = fakeDoc();
  const container = doc.createElement("div") as unknown as FakeEl;
  const f = fakeLink(players);
  const dc = mountDebugControls(container as unknown as HTMLElement, f.link);
  const entries = () => findAll(container, (e) => e.className === "event-log")[0]!.children as FakeEl[];
  return { doc, container, dc, entries, ...f };
}

describe("mountDebugControls", () => {
  const players = [player(1, "Ann", 0, "connected"), player(2, "Bob", 1, "dropped")];

  it("a rejected payload adds no entry; a valid one adds one", () => {
    const m = mount(players);
    m.emit(1, { k: "tap", extra: 1 });
    m.emit(1, "nonsense");
    m.emit(1, null);
    expect(m.entries()).toHaveLength(0);
    m.emit(1, { k: "tap" });
    expect(m.entries().map((e) => e.textContent)).toEqual(["Ann: tap"]);
  });

  it("shows Signal only for connected Players", () => {
    const m = mount(players);
    expect(m.dc.extra(players[0]!)?.textContent).toBe("Signal");
    expect(m.dc.extra(players[1]!)).toBeNull();
    expect(m.dc.extra(player(3, "Cy", 2, "unknown"))).toBeNull();
  });

  it("one press sends one private signal and nothing else", () => {
    const m = mount(players);
    (m.dc.extra(players[0]!) as unknown as FakeEl).click();
    expect(m.sent).toEqual([{ kind: "private", to: 1, p: { k: "signal" } }]);
  });

  it("test vote and close vote broadcast", () => {
    const m = mount(players);
    const [open, close] = findAll(m.container, (e) => e.tag === "button");
    close!.click();
    expect(m.sent).toEqual([]);
    open!.click();
    close!.click();
    expect(m.sent).toEqual([
      { kind: "broadcast", p: { k: "vote-open", id: 1, ch: ["Ann"] } },
      { kind: "broadcast", p: { k: "vote-close", id: 1 } },
    ]);
  });

  it("player list has no extra node without the callback, and debug is off without debug=1", () => {
    const doc = fakeDoc();
    const c = doc.createElement("div") as unknown as FakeEl;
    createPlayerListView(c as unknown as HTMLElement).update(players);
    expect(findAll(c, (e) => e.tag === "button")).toHaveLength(0);
    expect(isDebugOn("")).toBe(false);
    expect(isDebugOn("?debug=0")).toBe(false);
    expect(isDebugOn("?debug=1")).toBe(true);
  });

  it("player list appends the extra node to that Player's row only", () => {
    const m = mount(players);
    const c = m.doc.createElement("div") as unknown as FakeEl;
    createPlayerListView(c as unknown as HTMLElement, (p) => m.dc.extra(p)).update(players);
    expect(findAll(c, (e) => e.tag === "button")).toHaveLength(1);
  });
});

function player(id: number, name: string, slot: number, st: PlayerEntry["st"]): PlayerEntry {
  return { id, name, slot, st };
}

describe("openTestVote", () => {
  it("first open gives id 1 with connected names in Slot order", () => {
    const players = [
      player(3, "Cy", 2, "connected"),
      player(1, "Ann", 0, "connected"),
      player(2, "Dee", 1, "dropped"),
    ];
    const r = openTestVote(players, INITIAL_DEBUG_VOTE_STATE);
    expect(r?.cmd).toEqual({ k: "vote-open", id: 1, ch: ["Ann", "Cy"] });
    expect(r?.next).toEqual({ nextId: 2, lastSentId: 1 });
  });

  it("gives null and keeps the state when no Player is connected", () => {
    const s = { nextId: 5, lastSentId: 4 };
    expect(openTestVote([player(2, "Dee", 0, "dropped")], s)).toBeNull();
    expect(openTestVote([], s)).toBeNull();
    expect(s).toEqual({ nextId: 5, lastSentId: 4 });
  });
});

describe("closeVote", () => {
  it("gives null before any open", () => {
    expect(closeVote(INITIAL_DEBUG_VOTE_STATE)).toBeNull();
  });

  it("gives the same id twice", () => {
    const next = openTestVote([player(1, "Ann", 0, "connected")], INITIAL_DEBUG_VOTE_STATE)!.next;
    expect(closeVote(next)).toEqual({ k: "vote-close", id: 1 });
    expect(closeVote(next)).toEqual({ k: "vote-close", id: 1 });
  });
});

describe("event log", () => {
  it("the 11th entry drops the oldest", () => {
    let log: EventLogEntry[] = [];
    for (let i = 1; i <= EVENT_LOG_SIZE + 1; i++) {
      log = addLogEntry(log, { name: `P${i}`, ev: { k: "tap" } });
    }
    expect(log).toHaveLength(EVENT_LOG_SIZE);
    expect(log[0]?.name).toBe("P11");
    expect(log[EVENT_LOG_SIZE - 1]?.name).toBe("P2");
  });

  it("logText for tap, shake and vote", () => {
    expect(logText({ name: "Ann", ev: { k: "tap" } })).toBe("Ann: tap");
    expect(logText({ name: "Ann", ev: { k: "shake" } })).toBe("Ann: shake");
    expect(logText({ name: "Bob", ev: { k: "vote", id: 3, c: 1 } })).toBe("Bob: vote 3 → 1");
  });
});
