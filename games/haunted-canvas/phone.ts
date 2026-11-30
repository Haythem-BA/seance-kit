// The Phone part of Haunted Canvas: the waiting line, the Vote view (task 4.1) and the Paint view
// (task 4.2). Messages that cannot be parsed are ignored (Requirement 8.3).
import { parseCommand } from "../../kit/inputs/commands.ts";
import type { OpenVote, VoteStep } from "../../kit/inputs/open-vote.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";
import { mountPointInput } from "../../kit/inputs/point-input.ts";
import type { PointInput } from "../../kit/inputs/point-input.ts";
import type { PointValue } from "../../kit/inputs/point.ts";
import type { InputMode } from "../../kit/inputs/input-mode.ts";
import { createVoteInput } from "../../kit/inputs/vote-input.ts";
import type { VoteInput } from "../../kit/inputs/vote-input.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { Json, Ms } from "../../kit/sync/messages.ts";
import type { LinkEvent, PhoneLink } from "../../kit/sync/phone-link.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectPhoneStyle } from "./look/phone-style.ts";
import { createPaintView } from "./phone/paint-view.ts";
import { createSettingsSheet } from "./phone/settings-sheet.ts";
import { createVoteView } from "./phone/vote-view.ts";
import { brushInput, COLOURS, DEFAULT_SIZE, defaultColour } from "./rules/brush.ts";
import type { Brush } from "./rules/brush.ts";
import { PICTURES } from "./rules/pictures.ts";
import { parseGameMessage } from "./rules/messages.ts";
import type { Clips } from "../../kit/outputs/clips.ts";

export { buildJoinHeader } from "./phone/join-header.ts";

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
  grants: { tilt: Grant }; // the Orientation_Grant (Aim pointing), from the page's one Start_Tap
  feedback: Pick<TapFeedback, "controllerTap">;
  clips: Pick<Clips, "play">; // shell: recorded ambience (boo after a vote closes)
  now: () => Ms;
  setTimer: Timer;
};

export function mountHauntedCanvasPhone(parts: HauntedCanvasPhoneParts): { dispose(): void } {
  const { doc, win, view, link, feedback, grants, clips, now, setTimer } = parts;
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

  // The Brush of this phone. The colour starts from the slot (Requirement 5.5).
  const brush: Brush = {
    x: 0.5,
    y: 0.5,
    down: false,
    colour: defaultColour(link.player?.slot ?? 0),
    size: DEFAULT_SIZE,
  };
  let painting = false; // the Paint view shows and Brush_Input is sent
  let fallback = false; // a fallback mode: the pad says "Drag to paint"
  let point: PointInput | null = null; // started once, on the first `paint`
  // True from a vote-close until the next join, vote-open or paint. Only a paint that follows a
  // vote-close plays boo (phone-whisper Requirement 5.1); a paint after a join alone plays nothing (5.2).
  let closedSinceJoin = false;

  // Sends the Brush_Input. Only while the Paint view shows.
  const update = (): void => {
    if (!painting) return;
    paintScreen.render(brush, fallback);
    link.setInput(brushInput(brush));
  };

  const paintScreen = createPaintView(doc, {
    onColour(c) {
      brush.colour = c;
      update();
    },
    onDown(down) {
      if (!painting || sheet.open) return;
      brush.down = down;
      update();
    },
    onDrag(dx, dy, width, height) {
      if (!painting || sheet.open || !fallback) return;
      point?.drag(dx, dy, width, height);
    },
    onCenter() {
      point?.center();
    },
    onGear() {
      sheet.show({
        speed: point?.speed ?? "normal",
        size: brush.size,
        colour: COLOURS[brush.colour]?.hex ?? COLOURS[0].hex,
      });
    },
  });
  paintScreen.setPlayerName(link.player?.name ?? null);

  // The Settings_Sheet: Speed goes to the Point_Input, Size to the Brush. Opening it sets down to 0.
  const sheet = createSettingsSheet(doc, {
    onSpeed(s) {
      point?.setSpeed(s);
    },
    onSize(size) {
      brush.size = size;
      update();
    },
    onOpenChange(open) {
      if (!open || !painting) return;
      brush.down = false;
      update();
    },
  });

  view.replaceChildren(waiting, voteScreen.element, paintScreen.element, sheet.element);

  // The Vote view shows while a vote is open, the Paint view while painting, the waiting line otherwise.
  const showCurrent = (): void => {
    const open = voteInput.state.open !== null;
    paintScreen.element.hidden = !painting;
    voteScreen.element.hidden = painting || !open;
    waiting.hidden = painting || open;
  };

  // Leaving the Paint view: the down flag goes to 0 and that value is sent once.
  const leavePaint = (): void => {
    if (!painting) return;
    sheet.hide();
    brush.down = false;
    painting = false;
    link.setInput(brushInput(brush));
    showCurrent();
  };

  const onMode = (m: InputMode): void => {
    fallback = m !== "sensor";
    update();
  };

  const onPoint = (p: PointValue): void => {
    brush.x = p[0];
    brush.y = p[1];
    update();
  };

  const showPaint = (pic: number): void => {
    paintScreen.setPicture(PICTURES[pic]?.name ?? null);
    painting = true;
    if (point === null) {
      point = mountPointInput(win, { grant: grants.tilt, now, setTimer, onPoint, onMode });
    }
    brush.down = false;
    point.center();
    showCurrent();
    update();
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
      if (game.k === "paint") {
        if (closedSinceJoin) clips.play("boo");
        closedSinceJoin = false;
        showPaint(game.pic);
      }
      return;
    }
    const cmd = parseCommand(p);
    if (!cmd.ok) return;
    const value = cmd.value;
    if (value.k === "vote-open") {
      closedSinceJoin = false;
      leavePaint();
      applyStep(value);
    } else if (value.k === "vote-close") {
      closedSinceJoin = true;
      applyStep(value);
    }
  };

  const cancel = link.on((ev: LinkEvent) => {
    if (ev.e === "joined") {
      closedSinceJoin = false;
      paintScreen.setPlayerName(ev.name);
      leavePaint();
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
      point?.stop();
      point = null;
      painting = false;
      view.replaceChildren();
    },
  };
}
