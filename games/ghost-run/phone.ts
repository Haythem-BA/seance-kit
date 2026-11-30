// Ghost Run Game_Phone. It shows the Ready and Play views and starts the Flick_Input.
// It starts the flick input with the shake grant, so nothing is sent before the page's
// "Touch to start" tap (the shell calls mountGhostRunPhone only after that tap).
// Snag feedback: the flash comes from signal(null) (no sound), and the thud and the buzz come from
// moments. Clean, round-end and snag buzzes and sounds all go through moments, which is muted by the Mute_Toggle.

import { mountFlickInput } from "../../kit/inputs/flick-input.ts";
import type { FlickMode } from "../../kit/inputs/flick-input.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import type { Clips } from "../../kit/outputs/clips.ts";
import type { Feedback } from "../../kit/outputs/feedback.ts";
import { HAPPY_BUZZ_PATTERN, LOW_BUZZ_PATTERN, SNAG_BUZZ_PATTERN } from "../../kit/outputs/feedback-sounds.ts";
import type { SoundSpec } from "../../kit/outputs/sounds.ts";
import type { Cancel, Json, Ms } from "../../kit/sync/messages.ts";
import type { LinkEvent, PhoneLink } from "../../kit/sync/phone-link.ts";
import { ensureFonts } from "./look/fonts.ts";
import { injectPhoneStyle } from "./look/phone-style.ts";
import { FLICK_FLASH_MS, SNAG_MS } from "./phone/constants.ts";
import { createFlashLimiter } from "./phone/flash-limiter.ts";
import { formatRoundEnd } from "./phone/text.ts";
import type { GhostIndex } from "./phone/text.ts";
import { showEnd, showPlay, showReady, showSnagged, showWatch } from "./phone/views.ts";
import type { AudioOut } from "../../kit/outputs/audio.ts";
import { TAP_SOUND } from "../../kit/outputs/sounds.ts";

/**
 * Prepares the Ghost Run phone page once, before the Phone_Shell starts: loads the fonts and adds
 * the Phone_Style. The page entry calls it, so the start and join views are styled too.
 */
export function preparePhonePage(doc: Document): void {
  // ensureFonts never rejects. A failed font load keeps the fallback stacks.
  void ensureFonts(doc);
  injectPhoneStyle(doc);
}

export type GhostRunPhoneParts = {
  doc: Document;
  win: Window;
  link: Pick<PhoneLink, "on" | "setInput">;
  view: HTMLElement; // the shell's joined section
  grants: { shake: Grant }; // from the page's one Start_Tap
  signal: (sound?: SoundSpec | null) => void; // shell: Signal_Output. signal(null) is flash only.
  moments: Feedback; // shell: buzz and sound for game moments, silent while muted
  clips: Pick<Clips, "play">; // shell: recorded voices (behind-you on a snag, wind on the first Ghost_Index)
  audio: Pick<AudioOut, "isRunning" | "play">; // the page's AudioOut; the flick sound uses it
  now: () => Ms;
  setTimer: Timer;
};

function fieldsOf(p: Json): Record<string, Json> | null {
  return typeof p === "object" && p !== null && !Array.isArray(p) ? p : null;
}

/** A Ghost_Index from a message value: 0 to 3 exactly, otherwise null (Requirement 3.4). */
function ghostIndexOf(v: Json | undefined): GhostIndex | null {
  return v === 0 || v === 1 || v === 2 || v === 3 ? v : null;
}

