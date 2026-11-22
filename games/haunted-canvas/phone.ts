// The Phone part of Haunted Canvas. Task 4.1: the Vote view and the waiting line. The paint
// message is parsed but not shown yet (task 4.2 adds the Paint view).
// Messages that cannot be parsed are ignored (Requirement 8.3).
import { parseCommand } from "../../kit/inputs/commands.ts";
import type { OpenVote, VoteStep } from "../../kit/inputs/open-vote.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";
import { createVoteInput } from "../../kit/inputs/vote-input.ts";
import type { VoteInput } from "../../kit/inputs/vote-input.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { Json, Ms } from "../../kit/sync/messages.ts";
import type { LinkEvent, PhoneLink } from "../../kit/sync/phone-link.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectPhoneStyle } from "./look/phone-style.ts";
import { createVoteView } from "./phone/vote-view.ts";
import { parseGameMessage } from "./rules/messages.ts";

const WAITING_TEXT = "Waiting for the screen…";

/**
 * Prepares the Haunted Canvas phone page once, before the Phone_Shell starts: loads the fonts and
 * adds the Phone_Style. The page entry calls it, so the start and join views are styled too.
 */
export function preparePhonePage(doc: Document): void {
  // ensureFonts never rejects. A failed font load keeps the fallback stacks.
  void ensureFonts(doc);
  injectPhoneStyle(doc);
}

/** The parts the Phone_Shell gives the game. Written out structurally: games never import from clients/. */
export type HauntedCanvasPhoneParts = {
  doc: Document;
  win: Window;
  view: HTMLElement; // the shell's joined section
  link: Pick<PhoneLink, "on" | "setInput" | "sendEvent" | "player">;
  grants: { shake: Grant }; // from the page's one Start_Tap
  feedback: Pick<TapFeedback, "controllerTap">;
  now: () => Ms;
  setTimer: Timer;
};

export function mountHauntedCanvasPhone(parts: HauntedCanvasPhoneParts): { dispose(): void } {
  const { doc, view, link, feedback } = parts;
  view.classList.add("hc-phone-view");

  const waiting = doc.createElement("p");
  waiting.className = "hc-wait";
  waiting.textContent = WAITING_TEXT;

  const voteScreen = createVoteView(doc);
  const voteInput: VoteInput = createVoteInput({
    view: voteScreen.view,
    sendEvent: (p) => link.sendEvent(p),
    feedback,
  });
  view.replaceChildren(waiting, voteScreen.element);

  // The Vote view shows while a vote is open. The waiting line shows otherwise.
  const showCurrent = (): void => {
    const open = voteInput.state.open !== null;
    voteScreen.element.hidden = !open;
    waiting.hidden = open;
  };
  showCurrent();

  const applyStep = (step: VoteStep): void => {
    const before: OpenVote | null = voteInput.state.open;
    voteInput.apply(step);
    // A new vote, a close and a join all start the "Ends in" count again.
    if (step.k === "joined" || voteInput.state.open !== before) voteScreen.setSeconds(null);
    showCurrent();
  };

  // A game message first, then a kit command. Anything else is ignored.
  const onPayload = (p: Json): void => {
    const game = parseGameMessage(p);
    if (game !== null) {
      if (game.k === "left") voteScreen.setSeconds(game.s);
      // `paint` changes nothing until the Paint view exists (task 4.2).
      return;
    }
    const cmd = parseCommand(p);
    if (!cmd.ok) return;
    const value = cmd.value;
    if (value.k === "vote-open" || value.k === "vote-close") applyStep(value);
  };

  const cancel = link.on((ev: LinkEvent) => {
    if (ev.e === "joined") {
      voteScreen.setName(ev.name);
      applyStep({ k: "joined" });
      return;
    }
    // Game messages come as private (one Phone) or broadcast (all Phones).
    if (ev.e === "private" || ev.e === "broadcast") onPayload(ev.p);
  });

  return {
    dispose() {
      cancel();
      view.replaceChildren();
    },
  };
}
