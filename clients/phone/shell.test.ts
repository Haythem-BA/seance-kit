import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startPhoneShell, KICKED_TEXT, REPLACED_TEXT, ROOM_CLOSED_TEXT, FRONT_PAGE_TEXT, JOIN_AGAIN_TEXT } from "./shell.ts";
import type { GrantDotsView, PhoneShellParts } from "./shell.ts";

// Minimal fake DOM: enough for startPhoneShell and the pieces it builds. No cascade, no layout.
type Handler = (ev: unknown) => void;
type FakeEl = {
  tagName: string;
  className: string;
  textContent: string;
  hidden: boolean;
  disabled: boolean;
  style: { cssText: string; display: string };
  children: FakeEl[];
  append(...c: FakeEl[]): void;
  prepend(...c: FakeEl[]): void;
  replaceChildren(...c: FakeEl[]): void;
  setAttribute(k: string, v: string): void;
  querySelector(tag: string): FakeEl | null;
  addEventListener(t: string, fn: Handler): void;
  removeEventListener(t: string, fn: Handler): void;
  fire(t: string, ev?: unknown): void;
  focus(): void;
  select(): void;
  click(): void;
  [k: string]: unknown;
};

function makeEl(tag: string): FakeEl {
  const listeners = new Map<string, Handler[]>();
  const el: FakeEl = {
    tagName: tag.toUpperCase(),
    className: "",
    textContent: "",
    hidden: false,
    disabled: false,
    style: { cssText: "", display: "" },
    children: [],
    append(...c) {
      el.children.push(...c);
    },
    prepend(...c) {
      el.children.unshift(...c);
    },
    replaceChildren(...c) {
      el.children = [...c];
    },
    setAttribute() {},
    querySelector(t) {
      for (const c of el.children) {
        if (c.tagName === t.toUpperCase()) return c;
        const deep = c.querySelector(t);
        if (deep !== null) return deep;
      }
      return null;
    },
    addEventListener(t, fn) {
      listeners.set(t, [...(listeners.get(t) ?? []), fn]);
    },
    removeEventListener(t, fn) {
      listeners.set(t, (listeners.get(t) ?? []).filter((f) => f !== fn));
    },
    fire(t, ev = {}) {
      for (const fn of listeners.get(t) ?? []) fn(ev);
    },
    focus() {},
    select() {},
    click() {},
  };
  return el;
}

type FakeAudioCtx = {
  state: string;
  currentTime: number;
  destination: object;
  resume(): Promise<void>;
  createBufferSource(): object;
  createBuffer(): object;
  createOscillator(): object;
  createGain(): object;
};

