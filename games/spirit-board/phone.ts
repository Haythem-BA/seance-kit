// The Game_Phone: shows the Phone_View for the Roles this phone holds. The page entry passes in the
// Phone_Shell parts. Role names, sentences and clue texts live here and nowhere in clients/.
import type { Grant } from "../../kit/inputs/input-mode.ts";
import { mountShakeInput } from "../../kit/inputs/shake-input.ts";
import type { ShakeInput } from "../../kit/inputs/shake-input.ts";
import { mountTapInput } from "../../kit/inputs/tap-input.ts";
import { mountTiltInput } from "../../kit/inputs/tilt-input.ts";
import type { TiltInput } from "../../kit/inputs/tilt-input.ts";
import type { AudioOut } from "../../kit/outputs/audio.ts";
import type { Timer } from "../../kit/outputs/flash.ts";
import type { SoundSpec } from "../../kit/outputs/sounds.ts";
import type { TapFeedback } from "../../kit/outputs/tap-feedback.ts";
import type { Cancel, Ms } from "../../kit/sync/messages.ts";
import type { PhoneLink } from "../../kit/sync/phone-link.ts";
import { CLUE_BLINK_MS } from "./constants.ts";
import { loadThemeFonts } from "./fonts.ts";
import { CLUE_BLINK_CLASS, FAKE_TELL_CLASS, HEART_PULSE_CLASS, HEART_PULSE_MS, PHONE_CSS, themeVars } from "./look.ts";
import { dialPlace } from "./guide-dial.ts";
import { DIAL_GEOMETRY, guideDial, roleHeader } from "./phone-parts.ts";
import type { GuideDial } from "./phone-parts.ts";
import { nextPhoneView } from "./phone-view.ts";
import type { PhoneEvent, PhoneView, SeerSet } from "./phone-view.ts";
import { ROLES } from "./rules.ts";
import type { Role } from "./rules.ts";
import type { WireClue } from "./wire.ts";

export { createGrantDots } from "./grant-dots.ts";
export { ROLE_NAMES, ROLE_SENTENCES, buildJoinHeader } from "./phone-parts.ts";

export const WAITING_TEXT = "Waiting for the host to start";
export const WATCHING_TEXT = "You are watching this round.";
export const HEART_TEXT = "\u2665";

export type PhoneParts = {
  doc: Document;
  win: Window;
  link: Pick<PhoneLink, "on" | "setInput" | "sendEvent">;
  /** The shell's joined section. */
  view: HTMLElement;
  /** From the page's one Start_Tap. */
  grants: { tilt: Grant; shake: Grant };
  feedback: TapFeedback;
  /** The page's one AudioOut. */
  audio: AudioOut;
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
  loadThemeFonts(doc, async (path) => {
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
  let dial: GuideDial | null = null;
  let latestTilt: readonly number[] | null = null; // newest Tilt_Value from the Tilt_Input
  let drawnTilt: readonly number[] | null = null; // the Tilt_Value the dial shows
  let cancelFrame: Cancel | null = null;
  let cancelBlink: Cancel | null = null; // the Clue_Blink timer; null while no blink runs
  let cancelPulse: Cancel | null = null;
  let awaySeen = false;
  let disposed = false;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (className !== undefined) e.className = className;
    return e;
  };
  const text = <K extends "p" | "h2">(tag: K, content: string, className?: string): HTMLElementTagNameMap[K] => {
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
    dial = null;
    latestTilt = null;
    drawnTilt = null;
    clueList = null;
    letterLine = null;
    heart = null;
  }
  const letterText = (set: SeerSet | null): string => (set === null ? "" : `Letter ${set.n} of ${set.m}`);
  function stopBlink(): void {
    cancelBlink?.();
    cancelBlink = null;
  }
  function setBlinkClass(on: boolean): void {
    if (clueList !== null) clueList.className = on ? `clue-list ${CLUE_BLINK_CLASS}` : "clue-list";
  }
  // One Clue_Blink on the whole Clue list. A running blink restarts: the class goes off, a reflow
  // lets the CSS animation start from its first frame, and the class goes on again.
  function startBlink(): void {
    const list = clueList;
    if (list === null) return;
    stopBlink();
    setBlinkClass(false);
    void list.offsetWidth;
    setBlinkClass(true);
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
  // The phone frame loop: draws the dial at most once per frame, and only for a new Tilt_Value (22.8).
  function dialFrame(): void {
    cancelFrame = null;
    if (dial === null) return;
    if (latestTilt !== drawnTilt) {
      drawnTilt = latestTilt;
      const t = latestTilt;
      dial.draw(dialPlace(t === null ? null : [t[0] ?? 0, t[1] ?? 0], DIAL_GEOMETRY));
    }
    cancelFrame = requestFrame(dialFrame);
  }

  function fillClues(list: HTMLElement, clues: readonly WireClue[]): void {
    const items = clues.map((c) => {
      const li = el("li", c.f === 1 ? FAKE_TELL_CLASS : undefined);
      li.textContent = c.t; // never innerHTML: the text comes from the wire
      return li;
    });
    list.replaceChildren(...items);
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
      const line = text("p", letterText(seer), "letter-line");
      const list = el("ul", "clue-list");
      fillClues(list, seer?.clues ?? []);
      letterLine = line;
      clueList = list;
      // A rebuild that keeps a running blink puts the class back on the new list (6.17).
      setBlinkClass(cancelBlink !== null);
      block.append(line, list);
    } else if (role === "medium") {
      const m = mountShakeInput(doc, win, {
        grant: grants.shake,
        now,
        setTimer,
        sendEvent: (p) => link.sendEvent(p),
        feedback,
      });
      shake = m.input;
      block.append(m.element);
    } else {
      const m = mountTapInput(doc, { sendEvent: (p) => link.sendEvent(p), feedback });
      m.element.textContent = HEART_TEXT;
      m.element.className = "tap-button heart-button";
      heart = m.element;
      block.append(m.element);
    }
    return block;
  }

  function render(v: PhoneView): void {
    const nodes: HTMLElement[] = [];
    switch (v.v) {
      case "waiting":
        nodes.push(text("p", WAITING_TEXT, "waiting-view"));
        break;
      case "watch":
        nodes.push(text("p", WATCHING_TEXT, "watcher-view"));
        break;
      case "end":
        nodes.push(text("p", endText(v.res, v.name), "end-view"));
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
    cancelPulse?.();
    h.className = `tap-button heart-button ${HEART_PULSE_CLASS}`;
    cancelPulse = setTimer(HEART_PULSE_MS, () => {
      cancelPulse = null;
      h.className = "tap-button heart-button";
    });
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
    if (step.rebuild) rebuild(step.view);
    if (clueList === null) stopBlink(); // no Clue list on the page: nothing to blink
    if (step.blink && step.view.v === "roles" && step.view.seer !== null) {
      if (!step.rebuild && clueList !== null) {
        // Replace the line and every item in place; no Clue of the earlier Clue_Set stays (10.10).
        fillClues(clueList, step.view.seer.clues);
        if (letterLine !== null) letterLine.textContent = letterText(step.view.seer);
      }
      startBlink();
    }
    if (step.signal) parts.signal();
    if (step.pulse) pulse();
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

  render(current);

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelLink();
      stopInputs();
      stopBlink();
      root.replaceChildren();
    },
  };
}
