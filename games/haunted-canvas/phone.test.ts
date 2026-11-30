// @vitest-environment happy-dom
// Tests of the Paint view of the Haunted Canvas phone part (Requirements 5.2 to 5.6). A fake link
// records every setInput call. The DOM is happy-dom, the environment the other phone tests use.
import { afterEach, describe, expect, it } from "vitest";
import { voteCloseCommand, voteOpenCommand } from "../../kit/inputs/commands.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";
import type { LinkEvent, PhoneLink } from "../../kit/sync/phone-link.ts";
import { phoneKitCss } from "../../kit/look/phone-kit.ts";
import { KIT_COLOURS, phoneStyleText } from "./look/phone-style.ts";
import { mountHauntedCanvasPhone } from "./phone.ts";
import { PICTURES } from "./rules/pictures.ts";
import { FONTS } from "./theme.ts";

type Setup = {
  inputs: number[][];
  plays: string[];
  send(p: unknown): void;
  join(name: string): void;
  dispose(): void;
};

// Mounts the phone part with a fake link and a fake clips. `slot` gives the default colour (slot mod 6).
function setup(opts: { grant?: Grant; slot?: number } = {}): Setup {
  const inputs: number[][] = [];
  const plays: string[] = [];
  let listener: ((ev: LinkEvent) => void) | null = null;
  const link: Pick<PhoneLink, "on" | "setInput" | "sendEvent" | "player"> = {
    on(fn) {
      listener = fn;
      return () => {
        listener = null;
      };
    },
    setInput(v) {
      inputs.push([...v]);
    },
    sendEvent: () => "sent",
    player: { room: "ROOM", id: 1, name: "Ada", slot: opts.slot ?? 0 },
  };
  const view = document.createElement("section");
  document.body.replaceChildren(view);
  const game = mountHauntedCanvasPhone({
    doc: document,
    win: window,
    view,
    link,
    grants: { tilt: opts.grant ?? "not supported" },
    feedback: { controllerTap: () => {} },
    clips: {
      play(name) {
        plays.push(name);
        return true;
      },
    },
    now: () => 0,
    setTimer: () => () => {},
  });
  return {
    inputs,
    plays,
    send(p) {
      listener?.({ e: "broadcast", p: p as never });
    },
    join(name) {
      listener?.({ e: "joined", room: "ROOM", id: 1, name, slot: opts.slot ?? 0 });
    },
    dispose() {
      game.dispose();
    },
  };
}

function last(inputs: number[][]): number[] {
  const v = inputs.at(-1);
  if (v === undefined) throw new Error("no input sent");
  return v;
}

function pad(): HTMLElement {
  const el = document.querySelector<HTMLElement>(".hc-pad");
  if (el === null) throw new Error("no pad");
  return el;
}

const NAMES = PICTURES.map((p) => p.name);
let current: Setup | null = null;

afterEach(() => {
  current?.dispose();
  current = null;
  document.body.replaceChildren();
});