function boot(opts: {
  grantDots?: (doc: Document) => GrantDotsView;
  joinHeader?: (doc: Document) => HTMLElement;
  search?: string;
  storedTokens?: Record<string, string>;
}) {
  const app = makeEl("div");
  const body = makeEl("body");
  const docListeners = new Map<string, Handler[]>();
  const doc = {
    getElementById: (id: string) => (id === "app" ? app : null),
    createElement: (t: string) => makeEl(t),
    body,
    visibilityState: "visible",
    addEventListener: (t: string, fn: Handler) => docListeners.set(t, [...(docListeners.get(t) ?? []), fn]),
    removeEventListener: () => {},
  };
  vi.stubGlobal("document", doc);
  const ctx: FakeAudioCtx = {
    state: "suspended",
    currentTime: 0,
    destination: {},
    resume() {
      ctx.state = "running";
      return Promise.resolve();
    },
    createBufferSource: () => ({ connect() {}, start() {} }),
    createBuffer: () => ({}),
    createOscillator: () => ({ frequency: { value: 0 }, connect() {}, start() {}, stop() {}, disconnect() {} }),
    createGain: () => ({
      gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
      disconnect() {},
    }),
  };
  const winListeners = new Map<string, Handler[]>();
  const memory = new Map<string, string>();
  for (const [room, tok] of Object.entries(opts.storedTokens ?? {})) memory.set(`seance-tok-${room}`, tok);
  const win = {
    location: { protocol: "http:", host: "h", search: opts.search ?? "", href: "http://h/" },
    localStorage: {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => memory.set(k, v),
      removeItem: (k: string) => memory.delete(k),
    },
    performance: { now: () => 0 },
    navigator: {},
    innerWidth: 400,
    innerHeight: 800,
    AudioContext: function () {
      return ctx;
    },
    addEventListener: (t: string, fn: Handler) => winListeners.set(t, [...(winListeners.get(t) ?? []), fn]),
    removeEventListener: () => {},
  };
  let parts: PhoneShellParts | null = null;
  startPhoneShell({
    doc: doc as unknown as Document,
    win: win as unknown as Window,
    createGame: (p) => {
      parts = p;
      return { dispose() {} };
    },
    grantDots: opts.grantDots,
    joinHeader: opts.joinHeader,
  });
  const sections = app.children.filter((c) => c.tagName === "SECTION");
  const startBtn = sections[0]!.children.find((c) => c.tagName === "BUTTON")!;
  return {
    app,
    sections,
    startBtn,
    ctx,
    location: win.location,
    getParts: () => parts,
    showVisible: () => docListeners.get("visibilitychange")?.forEach((fn) => fn({})),
    async tap() {
      startBtn.fire("click");
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

function fakeDots() {
  const calls: [string, string][] = [];
  const element = makeEl("div");
  const view: GrantDotsView = {
    element: element as unknown as HTMLElement,
    set: (k, g) => {
      calls.push([k, g]);
    },
  };
  return { calls, view };
}

type FakeSocket = {
  url: string;
  sent: string[];
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  close(): void;
  send(text: string): void;
};

/** Stubs the global WebSocket. Each socket the shell opens is pushed to the returned list. */
function stubWebSocket(): FakeSocket[] {
  const made: FakeSocket[] = [];
  class FakeWebSocket {
    url: string;
    sent: string[] = [];
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(url: string) {
      this.url = url;
      made.push(this as unknown as FakeSocket);
    }
    send(text: string): void {
      this.sent.push(text);
    }
    close(): void {}
  }
  vi.stubGlobal("WebSocket", FakeWebSocket);
  return made;
}

/** Boots the shell with a stored token, taps Start, and lets the rejoin reach `joined`. */
async function linkedViaRejoin(search: string) {
  vi.stubGlobal("navigator", {});
  const sockets = stubWebSocket();
  const h = boot({ search, storedTokens: { ABCD: "tok-1" } });
  await h.tap();
  const sock = sockets[0]!;
  sock.onopen?.();
  sock.onmessage?.({ data: JSON.stringify({ type: "joined", room: "ABCD", id: 1, name: "Ann", slot: 0, tok: "tok-2" }) });
  const notify = (n: string) => sock.onmessage?.({ data: JSON.stringify({ type: "notice", n }) });
  return { h, notify };
}

describe("startPhoneShell", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // Feature: spirit-board-look, Requirement 17.9 (example test)
  it("without grantDots keeps the four grant text lines hidden after the Start_Tap unless debug=1", async () => {
    vi.stubGlobal("navigator", {});
    const h = boot({});
    const grants = h.app.children[h.app.children.length - 1]!;
    expect(grants.className).toBe("grants");
    expect(grants.hidden).toBe(true);
    await h.tap();
    expect(grants.hidden).toBe(true);
    expect(grants.children.map((c) => c.textContent)).toEqual([
      "Tilt: not supported",
      "Shake: not supported",
      "Wake lock: not supported",
      "Sound: granted",
    ]);
  });

  it("without grantDots shows the four grant text lines after the Start_Tap when debug=1", async () => {
    vi.stubGlobal("navigator", {});
    const h = boot({ search: "?debug=1" });
    const grants = h.app.children[h.app.children.length - 1]!;
    await h.tap();
    expect(grants.hidden).toBe(false);
  });

  it("room-closed shows The game ended and one Back to the front page button that goes to /", async () => {
    const { h, notify } = await linkedViaRejoin("?room=ABCD");
    notify("room-closed");
    const ended = h.sections[5]!;
    expect(ended.hidden).toBe(false);
    expect(ended.children[0]!.textContent).toBe("The game ended");
    const buttons = ended.children.filter((c) => c.tagName === "BUTTON");
    expect(buttons.map((b) => b.textContent)).toEqual([FRONT_PAGE_TEXT]);
    expect(buttons[0]!.textContent).not.toBe(JOIN_AGAIN_TEXT);
    buttons[0]!.fire("click");
    expect(h.location.href).toBe("/");
  });

  it("kicked shows its text and only a Join again button, which opens the join form", async () => {
    const { h, notify } = await linkedViaRejoin("?room=ABCD");
    notify("kicked");
    const ended = h.sections[5]!;
    expect(ended.hidden).toBe(false);
    expect(ended.children[0]!.textContent).toBe(KICKED_TEXT);
    const buttons = ended.children.filter((c) => c.tagName === "BUTTON");
    expect(buttons.map((b) => b.textContent)).toEqual([JOIN_AGAIN_TEXT]);
    buttons[0]!.fire("click");
    expect(h.sections[1]!.hidden).toBe(false);
    expect(ended.hidden).toBe(true);
  });

  it("replaced shows its text and only a Join again button", async () => {
    const { h, notify } = await linkedViaRejoin("?room=ABCD");
    notify("replaced");
    const ended = h.sections[5]!;
    expect(ended.children[0]!.textContent).toBe(REPLACED_TEXT);
    const buttons = ended.children.filter((c) => c.tagName === "BUTTON");
    expect(buttons.map((b) => b.textContent)).toEqual([JOIN_AGAIN_TEXT]);
  });


  // Feature: spirit-board-look, Requirements 17.5, 17.10 (example test)
  it("with grantDots places the view after every section and sets four Grants only after the Start_Tap", async () => {
    vi.stubGlobal("navigator", {});
    const dots = fakeDots();
    const h = boot({ grantDots: () => dots.view });
    const kids = h.app.children;
    const last = kids.length - 1;
    expect(kids[last]).toBe(dots.view.element);
    for (const s of h.sections) expect(kids.indexOf(s)).toBeLessThan(last);
    expect(kids.some((c) => c.className === "grants")).toBe(false);
    expect(dots.calls).toEqual([]);
    await h.tap();
    expect(dots.calls).toEqual([
      ["tilt", "not supported"],
      ["shake", "not supported"],
      ["wakeLock", "not supported"],
      ["sound", "granted"],
    ]);
  });

  // Feature: spirit-board-look, Requirement 17.7 (example test)
  it("follows later wake lock and sound changes with set", async () => {
    let requests = 0;
    vi.stubGlobal("navigator", {
      wakeLock: { request: () => (++requests === 1 ? Promise.resolve({}) : Promise.reject(new Error("no"))) },
    });
    const dots = fakeDots();
    const h = boot({ grantDots: () => dots.view });
    await h.tap();
    expect(dots.calls.slice(-1)).toEqual([["sound", "granted"]]);
    dots.calls.length = 0;

    h.showVisible();
    await vi.advanceTimersByTimeAsync(0);
    expect(dots.calls).toEqual([["wakeLock", "denied"]]);

    dots.calls.length = 0;
    h.ctx.state = "suspended";
    h.getParts()!.signal();
    expect(dots.calls).toEqual([["sound", "denied"]]);
  });

  // Feature: spirit-board-look, Requirement 17.4 (example test)
  it("puts the join header before the join form", () => {
    const header = makeEl("header");
    const h = boot({ joinHeader: () => header as unknown as HTMLElement });
    const join = h.sections[1]!;
    expect(join.children[0]).toBe(header);
    expect(join.children[1]!.tagName).toBe("FORM");
  });

  // Feature: spirit-board-look, Requirements 17.17, 17.9, 23.6 (example tests)
  it("with joinHeader the start section is a start-view with a header before the button; a click on it starts once", async () => {
    vi.stubGlobal("navigator", {});
    const header = makeEl("header");
    let created = 0;
    const h = boot({
      joinHeader: () => {
        created++;
        return (created === 1 ? makeEl("header") : header) as unknown as HTMLElement;
      },
    });
    const start = h.sections[0]!;
    expect(start.className).toBe("start-view");
    expect(start.children.map((c) => c.tagName)).toEqual(["HEADER", "DIV", "BUTTON"]);
    expect(start.children[1]!.className).toBe("ready-steps");
    expect(start.children[2]).toBe(h.startBtn);
    expect(h.getParts()).toBeNull();
    start.fire("click", { target: header });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.getParts()).not.toBeNull();
    const first = h.getParts();
    start.fire("click", { target: header });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.getParts()).toBe(first);
    expect(h.startBtn.disabled).toBe(true);
  });

  it("without joinHeader the start view is the button alone and a section click does nothing", async () => {
    vi.stubGlobal("navigator", {});
    const h = boot({});
    const start = h.sections[0]!;
    expect(start.className).toBe("");
    expect(start.children.map((c) => c.tagName)).toEqual(["DIV", "BUTTON"]);
    expect(start.children[0]!.className).toBe("ready-steps");
    expect(start.children[1]).toBe(h.startBtn);
    start.fire("click", {});
    await vi.advanceTimersByTimeAsync(0);
    expect(h.getParts()).toBeNull();
  });

  // Feature: spirit-board-look, Requirement 23.6 (example test)
  it("onFlash hears true when the Flash shows and false when it hides", async () => {
    vi.stubGlobal("navigator", {});
    const h = boot({});
    await h.tap();
    const heard: boolean[] = [];
    const cancel = h.getParts()!.onFlash((lit) => heard.push(lit));
    h.getParts()!.signal();
    expect(heard).toEqual([true]);
    await vi.advanceTimersByTimeAsync(300);
    expect(heard).toEqual([true, false]);
    cancel();
    h.getParts()!.signal();
    expect(heard).toEqual([true, false]);
  });
});
