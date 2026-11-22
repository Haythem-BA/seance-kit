// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { voteOpenCommand } from "../../../kit/inputs/commands.ts";
import type { VoteEvent } from "../../../kit/inputs/events.ts";
import { createVoteInput } from "../../../kit/inputs/vote-input.ts";
import { PICTURES } from "../rules/pictures.ts";
import { createVoteView } from "./vote-view.ts";

const NAMES = PICTURES.map((p) => p.name);

// Builds the Vote view on the page and a Vote_Input that records what it sends. Every send is "sent".
function setup() {
  const sent: VoteEvent[] = [];
  const screen = createVoteView(document);
  const input = createVoteInput({
    view: screen.view,
    sendEvent: (p) => {
      sent.push(p);
      return "sent";
    },
    feedback: { controllerTap: () => {} },
  });
  document.body.replaceChildren(screen.element);
  input.apply(voteOpenCommand(1, NAMES));
  return { screen, sent };
}

function cards(): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>(".hc-vote-card")];
}

describe("Vote view", () => {
  it("shows one card per Picture, with its name", () => {
    setup();
    const list = cards();
    expect(list).toHaveLength(7);
    expect(list.map((c) => c.querySelector(".hc-vote-card-name")?.textContent)).toEqual(NAMES);
  });

  it("sends the vote for a tap on card 3 and marks that card", () => {
    const { sent } = setup();
    cards()[3]!.click();
    expect(sent).toEqual([{ k: "vote", id: 1, c: 3 }]);
    expect(cards().map((c) => c.getAttribute("aria-pressed"))).toEqual([
      "false",
      "false",
      "false",
      "true",
      "false",
      "false",
      "false",
    ]);
  });

  it("moves the mark when another card is tapped", () => {
    const { sent } = setup();
    cards()[3]!.click();
    cards()[5]!.click();
    expect(sent).toEqual([
      { k: "vote", id: 1, c: 3 },
      { k: "vote", id: 1, c: 5 },
    ]);
    const pressed = cards().filter((c) => c.getAttribute("aria-pressed") === "true");
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toBe(cards()[5]);
  });

  it("shows the marked Picture name after \"Your vote:\"", () => {
    setup();
    cards()[3]!.click();
    const row = document.querySelector<HTMLElement>('[data-field="your-vote"]');
    expect(row?.textContent).toBe("Your vote: Haunted House");
  });

  it("shows the seconds left after \"Ends in\"", () => {
    const { screen } = setup();
    screen.setSeconds(7);
    const row = document.querySelector<HTMLElement>('[data-field="ends-in"]');
    expect(row?.textContent).toBe("Ends in 7");
  });
});
