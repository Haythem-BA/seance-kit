// Feature: controller (Vote_Input examples)
import { describe, expect, it } from "vitest";
import { createVoteInput, mountVoteInput } from "./vote-input.ts";
import type { VoteInputDeps, VoteView } from "./vote-input.ts";
import type { VoteEvent } from "./events.ts";
import type { OpenVote } from "./open-vote.ts";

type FakeEl = {
  tag: string;
  type: string;
  className: string;
  textContent: string;
  disabled: boolean;
  style: { cssText: string };
  attrs: Map<string, string>;
  children: FakeEl[];
  handlers: Map<string, Array<() => void>>;
  addEventListener(type: string, fn: () => void): void;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  replaceChildren(...nodes: FakeEl[]): void;
  click(): void;
};

function fakeDoc() {
  const created: FakeEl[] = [];
  const createElement = (tag: string): FakeEl => {
    const el: FakeEl = {
      tag,
      type: "",
      className: "",
      textContent: "",
      disabled: false,
      style: { cssText: "" },
      attrs: new Map(),
      children: [],
      handlers: new Map(),
      addEventListener(type, fn) {
        el.handlers.set(type, [...(el.handlers.get(type) ?? []), fn]);
      },
      setAttribute(name, value) {
        el.attrs.set(name, value);
      },
      getAttribute(name) {
        return el.attrs.get(name) ?? null;
      },
      replaceChildren(...nodes) {
        el.children = nodes;
      },
      click() {
        for (const fn of el.handlers.get("click") ?? []) fn();
      },
    };
    created.push(el);
    return el;
  };
  return { doc: { createElement } as unknown as Document, created };
}

