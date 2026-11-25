import { describe, expect, it } from "vitest";
import { createLobbyView, GUIDES_HINT_TEXT, GUIDES_LABEL_TEXT, JOIN_FAILED_MESSAGE, SEAT_LABEL_TEXT, SERVER_FULL_MESSAGE, WAIT_HINT_TEXT } from "./lobby-view.ts";
import type { LobbyData } from "./lobby-view.ts";

type Listener = () => void;

class FakeEl {
  tag: string;
  className = "";
  textContent = "";
  hidden = false;
  disabled = false;
  type = "";
  style: Record<string, string> = {};
  attrs = new Map<string, string>();
  children: FakeEl[] = [];
  listeners = new Map<string, Listener[]>();
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...nodes: FakeEl[]): void {
    this.children.push(...nodes);
  }
  replaceChildren(): void {
    this.children = [];
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  addEventListener(type: string, fn: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  click(): void {
    for (const fn of this.listeners.get("click") ?? []) fn();
  }
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
  has(cls: string): boolean {
    return this.className.split(" ").includes(cls);
  }
}

const OPTIONS = [
  { mode: "share", label: "share roles" },
  { mode: "fill", label: "fill with Phantoms" },
] as const;

const GUIDE_CHOICES = [
  { count: 1, label: "1 player" },
  { count: 2, label: "2 players" },
  { count: 3, label: "3 players" },
] as const;

function setup() {
  const doc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;
  const drawn: { canvas: unknown; text: string }[] = [];
  let starts = 0;
  const view = createLobbyView<"share" | "fill">({
    doc,
    shell: { drawQr: (canvas, text) => void drawn.push({ canvas, text }), retry: () => {} },
    options: OPTIONS,
    guideOptions: GUIDE_CHOICES,
    onStart: () => void (starts += 1),
  });
  const root = view.root as unknown as FakeEl;
  const find = (cls: string): FakeEl[] => root.all().filter((e) => e.has(cls));
  return { view, root, find, drawn, starts: () => starts };
}

const ROOM = { code: "ABCD", url: "https://example.test/spirit-board/phone/?room=ABCD", warnings: ["w1"] };

function data(over: Partial<LobbyData> = {}): LobbyData {
  return {
    rows: [1, 2, 3, 4].map((slot) => ({ slot, player: null })),
    shell: { status: "", retry: false, room: ROOM, serverFull: false },
    showSeatChoice: true,
    showGuidesChoice: true,
    humans: 4,
    startEnabled: false,
    joinFailed: false,
    column: 300,
    ...over,
  };
}

describe("Lobby_Screen DOM", () => {
  it("the QR_Card holds its parts, turned by the QR turn, and the QR is drawn from the URL (6.2, 6.3)", () => {
    const t = setup();
    t.view.update(data());
    const card = t.find("qr-card")[0]!;
    expect(card.style.transform).toBe("rotate(var(--m-qr-turn))");
    expect(card.all().map((e) => e.textContent)).toEqual(expect.arrayContaining(["Scan to join", "Room code", "ABCD"]));
    const canvases = card.all().filter((e) => e.tag === "canvas");
    expect(canvases).toHaveLength(1);
    expect(t.drawn).toEqual([{ canvas: canvases[0], text: ROOM.url }]);
    t.view.update(data()); // unchanged data draws nothing again
    expect(t.drawn).toHaveLength(1);
  });

  it("with no Room_Code the card has its texts but no canvas and no code (6.13)", () => {
    const t = setup();
    t.view.update(data({ shell: { status: "", retry: false, room: null, serverFull: true } }));
    const card = t.find("qr-card")[0]!;
    const texts = card.all().map((e) => e.textContent);
    expect(texts).toEqual(expect.arrayContaining(["Scan to join", "Room code"]));
    expect(card.all().some((e) => e.tag === "canvas")).toBe(false);
    expect(t.find("qr-code")).toHaveLength(0);
    expect(t.drawn).toHaveLength(0);
  });

  it("shows the whole join URL, allowed to wrap anywhere (6.4)", () => {
    const t = setup();
    t.view.update(data());
    const url = t.find("join-url")[0]!;
    expect(url.textContent).toBe(ROOM.url);
    expect(url.style.overflowWrap).toBe("anywhere");
  });

  it("the Option_Row is a group of native buttons with one aria-pressed, first selected (6.8)", () => {
    const t = setup();
    t.view.update(data());
    const row = t.find("option-row")[0]!;
    expect(row.attrs.get("role")).toBe("group");
    const buttons = row.children;
    expect(buttons.map((b) => b.tag)).toEqual(["button", "button"]);
    expect(buttons.every((b) => b.type === "button" && !b.disabled && !b.attrs.has("tabindex"))).toBe(true);
    expect(buttons.map((b) => b.attrs.get("aria-pressed"))).toEqual(["true", "false"]);
    buttons[1]!.click();
    expect(buttons.map((b) => b.attrs.get("aria-pressed"))).toEqual(["false", "true"]);
    expect(t.view.mode()).toBe("fill");
  });

  it("the Reserved_Row holds the Guides block only, above the Seat_Mode block (1.1)", () => {
    const t = setup();
    t.view.update(data());
    const reserved = t.find("reserved-row")[0]!;
    expect(reserved.children).toHaveLength(1);
    expect(reserved.children[0]!.has("guides-block")).toBe(true);
    expect(reserved.style.height).toBeUndefined();
    const middle = t.find("lobby-middle")[0]!;
    expect(middle.children.indexOf(reserved)).toBeLessThan(middle.children.indexOf(t.find("seat-block")[0]!));
  });

  it("the Guides_Option_Row offers 1 player, 2 players and 3 players, with 1 player selected at the start (1.1, 1.2)", () => {
    const t = setup();
    t.view.update(data());
    const row = t.find("guides-row")[0]!;
    expect(row.attrs.get("role")).toBe("group");
    expect(row.children.map((b) => b.textContent)).toEqual(["1 player", "2 players", "3 players"]);
    expect(row.children.every((b) => b.tag === "button" && b.type === "button")).toBe(true);
    expect(row.children.map((b) => b.attrs.get("aria-pressed"))).toEqual(["true", "false", "false"]);
  });

  it("the Guides block has the label above the row and the hint below it (1.7)", () => {
    const t = setup();
    t.view.update(data());
    const block = t.find("guides-block")[0]!;
    expect(block.children.map((c) => c.textContent)).toEqual([GUIDES_LABEL_TEXT, "", GUIDES_HINT_TEXT]);
    expect(block.children[0]!.has("guides-label")).toBe(true);
    expect(block.children[1]!.has("guides-row")).toBe(true);
    expect(block.children[block.children.length - 1]!.has("guides-hint")).toBe(true);
    expect(block.children[0]!.style.fontFamily).toBeUndefined();
    expect(block.children[0]!.style.color).toBe("var(--c-moon)");
    expect(block.children[block.children.length - 1]!.style.color).toBe("var(--c-ghost-dim)");
  });

  it("the Seat_Mode block has the label 'Fewer than 4 players?' above the unchanged row (1.7)", () => {
    const t = setup();
    t.view.update(data());
    const block = t.find("seat-block")[0]!;
    expect(block.children.map((c) => c.textContent)).toEqual([SEAT_LABEL_TEXT, ""]);
    expect(block.children[1]!.has("option-row")).toBe(true);
    expect(block.children[1]!.children.map((b) => b.textContent)).toEqual(["share roles", "fill with Phantoms"]);
  });

  it("the Guides and Seat_Mode blocks are hidden with visibility, labels and hint included (1.7)", () => {
    const t = setup();
    t.view.update(data({ showGuidesChoice: false, showSeatChoice: false }));
    expect(t.find("guides-block")[0]!.style.visibility).toBe("hidden");
    expect(t.find("seat-block")[0]!.style.visibility).toBe("hidden");
    t.view.update(data({ showGuidesChoice: true, showSeatChoice: true }));
    expect(t.find("guides-block")[0]!.style.visibility).toBe("visible");
    expect(t.find("seat-block")[0]!.style.visibility).toBe("visible");
  });

  it("with 4 humans no Guides choice is disabled (1.8)", () => {
    const t = setup();
    t.view.update(data({ humans: 4 }));
    expect(t.find("guides-row")[0]!.children.map((b) => b.disabled)).toEqual([false, false, false]);
  });

  it("with 2 humans the 3 players choice is disabled and can not be clicked (1.8)", () => {
    const t = setup();
    t.view.update(data({ humans: 2 }));
    const buttons = t.find("guides-row")[0]!.children;
    expect(buttons.map((b) => b.disabled)).toEqual([false, false, true]);
    buttons[2]!.click();
    expect(buttons.map((b) => b.attrs.get("aria-pressed"))).toEqual(["true", "false", "false"]);
    expect(t.view.guides()).toBe(1);
  });

  it("with 1 human only 1 player is enabled, and the selected 3 players falls back to 1 player (1.9)", () => {
    const t = setup();
    t.view.update(data({ humans: 4 }));
    t.find("guides-row")[0]!.children[2]!.click();
    expect(t.view.guides()).toBe(3);
    t.view.update(data({ humans: 1 }));
    const buttons = t.find("guides-row")[0]!.children;
    expect(buttons.map((b) => b.disabled)).toEqual([false, true, true]);
    expect(buttons.map((b) => b.attrs.get("aria-pressed"))).toEqual(["true", "false", "false"]);
    expect(t.view.guides()).toBe(1);
  });

  it("when 3 is selected and 2 humans remain, the selection falls back to 2 players, the highest enabled (1.9)", () => {
    const t = setup();
    t.view.update(data({ humans: 4 }));
    t.find("guides-row")[0]!.children[2]!.click();
    t.view.update(data({ humans: 2 }));
    expect(t.view.guides()).toBe(2);
    const buttons = t.find("guides-row")[0]!.children;
    expect(buttons.map((b) => b.attrs.get("aria-pressed"))).toEqual(["false", "true", "false"]);
    expect(buttons.map((b) => b.disabled)).toEqual([false, false, true]);
  });

  it("a Guides choice is enabled again when more humans join, and the selection stays where it fell back (1.8)", () => {
    const t = setup();
    t.view.update(data({ humans: 1 }));
    t.view.update(data({ humans: 3 }));
    const buttons = t.find("guides-row")[0]!.children;
    expect(buttons.map((b) => b.disabled)).toEqual([false, false, false]);
    expect(t.view.guides()).toBe(1);
  });
  it("choosing Two or Three moves the pressed state; guides() returns the choice (1.3, 1.4)", () => {
    const t = setup();
    t.view.update(data());
    expect(t.view.guides()).toBe(1);
    const buttons = t.find("guides-row")[0]!.children;
    buttons[1]!.click();
    expect(buttons.map((b) => b.attrs.get("aria-pressed"))).toEqual(["false", "true", "false"]);
    expect(t.view.guides()).toBe(2);
    buttons[2]!.click();
    expect(buttons.map((b) => b.attrs.get("aria-pressed"))).toEqual(["false", "false", "true"]);
    expect(t.view.guides()).toBe(3);
  });

  it("the Guides block is hidden with visibility when showGuidesChoice is off, keeping its selection (1.6)", () => {
    const t = setup();
    t.view.update(data());
    t.find("guides-row")[0]!.children[2]!.click();
    t.view.update(data({ showGuidesChoice: false }));
    const block = t.find("guides-block")[0]!;
    expect(block.style.visibility).toBe("hidden");
    expect(block.hidden).toBe(false);
    expect(t.view.guides()).toBe(3);
    t.view.update(data({ showGuidesChoice: true }));
    expect(block.style.visibility).toBe("visible");
  });

  it("the Guides selection is not part of the Seat_Mode and does not change mode() (1.5)", () => {
    const t = setup();
    t.view.update(data());
    t.find("guides-row")[0]!.children[1]!.click();
    expect(t.view.mode()).toBe("share");
    expect(t.view.guides()).toBe(2);
  });


  it("a hidden Option_Row keeps its space and the selection (6.17)", () => {
    const t = setup();
    t.view.update(data());
    t.find("option-row")[0]!.children[1]!.click();
    t.view.update(data({ showSeatChoice: false }));
    const block = t.find("seat-block")[0]!;
    expect(block.style.visibility).toBe("hidden");
    expect(block.hidden).toBe(false);
    expect(t.find("option-row")[0]!.style.display).toBeUndefined();
    expect(t.view.mode()).toBe("fill");
    t.view.update(data({ showSeatChoice: true }));
    expect(block.style.visibility).toBe("visible");
  });

  it("every part of the Lobby_Screen is present (6.1)", () => {
    const t = setup();
    t.view.update(
      data({
        rows: [
          { slot: 1, player: { name: "Ann", status: "connected", phantom: false } },
          { slot: 2, player: { name: "Bot", status: "dropped", phantom: true } },
          { slot: 3, player: { name: "Cy", status: "unknown", phantom: false } },
          { slot: 4, player: null },
        ],
        shell: { status: "Reconnecting", retry: true, room: ROOM, serverFull: true },
        joinFailed: true,
        startEnabled: true,
      }),
    );
    const texts = t.root.all().map((e) => e.textContent);
    for (const text of ["Spirit Board", "Start", "Try again", "w1", "Reconnecting", "Empty seat", "Phantom", "reconnecting", "away", SERVER_FULL_MESSAGE, JOIN_FAILED_MESSAGE]) {
      expect(texts).toContain(text);
    }
    expect(t.find("task")).toHaveLength(1);
    expect(t.find("seat-row")).toHaveLength(4);
    expect(t.find("seat-candle").map((c) => c.className.split(" ")[1])).toEqual(["lit", "dim", "dim", "out"]);
    expect(t.find("lobby-right")[0]!.children).toHaveLength(0);
    expect(t.find("lobby-right")[0]!.style.width).toBe("300px");
    expect(t.find("start")[0]!.disabled).toBe(false);
    expect(t.find("server-full")[0]!.hidden).toBe(false);
    expect(t.find("join-failed")[0]!.hidden).toBe(false);
    t.find("start")[0]!.click();
    expect(t.starts()).toBe(1);
    t.view.update(null);
    expect((t.root as FakeEl).hidden).toBe(true);
  });

  it("the three Rule_Lines are in the left column in order, after the Task_Paragraph and before the QR_Card, with class rule-line and never task (3.1, 3.2, 3.4)", () => {
    const t = setup();
    t.view.update(data());
    const children = t.find("lobby-left")[0]!.children;
    const ruleLines = children.filter((c) => c.has("rule-line"));
    const taskIndex = children.findIndex((c) => c.has("task"));
    const qrIndex = children.findIndex((c) => c.has("qr-card"));
    expect(ruleLines.map((c) => c.textContent)).toEqual([
      "One of you reads the signs aloud.",
      "Another listens and moves the pointer.",
      "Together, spell the ghost's name.",
    ]);
    expect(ruleLines.every((c) => c.tag === "p" && !c.has("task"))).toBe(true);
    expect(ruleLines.every((c) => c.style.color === undefined && c.style.fontSize === undefined && c.style.fontFamily === undefined)).toBe(true);
    expect(children.indexOf(ruleLines[0]!)).toBe(taskIndex + 1);
    expect(children.indexOf(ruleLines[1]!)).toBe(taskIndex + 2);
    expect(children.indexOf(ruleLines[2]!)).toBe(taskIndex + 3);
    expect(qrIndex).toBeGreaterThan(children.indexOf(ruleLines[2]!));
    expect(t.find("task")).toHaveLength(1);
  });

  it("the Wait_Hint shows with no human Player and is hidden with one or more, in the place of the choice rows (2.9)", () => {
    const t = setup();
    t.view.update(data({ humans: 0 }));
    const hint = t.find("wait-hint")[0]!;
    expect(hint.textContent).toBe(WAIT_HINT_TEXT);
    expect(hint.textContent).toBe("Waiting for players…");
    expect(hint.hidden).toBe(false);
    expect(t.find("reserved-row")[0]!.hidden).toBe(false);
    expect(t.find("seat-block")[0]!.hidden).toBe(false);
    const middle = t.find("lobby-middle")[0]!;
    expect(middle.children.indexOf(hint)).toBeLessThan(middle.children.indexOf(t.find("reserved-row")[0]!));
    t.view.update(data({ humans: 1 }));
    expect(hint.hidden).toBe(true);
    expect(t.find("reserved-row")[0]!.hidden).toBe(false);
    expect(t.find("seat-block")[0]!.hidden).toBe(false);
    t.view.update(data({ humans: 4 }));
    expect(hint.hidden).toBe(true);
  });
});
