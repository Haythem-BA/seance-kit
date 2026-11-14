// Demo_Controller: the view a joined phone shows. One scrollable column with the player line, the delay
// line, the Sound_Status line and the four inputs. It gets the Document, Window, clock and timer as
// arguments and touches no global at module load.
import { mountShakeInput } from "../../kit/inputs/shake-input.ts";
import { mountTapInput } from "../../kit/inputs/tap-input.ts";
import { mountTiltInput } from "../../kit/inputs/tilt-input.ts";
import { mountVoteInput } from "../../kit/inputs/vote-input.ts";
import { parseCommand } from "../../kit/inputs/commands.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import type { SoundStatus } from "../../kit/outputs/sound-status.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { Json, Ms } from "../../kit/sync/messages.ts";
import type { PhoneLink } from "../../kit/sync/phone-link.ts";
import type { StartGrants } from "./start-tap.ts";

/** Text for the latest Delay_Sample. */
export function delayText(sample: number | null): string {
  return sample === null ? "Delay: –" : `Delay: ${Math.round(sample)} ms`;
}

/** What the caller must do after `command`: play the Signal_Output, or nothing more. */
export type ParsedCommandUse = "signal" | "handled" | "ignored";

export type DemoControllerDeps = {
  doc: Document;
  win: Window;
  player: { name: string; slot: number };
  grants: Pick<StartGrants, "tilt" | "shake">;
  now: () => Ms;
  setTimer: Timer;
  link: Pick<PhoneLink, "setInput" | "sendEvent">;
  feedback: TapFeedback;
  soundStatus: SoundStatus;
};

export type DemoController = {
  readonly element: HTMLElement;
  showDelay(ms: number | null): void; // "Delay: –" until the first sample
  command(where: "private" | "broadcast", p: Json): ParsedCommandUse;
  dispose(): void; // stops the Tilt_Input and Shake_Input, removes listeners
};

export function createDemoController(deps: DemoControllerDeps): DemoController {
  const { doc, win, player, grants, now, setTimer, link, feedback, soundStatus } = deps;

  const root = doc.createElement("div");
  root.className = "demo-controller";
  root.style.cssText = "display:flex;flex-direction:column;gap:12px;overflow-y:auto;max-height:100%;";

  const who = doc.createElement("p");
  who.textContent = `${player.name} \u2014 slot ${player.slot + 1}`;

  const delay = doc.createElement("p");
  delay.className = "demo-delay";
  delay.textContent = delayText(null);

  const sound = doc.createElement("p");
  sound.className = "demo-sound";
  const soundText = (g: string): string => `Sound: ${g}`;
  sound.textContent = soundText(soundStatus.get());
  const cancelSound = soundStatus.onChange((g) => {
    sound.textContent = soundText(g);
  });

  const tilt = mountTiltInput(doc, win, {
    grant: grants.tilt,
    now,
    setTimer,
    setInput: (v) => link.setInput(v),
  });
  const shake = mountShakeInput(doc, win, {
    grant: grants.shake,
    now,
    setTimer,
    sendEvent: (p) => link.sendEvent(p),
    feedback,
  });
  const tap = mountTapInput(doc, { sendEvent: (p) => link.sendEvent(p), feedback });
  const vote = mountVoteInput(doc, { sendEvent: (p) => link.sendEvent(p), feedback });

  root.append(who, delay, sound, tilt.element, shake.element, tap.element, vote.element);

  let disposed = false;

  return {
    element: root,
    showDelay(ms) {
      delay.textContent = delayText(ms);
    },
    command(where, p) {
      const r = parseCommand(p);
      if (!r.ok) return "ignored"; // a rejected payload changes nothing
      const cmd = r.value;
      if (cmd.k === "signal") return where === "private" ? "signal" : "ignored";
      vote.input.apply(cmd);
      return "handled";
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      tilt.input.stop();
      shake.input.stop();
      cancelSound();
    },
  };
}