describe("Paint view", () => {
  it("shows the Paint view on paint and sends the first Brush_Input (5.1, 5.2, 5.5)", () => {
    const s = setup({ slot: 7 });
    current = s;
    s.send({ k: "paint", pic: 0 });

    expect(document.querySelector<HTMLElement>(".hc-paint")?.hidden).toBe(false);
    expect(document.querySelector<HTMLElement>(".hc-vote")?.hidden).toBe(true);
    expect(last(s.inputs)).toEqual([0.5, 0.5, 0, 1, 1]); // slot 7 mod 6 = colour 1, Medium
  });

  it("sets down to 1 with \"Painting…\" while the pad is held, and 0 when it lifts (5.4)", () => {
    const s = setup({ slot: 7 });
    current = s;
    s.send({ k: "paint", pic: 0 });

    pad().dispatchEvent(new Event("pointerdown"));
    expect(last(s.inputs)[2]).toBe(1);
    expect(document.querySelector(".hc-pad-text")?.textContent).toBe("Painting…");

    pad().dispatchEvent(new Event("pointerup"));
    expect(last(s.inputs)[2]).toBe(0);
  });

  it("changes the colour of the next Brush_Input on a colour tap and marks it (5.5)", () => {
    const s = setup({ slot: 7 });
    current = s;
    s.send({ k: "paint", pic: 0 });

    document.querySelectorAll<HTMLButtonElement>(".hc-colour")[3]!.click();
    expect(last(s.inputs)[3]).toBe(3);
    const pressed = [...document.querySelectorAll(".hc-colour")].map((b) => b.getAttribute("aria-pressed"));
    expect(pressed).toEqual(["false", "false", "false", "true", "false", "false"]);
  });

  it("calls center on the Point_Input for \"Center my brush\" (5.6)", () => {
    const s = setup({ slot: 0, grant: "granted" });
    current = s;
    s.send({ k: "paint", pic: 0 });

    // Two orientation readings, 30 degrees apart, move the dot away from the centre before Center.
    for (const alpha of [0, -30]) {
      const reading = new Event("deviceorientation") as Event & { alpha: number; beta: number; gamma: number };
      reading.alpha = alpha;
      reading.beta = 90;
      reading.gamma = 0;
      window.dispatchEvent(reading);
    }
    expect(last(s.inputs)[0]).not.toBe(0.5);

    document.querySelector<HTMLButtonElement>(".hc-center")!.click();
    expect(last(s.inputs)[0]).toBe(0.5);
    expect(last(s.inputs)[1]).toBe(0.5);
  });

  it("shows the TV remote line on the pad in sensor mode (5.2)", () => {
    const s = setup({ slot: 0, grant: "granted" });
    current = s;
    s.send({ k: "paint", pic: 0 });

    expect(document.querySelector(".hc-pad-line")?.textContent).toBe("Point the phone like a TV remote");
  });

  it("sets down to 0 when a new vote opens (5.4)", () => {
    const s = setup({ slot: 0 });
    current = s;
    s.send({ k: "paint", pic: 0 });
    pad().dispatchEvent(new Event("pointerdown"));
    expect(last(s.inputs)[2]).toBe(1);

    s.send(voteOpenCommand(2, NAMES));
    expect(last(s.inputs)[2]).toBe(0);
    expect(document.querySelector<HTMLElement>(".hc-paint")?.hidden).toBe(true);
  });
});

describe("Clips (Requirement 5)", () => {
  it("plays boo on a paint that comes after a vote-close (5.1)", () => {
    const s = setup({ slot: 0 });
    current = s;
    s.send(voteCloseCommand(1));
    s.send({ k: "paint", pic: 0 });

    expect(s.plays).toEqual(["boo"]);
  });

  it("plays no clip on a paint after a join with no vote-close since (5.2)", () => {
    const s = setup({ slot: 0 });
    current = s;
    s.join("Ada");
    s.send({ k: "paint", pic: 0 });

    expect(s.plays).toEqual([]);
  });
});

describe("Phone_Style (Requirement 4)", () => {
  const ui = `'${FONTS.ui}', 'Trebuchet MS', sans-serif`;

  // The rule body of the first rule whose selector is `selector` (the text between its braces).
  function ruleBody(selector: string): string {
    const css = phoneStyleText();
    const start = css.indexOf(`${selector} {`);
    if (start === -1) throw new Error(`no rule ${selector}`);
    return css.slice(start, css.indexOf("}", start));
  }

  it("starts with the kit phone CSS for this game (4.1)", () => {
    expect(phoneStyleText().startsWith(phoneKitCss(KIT_COLOURS, ui))).toBe(true);
  });

  it("puts the Haunted Canvas block after the kit CSS", () => {
    const kit = phoneKitCss(KIT_COLOURS, ui);
    expect(phoneStyleText().indexOf("button.hc-vote-card {")).toBeGreaterThan(kit.length);
  });

  it("makes the Vote_Card 132 px high (4.2)", () => {
    expect(ruleBody("button.hc-vote-card")).toContain("height: 132px;");
  });

  it("gives the Settings_Sheet 72 px of bottom padding (4.3)", () => {
    expect(ruleBody(".hc-sheet")).toContain("padding: 12px 20px 72px;");
  });

  it("fixes the Settings_Sheet dim layer to the viewport (4.4)", () => {
    expect(ruleBody(".hc-sheet-dim")).toContain("position: fixed;");
  });
});
