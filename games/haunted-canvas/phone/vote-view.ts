// The Vote view of the Haunted Canvas Game_Phone (Requirements 3.1 to 3.3). It is the kit VoteView
// for createVoteInput: render(open, marked) builds one Picture card per Choice, and onChoice reports
// a tap. The name, the "Ends in" seconds and the "Your vote" line are set by the phone part.
// Labels go through textContent only.
import type { OpenVote } from "../../../kit/inputs/open-vote.ts";
import type { VoteView } from "../../../kit/inputs/vote-input.ts";
import type { Cancel } from "../../../kit/sync/messages.ts";
import { PICTURES } from "../rules/pictures.ts";
import { PALETTE } from "../theme.ts";

export type VoteScreen = {
  element: HTMLElement;
  view: VoteView;
  /** Shows "<name> · vote", or nothing when the name is null or empty. */
  setName(name: string | null): void;
  /** The seconds left from the screen's `left` message, or null for none yet. */
  setSeconds(s: number | null): void;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const TITLE_TEXT = "Pick a picture";
const LINE_TEXT = "You can change your vote until time runs out.";

export function createVoteView(doc: Document): VoteScreen {
  const element = doc.createElement("div");
  element.className = "hc-vote";

  const nameEl = doc.createElement("div");
  nameEl.className = "hc-p-name";

  const title = doc.createElement("h2");
  title.className = "hc-p-title";
  title.textContent = TITLE_TEXT;

  const line = doc.createElement("p");
  line.className = "hc-p-line";
  line.textContent = LINE_TEXT;

  const grid = doc.createElement("div");
  grid.className = "hc-vote-grid";

  // "Your vote: <name>" and "Ends in <s>". The value spans carry data-field for the tests.
  const foot = doc.createElement("div");
  foot.className = "hc-vote-foot";

  const yourRow = doc.createElement("div");
  yourRow.className = "hc-foot-row";
  yourRow.dataset.field = "your-vote";
  const yourLabel = doc.createElement("span");
  yourLabel.textContent = "Your vote:";
  const yourValue = doc.createElement("span");
  yourValue.className = "hc-foot-value";
  yourRow.append(yourLabel, " ", yourValue);

  const endsRow = doc.createElement("div");
  endsRow.className = "hc-foot-row";
  endsRow.dataset.field = "ends-in";
  const endsLabel = doc.createElement("span");
  endsLabel.textContent = "Ends in";
  const endsValue = doc.createElement("span");
  endsValue.className = "hc-foot-value";
  endsRow.append(endsLabel, " ", endsValue);

  foot.append(yourRow, endsRow);
  element.append(nameEl, title, line, grid, foot);

  const handlers = new Set<(c: number) => void>();
  let shown: OpenVote | null = null;
  let cards: HTMLButtonElement[] = [];

  const buildCard = (label: string, c: number): HTMLButtonElement => {
    const card = doc.createElement("button");
    card.type = "button";
    card.className = "hc-vote-card";
    card.setAttribute("aria-pressed", "false");

    const picture = PICTURES[c];
    if (picture !== undefined) {
      const svg = doc.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 120 120");
      svg.setAttribute("aria-hidden", "true");
      const path = doc.createElementNS(SVG_NS, "path");
      path.setAttribute("d", picture.d);
      if (picture.dashed) {
        path.setAttribute("stroke", PALETTE.faint);
        path.setAttribute("stroke-dasharray", "8 7");
      }
      svg.append(path);
      card.append(svg);
    }

    const name = doc.createElement("span");
    name.className = "hc-vote-card-name";
    name.textContent = label; // never innerHTML
    card.append(name);

    card.addEventListener("click", () => {
      for (const fn of [...handlers]) fn(c);
    });
    return card;
  };

  const paintMarks = (marked: number | null): void => {
    cards.forEach((card, c) => {
      const on = c === marked;
      card.classList.toggle("marked", on);
      card.setAttribute("aria-pressed", on ? "true" : "false");
    });
  };

  const view: VoteView = {
    render(open, marked) {
      // A new Open_Vote object means new Choices. A mark on the same vote keeps the cards.
      if (open !== shown) {
        shown = open;
        cards = (open?.ch ?? []).map((label, c) => buildCard(label, c));
        grid.replaceChildren(...cards);
      }
      paintMarks(marked);
      yourValue.textContent = open !== null && marked !== null ? (open.ch[marked] ?? "") : "";
    },
    onChoice(fn) {
      handlers.add(fn);
      return (): void => {
        handlers.delete(fn);
      };
    },
  };

  return {
    element,
    view,
    setName(name) {
      nameEl.textContent = name ? `${name} · vote` : "";
    },
    setSeconds(s) {
      endsValue.textContent = s === null ? "" : String(s);
    },
  };
}

export type { Cancel };
