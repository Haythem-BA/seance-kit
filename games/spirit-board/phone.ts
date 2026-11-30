// The Game_Phone: shows the Phone_View for the Roles this phone holds. The page entry passes in the
// Phone_Shell parts. Role names, sentences and clue texts live here and nowhere in clients/.
import type { Grant } from "../../kit/inputs/input-mode.ts";
import { mountShakeInput } from "../../kit/inputs/shake-input.ts";
import type { ShakeInput } from "../../kit/inputs/shake-input.ts";
import { mountTapInput } from "../../kit/inputs/tap-input.ts";
import { mountTiltInput } from "../../kit/inputs/tilt-input.ts";
import type { TiltInput } from "../../kit/inputs/tilt-input.ts";
import type { AudioOut, SoundLoop } from "../../kit/outputs/audio.ts";
import type { Clips } from "../../kit/outputs/clips.ts";
import type { Feedback } from "../../kit/outputs/feedback.ts";
import { HAPPY_BUZZ_PATTERN, SCARE_BUZZ_PATTERN } from "../../kit/outputs/feedback-sounds.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import type { SoundStatus } from "../../kit/outputs/sound-status.ts";
import type { SoundSpec } from "../../kit/outputs/sounds.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { Cancel, Ms } from "../../kit/sync/messages.ts";
import type { PhoneLink } from "../../kit/sync/phone-link.ts";
import { blend } from "./look/blend.ts";
import { CLUE_BLINK_MS, JUMP_SCARE_MS } from "./constants.ts";
import { flickGate } from "./look/flash-guard.ts";
import type { FlickGate } from "./look/flash-guard.ts";
import { loadScreenFont } from "./look/fonts.ts";
import { CHIME, RUMBLE, STING, THUMP, WHISPER } from "./phone/phone-sounds.ts";
import { CLUE_BLINK_CLASS, FAKE_TELL_CLASS, FLICK_CLASS, HEART_BUTTON_GLOW_CLASS, HEART_BUTTON_PULSE_CLASS, PHONE_CSS, themeVars } from "./look/look.ts";
import { dialPlace } from "./phone/guide-dial.ts";
import { FAKE_TELL_FLICK_MS, HEART_BUTTON_SHOWN_MS, RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, SOUND_RAMP_MS } from "./look/motion.ts";
import { DIAL_GEOMETRY, SPIRIT_GLASS_CLASS, SPIRIT_GLASS_LIT_CLASS, buildSeatView, clueCards, guideDial, roleHeader, spiritGlass, styleHeartButton } from "./phone/phone-parts.ts";
import type { GuideDial } from "./phone/phone-parts.ts";
import { flickDue } from "./phone/phone-fx.ts";
import { nextPhoneView } from "./phone/phone-view.ts";
import type { PhoneEvent, PhoneView, SeerSet } from "./phone/phone-view.ts";
import { ROLES } from "./rules/rules.ts";
import type { Role } from "./rules/rules.ts";
import type { WireClue } from "./rules/wire.ts";

export { createGrantDots } from "./phone/grant-dots.ts";
export { ROLE_NAMES, ROLE_SENTENCES, buildJoinHeader } from "./phone/phone-parts.ts";

export const WAITING_TEXT = "Waiting for the host to start";
export const WATCHING_TEXT = "You are watching this round.";
export const HEART_TEXT = "\u2665";

export type PhoneParts = {
  doc: Document;
  win: Window;
  link: Pick<PhoneLink, "on" | "setInput" | "sendEvent" | "player">;
  /** The shell's joined section. */
  view: HTMLElement;
  /** From the page's one Start_Tap. */
  grants: { tilt: Grant; shake: Grant };
  feedback: TapFeedback;
  /** Shell: buzz and sound for game moments, silent while muted. */
  moments: Feedback;
  /** The page's one AudioOut. */
  audio: AudioOut;
  /** The shell's recorded clips. Ambience only: no flash, no haptics. */
  clips: Pick<Clips, "play">;
  /** The shell's Sound_Status. Without it the game plays no Whisper and no Sting. */
  soundStatus?: Pick<SoundStatus, "get">;
  /** True when the Flash layer shows, false when it hides. */
  onFlash: (fn: (lit: boolean) => void) => Cancel;
  /** Shell: Signal_Output with the given sound, plus the Sound_Status update. */
  signal: (sound?: SoundSpec) => void;
  now: () => Ms;
  setTimer: Timer;
  /** Runs `fn` once at the next animation frame. Defaults to `win.requestAnimationFrame`. */
  frame?: (fn: () => void) => Cancel;
};