export function mountGhostRunPhone(parts: GhostRunPhoneParts): { dispose(): void } {
  const { doc, link, view, signal, moments } = parts;
  view.classList.add("ghost-run-view");

  // The held Ghost_Index survives a reconnect in the same page. Only a lobby phase clears it.
  let ghostIndex: GhostIndex | null = null;
  let playShown = false;
  let flickMode: FlickMode = "tap";
  // The pending end of the Snagged view. Only one snag timer runs at a time.
  let cancelSnagTimer: Cancel | null = null;

  // Any view change ends a running snag timer, so the timer never draws over a newer view.
  const stopSnagTimer = (): void => {
    cancelSnagTimer?.();
    cancelSnagTimer = null;
  };

  const showReadyView = (): void => {
    stopSnagTimer();
    playShown = false;
    showReady(view);
  };

  const showPlayView = (ghost: GhostIndex): void => {
    stopSnagTimer();
    playShown = true;
    showPlay(view, ghost, flickMode);
  };

  // After SNAG_MS the view returns to Play if a Ghost_Index is held, and to Ready otherwise.
  const showSnaggedView = (): void => {
    stopSnagTimer();
    playShown = false;
    showSnagged(view);
    cancelSnagTimer = parts.setTimer(SNAG_MS, () => {
      cancelSnagTimer = null;
      if (ghostIndex !== null) showPlayView(ghostIndex);
      else showReadyView();
    });
  };

  const showWatchView = (): void => {
    stopSnagTimer();
    playShown = false;
    showWatch(view);
  };

  // An outcome other than ESCAPED or LOST leaves the current view and any running snag timer alone.
  const showEndView = (f: Record<string, Json>): void => {
    const text = formatRoundEnd(f);
    if (text.title === null) return;
    stopSnagTimer();
    playShown = false;
    showEnd(view, text);
  };

  // Feedback for one counted flick: the sound always plays, the badge flash only within the flash limit.
  // The flash uses the Phone's own badge, not parts.signal, so it does not light the whole page.
  const flashLimiter = createFlashLimiter();
  function flickFeedback(): void {
    if (parts.audio.isRunning()) {
      try {
        parts.audio.play(TAP_SOUND);
      } catch {
        // The sound is optional. A failed play must not stop the flash.
      }
    }
    const badge = view.querySelector<SVGElement>(".ghost-badge");
    if (badge === null || !flashLimiter.allow(parts.now())) return;
    badge.style.filter = "brightness(1.6)";
    parts.setTimer(FLICK_FLASH_MS, () => {
      badge.style.filter = "";
    });
  }

  const flick = mountFlickInput(doc, parts.win, {
    grant: parts.grants.shake,
    now: parts.now,
    setTimer: parts.setTimer,
    setInput: (v) => link.setInput(v),
    // Taps count only while Play is shown, so taps on Join or the name field are not Jumps.
    countTaps: () => playShown,
    onMode: (next) => {
      flickMode = next;
      if (playShown && ghostIndex !== null) showPlayView(ghostIndex);
    },
    onFlick: flickFeedback,
  });
  // Set after mount: onMode only runs later, from a timer, a motion reading or a page tap.
  flickMode = flick.mode;

  function onJoined(): void {
    if (ghostIndex !== null) showPlayView(ghostIndex);
    else showReadyView();
  }

  function onMessage(p: Json): void {
    const f = fieldsOf(p);
    if (f === null) return;
    switch (f.k) {
      case "ghost-index": {
        const ghost = ghostIndexOf(f.ghost);
        if (ghost === null) return; // not 0 to 3: the current view stays
        // Wind plays only for the first index while none is held (phone-whisper Requirement 3.2).
        const first = ghostIndex === null;
        ghostIndex = ghost;
        if (first) parts.clips.play("wind");
        showPlayView(ghost);
        return;
      }
      case "snag":
        moments.buzz(SNAG_BUZZ_PATTERN);
        moments.sound("thud");
        signal(null); // the existing flash, with no signal chime
        parts.clips.play("behind-you");
        showSnaggedView();
        return;
      case "clean":
        moments.sound("tick"); // a clean wave: a tick and no vibration
        return;
      case "watch":
        showWatchView();
        return;
      case "round-end":
        if (f.outcome === "ESCAPED") {
          moments.buzz(HAPPY_BUZZ_PATTERN);
          moments.sound("chime");
        } else if (f.outcome === "LOST") {
          moments.buzz(LOW_BUZZ_PATTERN);
          moments.sound("moan");
        }
        showEndView(f);
        return;
      case "phase":
        if (f.ph === "lobby") {
          ghostIndex = null;
          showReadyView();
        }
        return;
      default:
        return;
    }
  }

  const cancel = link.on((ev: LinkEvent) => {
    if (ev.e === "joined") {
      onJoined();
      return;
    }
    // The Phone_Shell reports ended (Requirement 3.3). The held index is dropped, so the next
    // joined view is Ready.
    if (ev.e === "ended") {
      ghostIndex = null;
      stopSnagTimer();
      return;
    }
    // Game messages come as private (one Phone) or broadcast (all Phones).
    if (ev.e === "private" || ev.e === "broadcast") onMessage(ev.p);
  });

  return {
    dispose() {
      cancel();
      stopSnagTimer();
      flick.stop();
      playShown = false;
      view.replaceChildren();
    },
  };
}
