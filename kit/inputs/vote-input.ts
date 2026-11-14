// Vote_Input: one button per Choice of the Open_Vote. A tap sends one Vote_Event.
// Non-pure: it gets the Document as an argument and touches no global.
import type { TapFeedback } from "../outputs/tap-feedback.ts";
import type { Cancel } from "../sync/messages.ts";
import { voteEvent } from "./events.ts";
import type { VoteEvent } from "./events.ts";
import { NO_VOTE, markChoice, nextVoteState } from "./open-vote.ts";
import type { OpenVote, VoteState, VoteStep } from "./open-vote.ts";

export type VoteView = {
  /** Replaces the buttons. Labels go through textContent only (Requirement 4.10). */
  render(open: OpenVote | null, marked: number | null): void;
  onChoice(fn: (c: number) => void): Cancel;
};

export type VoteInputDeps = {
  view: VoteView;
  sendEvent: (p: VoteEvent) => "sent" | "not sent";
  feedback: Pick<TapFeedback, "controllerTap">;
};

export type VoteInput = {
  apply(step: VoteStep): void; // commands from the Command_Parser, and "joined"
  readonly state: VoteState;
};

export function createVoteInput(deps: VoteInputDeps): VoteInput {
  const { view, sendEvent, feedback } = deps;
  let state: VoteState = NO_VOTE;

  view.onChoice((c) => {
    const open = state.open;
    if (open === null || !Number.isInteger(c) || c < 0 || c >= open.ch.length) return;
    let result: "sent" | "not sent" = "not sent";
    try {
      result = sendEvent(voteEvent(open.id, c));
    } catch {
      // A failing link must not skip the feedback.
    }
    try {
      feedback.controllerTap(false);
    } catch {
      // Feedback errors are not the player's problem.
    }
    // Only a "sent" result marks the Choice. A tap on the marked Choice sends again.
    if (result === "sent") {
      const next = markChoice(state, c);
      if (next !== state) {
        state = next;
        view.render(next.open, next.marked);
      }
    }
  });

  return {
    apply(step) {
      const next = nextVoteState(state, step);
      if (next === state) return; // Same_Vote or ignored close: no redraw
      state = next;
      view.render(next.open, next.marked);
    },
    get state() {
      return state;
    },
  };
}

/** Builds the vote container and a DOM view for it. The container is empty while no vote is open. */
export function mountVoteInput(
  doc: Document,
  deps: Omit<VoteInputDeps, "view">,
): { element: HTMLElement; input: VoteInput } {
  const element = doc.createElement("div");
  element.className = "vote-input";
  const handlers = new Set<(c: number) => void>();
  let buttons: HTMLButtonElement[] = [];
  let shownOpen: OpenVote | null = null;

  const paintMarks = (marked: number | null) => {
    buttons.forEach((b, i) => {
      if (i === marked) {
        b.setAttribute("aria-pressed", "true");
        b.className = "vote-button marked";
      } else {
        b.setAttribute("aria-pressed", "false");
        b.className = "vote-button";
      }
    });
  };

  const view: VoteView = {
    render(open, marked) {
      if (open !== shownOpen) {
        shownOpen = open;
        buttons = (open?.ch ?? []).map((label, c) => {
          const b = doc.createElement("button");
          b.type = "button";
          b.textContent = label; // never innerHTML (Requirement 4.10)
          b.style.cssText = "touch-action:manipulation;min-height:56px;";
          b.addEventListener("click", () => {
            for (const fn of [...handlers]) fn(c);
          });
          return b;
        });
        element.replaceChildren(...buttons);
      }
      paintMarks(marked);
    },
    onChoice(fn) {
      handlers.add(fn);
      return () => {
        handlers.delete(fn);
      };
    },
  };

  const input = createVoteInput({ ...deps, view });
  return { element, input };
}