/**
 * Sets every Theme variable on <html>, adds the one <style> with PHONE_CSS and starts the Theme
 * font load (same-origin fetch). The page entry calls it before the Phone_Shell starts, so the
 * "Touch to start" view is styled from the first painted frame (17.2).
 */
export function installPhoneLook(doc: Document): void {
  const root = doc.documentElement;
  for (const [name, value] of Object.entries(themeVars())) root.style.setProperty(name, value);
  const style = doc.createElement("style");
  style.textContent = PHONE_CSS;
  (doc.head ?? root).append(style);
  loadScreenFont(doc, async (path) => {
    const res = await fetch(path, { credentials: "same-origin" });
    if (!res.ok) throw new Error(`font fetch failed: ${res.status}`);
    return res.arrayBuffer();
  });
}

export function endText(res: "won" | "lost", name: string): string {
  return `${res === "won" ? "Won" : "Lost"}: ${name}`;
}

export function mountSpiritBoardPhone(parts: PhoneParts): { dispose(): void } {
  const { doc, win, link, view: root, grants, feedback, now, setTimer } = parts;

  let current: PhoneView = { v: "waiting" };
  let tilt: TiltInput | null = null;
  let shake: ShakeInput | null = null;
  let clueList: HTMLElement | null = null;
  let letterLine: HTMLElement | null = null;
  let heart: HTMLElement | null = null;
  let glass: HTMLElement | null = null;
  let flashLit = false; // true exactly while the Flash shows, from parts.onFlash
  let dial: GuideDial | null = null;
  let latestTilt: readonly number[] | null = null; // newest Tilt_Value from the Tilt_Input
  let drawnTilt: readonly number[] | null = null; // the Tilt_Value the dial shows
  let cancelFrame: Cancel | null = null;
  let cancelBlink: Cancel | null = null; // the Clue_Blink timer; null while no blink runs
  let cancelPulse: Cancel | null = null;
  let cancelLaugh: Cancel | null = null; // the timer that plays `laugh` after the Scare_Buzz
  // The Fake_Tell: the text of the shown Fake_Clues, when it first showed, the last due flick, the
  // phone flick gate and the timer that ends a running flick (4.9, 18.7).
  let fakeKey: string | null = null;
  let fakeShownAt: Ms = 0;
  let lastDue: Ms | null = null;
  let gate: FlickGate = { lastFlick: null, waiting: false };
  let cancelFlick: Cancel | null = null;
  let awaySeen = false;
  let disposed = false;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (className !== undefined) e.className = className;
    return e;
  };
  const text = <K extends "p" | "h2" | "h3">(tag: K, content: string, className?: string): HTMLElementTagNameMap[K] => {
    const e = el(tag, className);
    e.textContent = content;
    return e;
  };

  function stopInputs(): void {
    tilt?.stop();
    shake?.stop();
    tilt = null;
    shake = null;
    cancelPulse?.();
    cancelPulse = null;
    cancelFrame?.();
    cancelFrame = null;
    stopFlick();
    dial = null;
    latestTilt = null;
    drawnTilt = null;
    clueList = null;
    letterLine = null;
    heart = null;
    glass = null;
  }
  function setGlassLit(g: HTMLElement, lit: boolean): void {
    g.className = lit ? `${SPIRIT_GLASS_CLASS} ${SPIRIT_GLASS_LIT_CLASS}` : SPIRIT_GLASS_CLASS;
  }
  // The Keeper's tap plays the Thump only while the audio context runs. The kit already checks the
  // Sound_Status; a tap that finds the context stopped gets no Thump and nothing is queued (20.9).
  const heartFeedback: Pick<TapFeedback, "controllerTap"> = {
    controllerTap(withSound, sound) {
      let running = false;
      try {
        running = parts.audio.isRunning();
      } catch {
        // No audio object: the tap still gets its haptic and resume.
      }
      feedback.controllerTap(withSound && running, sound);
    },
  };
  // The Whisper and the Sting play only while the Sound_Status is "granted" and the audio context
  // runs. A sound that finds either missing is dropped, never queued for later (20.9).
  // Returns true only when the sound played.
  function playSound(spec: SoundSpec): boolean {
    try {
      if (parts.soundStatus?.get() !== "granted") return false;
      if (!parts.audio.isRunning()) return false;
      parts.audio.play(spec);
      return true;
    } catch {
      // A failed sound is not an error for the player.
      return false;
    }
  }
  // A recorded clip. The clips module checks the audio context and Mute itself (4.1, 4.2).
  function playClip(name: "psst" | "wooo" | "laugh"): void {
    try {
      parts.clips.play(name);
    } catch {
      // A failed clip is not an error for the player.
    }
  }
  // The Rumble (20.4, 20.9, 20.11, 20.13). `intensity` is the kept Intensity: 0 after each joined,
  // then the latest reported one, also when no Guide view shows.
  let intensity = 0;
  let rumble: SoundLoop | null = null;
  const isGuideView = (v: PhoneView): boolean => v.v === "roles" && v.roles.includes("guide");
  const rumbleLevel = (): number => blend(RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, intensity);
  // The Rumble starts only while sound is available at the time the Guide view is built (20.9).
  function startRumble(): void {
    try {
      if (parts.soundStatus?.get() !== "granted" || !parts.audio.isRunning()) return;
      const loop = parts.audio.loop(RUMBLE);
      loop.setLevel(rumbleLevel(), SOUND_RAMP_MS);
      rumble = loop;
    } catch {
      // No loop: the Guide view works without the Rumble.
    }
  }
  function rampRumble(): void {
    try {
      rumble?.setLevel(rumbleLevel(), SOUND_RAMP_MS);
    } catch {
      // A failed ramp leaves the level as it is.
    }
  }
  function stopRumble(): void {
    const loop = rumble;
    rumble = null;
    try {
      loop?.stop(SOUND_RAMP_MS);
    } catch {
      // The reference is already cleared; nothing else to stop.
    }
  }
  const isFake = (card: Element): boolean => (card.className as string).split(" ").includes(FAKE_TELL_CLASS);
  const fakeCards = (): Element[] => (clueList === null ? [] : Array.from(clueList.children).filter(isFake));
  function setFlickClass(on: boolean): void {
    for (const card of fakeCards()) card.className = on ? `clue-card ${FAKE_TELL_CLASS} ${FLICK_CLASS}` : `clue-card ${FAKE_TELL_CLASS}`;
  }
  function stopFlick(): void {
    cancelFlick?.();
    cancelFlick = null;
  }
  // Keeps the shown-at time while the same Fake_Clue text stays shown; a new text resets it.
  function syncFake(): void {
    const fakes = fakeCards();
    const key = fakes.length === 0 ? null : fakes.map((c) => c.textContent ?? "").join("\n");
    if (key === fakeKey) return;
    fakeKey = key;
    fakeShownAt = now();
    lastDue = null;
    stopFlick();
  }
  function flickFrame(): void {
    if (fakeKey === null) return;
    const t = now();
    const due = flickDue(fakeShownAt, lastDue, t);
    if (due !== null) lastDue = due;
    const r = flickGate(gate, t, due !== null);
    gate = r.g;
    if (!r.flick) return;
    stopFlick();
    setFlickClass(true);
    cancelFlick = setTimer(FAKE_TELL_FLICK_MS, () => {
      cancelFlick = null;
      setFlickClass(false);
    });
  }
  const letterText = (set: SeerSet | null): string => (set === null ? "" : `Letter ${set.n} of ${set.m}`);
  function stopBlink(): void {
    cancelBlink?.();
    cancelBlink = null;
  }
  function setBlinkClass(on: boolean): void {
    if (clueList !== null) clueList.className = on ? `clue-list ${CLUE_BLINK_CLASS}` : "clue-list";
  }
  // One Clue_Blink on the whole Clue list. A blink while one shows only re-arms the timer: the
  // class stays on, so there is no new dip (4.9).
  function startBlink(): void {
    if (clueList === null) return;
    const running = cancelBlink !== null;
    stopBlink();
    if (!running) setBlinkClass(true);
    cancelBlink = setTimer(CLUE_BLINK_MS, () => {
      cancelBlink = null;
      setBlinkClass(false);
    });
  }

  const requestFrame = (fn: () => void): Cancel | null => {
    if (parts.frame !== undefined) return parts.frame(fn);
    if (typeof win.requestAnimationFrame !== "function") return null;
    const id = win.requestAnimationFrame(() => fn());
    return () => win.cancelAnimationFrame(id);
  };
  // The phone frame loop: draws the dial at most once per frame, and only for a new Tilt_Value
  // (22.8), and starts the Fake_Tell flicks the flick gate allows.
  function dialFrame(): void {
    cancelFrame = null;
    if (dial === null && clueList === null) return;
    flickFrame();
    if (dial !== null && latestTilt !== drawnTilt) {
      drawnTilt = latestTilt;
      const t = latestTilt;
      dial.draw(dialPlace(t === null ? null : [t[0] ?? 0, t[1] ?? 0], DIAL_GEOMETRY));
    }
    cancelFrame = requestFrame(dialFrame);
  }

  function fillClues(list: HTMLElement, clues: readonly WireClue[]): void {
    list.replaceChildren(...clueCards(doc, clues)); // textContent only: the text comes from the wire
  }

  function roleBlock(role: Role, seer: SeerSet | null): HTMLElement {
    const block = el("section", "role");
    block.append(...roleHeader(doc, role));
    if (role === "guide") {
      const m = mountTiltInput(doc, win, {
        grant: grants.tilt,
        now,
        setTimer,
        setInput: (v) => {
          latestTilt = v; // the dial draws it at the next frame, never here
          link.setInput(v);
        },
      });
      tilt = m.input;
      const d = guideDial(doc);
      dial = d;
      block.append(m.element, d.element);
      cancelFrame = requestFrame(dialFrame);
    } else if (role === "seer") {
      const line = text("h3", letterText(seer), "letter-line");
      const list = el("ul", "clue-list");
      fillClues(list, seer?.clues ?? []);
      letterLine = line;
      clueList = list;
      // A rebuild that keeps a running blink puts the class back on the new list (6.17).
      setBlinkClass(cancelBlink !== null);
      block.append(line, list);
      if (cancelFrame === null) cancelFrame = requestFrame(dialFrame);
    } else if (role === "medium") {
      const m = mountShakeInput(doc, win, {
        grant: grants.shake,
        now,
        setTimer,
        sendEvent: (p) => link.sendEvent(p),
        feedback,
      });
      shake = m.input;
      const g = spiritGlass(doc);
      setGlassLit(g, flashLit); // a rebuild during a Flash keeps the light on
      glass = g;
      block.append(g, m.element);
    } else {
      const m = mountTapInput(doc, { sendEvent: (p) => link.sendEvent(p), feedback: heartFeedback, sound: THUMP });
      m.element.textContent = HEART_TEXT;
      styleHeartButton(m.element);
      heart = m.element;
      block.append(m.element);
    }
    return block;
  }

  // The player's own name and Slot, from the link; no name before the join.
  const seat = (): { name: string | null; slot: number } => {
    const p = link.player;
    return p === null ? { name: null, slot: 0 } : { name: p.name, slot: p.slot };
  };

  function render(v: PhoneView): void {
    const nodes: HTMLElement[] = [];
    switch (v.v) {
      case "waiting":
        nodes.push(buildSeatView(doc, { look: "lit", ...seat(), message: WAITING_TEXT, messageClass: "waiting-view" }));
        break;
      case "watch":
        nodes.push(text("p", WATCHING_TEXT, "watcher-view"));
        break;
      case "end":
        nodes.push(
          buildSeatView(doc, {
            look: v.res === "lost" ? "out" : "cold",
            ...seat(),
            message: endText(v.res, v.name),
            messageClass: "end-view",
          }),
        );
        break;
      case "roles":
        for (const role of ROLES) if (v.roles.includes(role)) nodes.push(roleBlock(role, v.seer));
        break;
    }
    root.replaceChildren(...nodes);
  }

  function rebuild(v: PhoneView): void {
    stopInputs(); // at most one of each input, whatever arrives (10.9, 11.8)
    render(v);
  }

  function pulse(): void {
    const h = heart;
    if (h === null) return;
    // A Beat_Cue while the classes are on only re-arms the timer: no new dip (4.9).
    const on = cancelPulse !== null;
    cancelPulse?.();
    if (!on) h.className = `tap-button heart-button ${HEART_BUTTON_PULSE_CLASS} ${HEART_BUTTON_GLOW_CLASS}`;
    cancelPulse = setTimer(HEART_BUTTON_SHOWN_MS, () => {
      cancelPulse = null;
      h.className = "tap-button heart-button";
    });
  }

  // The Scare_Buzz of a Lost Phase (21.7, 21.8): one buzz through the shell's moments, with no synthesized sound
  // and no switch haptic. A phone without navigator.vibrate, or one that throws, shows the End_View all the same.
  // The scream `wooo` plays at once, and `laugh` JUMP_SCARE_MS later through setTimer (4.2, 4.3).
  function runScareBuzz(): void {
    try {
      parts.moments.buzz(SCARE_BUZZ_PATTERN);
    } catch {
      // No vibration is not an error for the player.
    }
    playClip("wooo");
    cancelLaugh?.();
    cancelLaugh = setTimer(JUMP_SCARE_MS, () => {
      cancelLaugh = null;
      playClip("laugh");
    });
  }

  // The win moment (4.1): the happy buzz and the chime, from the same handler.
  function runWinMoment(): void {
    try {
      parts.moments.buzz(HAPPY_BUZZ_PATTERN);
      parts.moments.sound("chime");
    } catch {
      // A failed buzz or sound is not an error for the player.
    }
  }

  function sendSync(): void {
    try {
      link.sendEvent({ k: "sync" });
    } catch {
      // A failing link is not the view's problem.
    }
  }

  function handle(ev: PhoneEvent): void {
    const step = nextPhoneView(current, ev);
    current = step.view;
    if (ev.e === "joined") intensity = 0;
    if (step.intensity !== null) intensity = step.intensity;
    if (step.rebuild) {
      rebuild(step.view);
      stopRumble(); // a rebuild to any other view stops the Rumble here (20.13)
      if (isGuideView(step.view)) startRumble();
    } else if (step.intensity !== null) {
      rampRumble();
    }
    if (clueList === null) stopBlink(); // no Clue list on the page: nothing to blink
    if (step.blink && step.view.v === "roles" && step.view.seer !== null) {
      if (!step.rebuild && clueList !== null) {
        // Replace the line and every item in place; no Clue of the earlier Clue_Set stays (10.10).
        fillClues(clueList, step.view.seer.clues);
        if (letterLine !== null) letterLine.textContent = letterText(step.view.seer);
      }
      startBlink();
    }
    syncFake();
    if (step.signal) parts.signal(CHIME);
    // `psst` goes with the Whisper: only when the Whisper itself plays (4.1).
    if (step.whisper && playSound(WHISPER)) playClip("psst");
    if (step.sting) playSound(STING);
    if (step.pulse) pulse();
    if (step.scareBuzz) runScareBuzz();
    if (step.win) runWinMoment();
  }

  const cancelLink = link.on((ev) => {
    if (disposed) return;
    switch (ev.e) {
      case "joined":
        handle({ e: "joined" });
        sendSync();
        return;
      case "private":
      case "broadcast":
        handle({ e: ev.e, p: ev.p });
        return;
      case "status":
        if (ev.status === "screen-away") {
          awaySeen = true;
        } else {
          if (ev.status === "connected" && awaySeen) sendSync();
          awaySeen = false;
        }
        return;
      default:
        return;
    }
  });

  // The Spirit_Glass follows the kit Flash exactly: it lights and darkens with it, at no other time.
  const cancelFlash = parts.onFlash((lit) => {
    flashLit = lit;
    if (glass !== null) setGlassLit(glass, lit);
  });

  render(current);

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelFlash();
      cancelLink();
      stopInputs();
      stopBlink();
      stopRumble();
      cancelLaugh?.(); // a `laugh` still due after the dispose does not play (4.3)
      cancelLaugh = null;
      root.replaceChildren();
    },
  };
}