function setup(result: "sent" | "not sent" = "sent") {
  const log: string[] = [];
  const sent: VoteEvent[] = [];
  const deps: Omit<VoteInputDeps, "view"> = {
    sendEvent: (p) => {
      sent.push(p);
      log.push("send");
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

const open = (id: number, ...ch: string[]) => ({ k: "vote-open", id, ch }) as const;
const close = (id: number) => ({ k: "vote-close", id }) as const;

function mount(result: "sent" | "not sent" = "sent") {
  const f = fakeDoc();
  const s = setup(result);
  const m = mountVoteInput(f.doc, s.deps);
  const container = m.element as unknown as FakeEl;
  const buttons = () => container.children;
  return { ...f, ...s, input: m.input, container, buttons };
}

describe("mountVoteInput", () => {
  it("makes one button per Choice in ch order", () => {
    const t = mount();
    t.input.apply(open(1, "Ann", "Bob", "Cy"));
    expect(t.buttons().map((b) => b.textContent)).toEqual(["Ann", "Bob", "Cy"]);
    expect(t.buttons().every((b) => b.tag === "button" && b.type === "button")).toBe(true);
  });

  it("shows a label like <b>& as typed and creates no element for it", () => {
    const t = mount();
    t.input.apply(open(1, "<b>&", "x"));
    expect(t.buttons().map((b) => b.textContent)).toEqual(["<b>&", "x"]);
    // the container plus exactly one element per Choice
    expect(t.created.map((e) => e.tag)).toEqual(["div", "button", "button"]);
  });

  it("never disables a button, also after a vote", () => {
    const t = mount();
    t.input.apply(open(1, "a", "b"));
    t.buttons()[0]!.click();
    expect(t.buttons().every((b) => b.disabled === false)).toBe(true);
  });

  it("a 'sent' result marks the Choice with aria-pressed=true and sends one Vote_Event", () => {
    const t = mount("sent");
    t.input.apply(open(7, "a", "b"));
    t.buttons()[1]!.click();
    expect(t.sent).toEqual([{ k: "vote", id: 7, c: 1 }]);
    expect(t.log).toEqual(["send", "feedback:false"]);
    expect(t.buttons().map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    expect(t.buttons()[1]!.className).toContain("marked");
    expect(t.buttons()[0]!.className).not.toContain("marked");
  });

  it("a mark change keeps the same button elements", () => {
    const t = mount();
    t.input.apply(open(1, "a", "b"));
    const before = [...t.buttons()];
    before[0]!.click();
    before[1]!.click();
    expect(t.buttons()).toEqual(before);
    expect(t.buttons().every((b, i) => b === before[i])).toBe(true);
    expect(t.buttons().map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
  });

  it("a 'not sent' result keeps the old mark", () => {
    const f = fakeDoc();
    let result: "sent" | "not sent" = "sent";
    const sent: VoteEvent[] = [];
    const m = mountVoteInput(f.doc, {
      sendEvent: (p) => {
        sent.push(p);
        return result;
      },
      feedback: { controllerTap: () => {} },
    });
    const buttons = () => (m.element as unknown as FakeEl).children;
    m.input.apply(open(1, "a", "b"));
    buttons()[0]!.click();
    result = "not sent";
    buttons()[1]!.click();
    expect(sent).toHaveLength(2);
    expect(m.input.state.marked).toBe(0);
    expect(buttons().map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
  });

  it("a 'not sent' tap with no earlier mark leaves every button unmarked, and still gives feedback", () => {
    const t = mount("not sent");
    t.input.apply(open(1, "a", "b"));
    t.buttons()[0]!.click();
    expect(t.log).toEqual(["send", "feedback:false"]);
    expect(t.buttons().map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  });

  it("a Same_Vote rebuilds nothing and keeps the mark", () => {
    const t = mount();
    t.input.apply(open(1, "a", "b"));
    const before = [...t.buttons()];
    t.buttons()[0]!.click();
    t.input.apply(open(1, "a", "b"));
    expect(t.buttons().every((b, i) => b === before[i])).toBe(true);
    expect(t.buttons()[0]!.getAttribute("aria-pressed")).toBe("true");
  });

  it("an equal id with other Choices replaces the buttons and clears the mark", () => {
    const t = mount();
    t.input.apply(open(1, "a", "b"));
    t.buttons()[0]!.click();
    t.input.apply(open(1, "a", "c"));
    expect(t.buttons().map((b) => b.textContent)).toEqual(["a", "c"]);
    expect(t.buttons().map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  });

  it("'joined' and a matching close remove all buttons; a non-matching close does not", () => {
    const t = mount();
    t.input.apply(open(3, "a", "b"));
    t.input.apply(close(4));
    expect(t.buttons()).toHaveLength(2);
    t.input.apply(close(3));
    expect(t.buttons()).toHaveLength(0);
    t.input.apply(open(5, "a"));
    expect(t.buttons()).toHaveLength(1);
    t.input.apply({ k: "joined" });
    expect(t.buttons()).toHaveLength(0);
  });
});

describe("createVoteInput", () => {
  function fakeView() {
    const renders: Array<[OpenVote | null, number | null]> = [];
    let choice: ((c: number) => void) | null = null;
    const view: VoteView = {
      render: (o, m) => {
        renders.push([o, m]);
      },
      onChoice: (fn) => {
        choice = fn;
        return () => {};
      },
    };
    return { view, renders, tap: (c: number) => choice?.(c) };
  }

  it("a Same_Vote and an ignored close cause no redraw", () => {
    const v = fakeView();
    const input = createVoteInput({ view: v.view, ...setup().deps });
    input.apply(open(1, "a", "b"));
    expect(v.renders).toHaveLength(1);
    input.apply(open(1, "a", "b"));
    input.apply(close(2));
    expect(v.renders).toHaveLength(1);
    input.apply(close(1));
    expect(v.renders).toHaveLength(2);
    expect(v.renders[1]).toEqual([null, null]);
  });

  it("a tap with no Open_Vote sends nothing", () => {
    const v = fakeView();
    const s = setup();
    createVoteInput({ view: v.view, ...s.deps });
    v.tap(0);
    expect(s.sent).toEqual([]);
    expect(s.log).toEqual([]);
  });

  it("a throwing sendEvent still gives feedback and does not mark", () => {
    const v = fakeView();
    const log: string[] = [];
    const input = createVoteInput({
      view: v.view,
      sendEvent: () => {
        throw new Error("link broke");
      },
      feedback: { controllerTap: (w) => void log.push(`feedback:${w}`) },
    });
    input.apply(open(1, "a"));
    expect(() => v.tap(0)).not.toThrow();
    expect(log).toEqual(["feedback:false"]);
    expect(input.state.marked).toBeNull();
  });

  it("an out-of-range Choice index sends nothing", () => {
    const v = fakeView();
    const s = setup();
    const input = createVoteInput({ view: v.view, ...s.deps });
    input.apply(open(1, "a"));
    v.tap(1);
    v.tap(-1);
    expect(s.sent).toEqual([]);
  });
});
