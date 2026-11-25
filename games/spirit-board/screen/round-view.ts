// The DOM of the Round_Screen: the Corner_Title, the Corner_Room, the Round_Status_Line and
// "Play again". Each element is placed from the SceneLayout, and only when the layout changes.
// Colours and fonts come from the CSS variables that look.ts sets (Theme).
import type { DomFrame } from "./screen-frame.ts";
import { STATUS_FONT_MIN_PX } from "./scene-layout.ts";
import type { Box, SceneLayout } from "./scene-layout.ts";

export const ROUND_TITLE_TEXT = "Spirit Board";
export const ROOM_PREFIX = "Room ";
export const PLAY_AGAIN_LABEL = "Play again";
export const STATUS_JOINER = " \u00b7 ";
export const STATUS_FIT_STEPS = 8;

export type RoundData = NonNullable<DomFrame["round"]>;

export type RoundViewParts = {
  doc: Document;
  /** Called by a press of "Play again" that is armed. */
  onPlayAgain(): void;
};

export type RoundView = {
  root: HTMLElement;
  /** Show this frame's Round DOM (`null` outside the Round) and place the parts if the layout changed. */
  update(round: RoundData | null, layout: SceneLayout): void;
};

export function createRoundView(parts: RoundViewParts): RoundView {
  const { doc, onPlayAgain } = parts;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const place = (e: HTMLElement, b: Box): void => {
    e.style.position = "fixed";
    e.style.left = `${b.x}px`;
    e.style.top = `${b.y}px`;
    e.style.width = `${b.w}px`;
    e.style.height = `${b.h}px`;
  };

  const cornerTitle = el("div", "corner-title", ROUND_TITLE_TEXT);
  cornerTitle.style.fontFamily = "var(--f-screen)";
  cornerTitle.style.color = "var(--c-ghost-white)";
  cornerTitle.style.textAlign = "left";

  const cornerRoom = el("div", "corner-room");
  cornerRoom.style.fontFamily = "var(--f-screen)";
  cornerRoom.style.color = "var(--c-moon)";
  cornerRoom.style.textAlign = "right";

  const statusLine = el("div", "round-status");
  statusLine.style.whiteSpace = "normal";
  statusLine.style.overflowWrap = "anywhere";
  statusLine.style.overflow = "hidden";
  statusLine.style.display = "flex";
  statusLine.style.flexDirection = "column";
  statusLine.style.justifyContent = "flex-end";
  statusLine.style.color = "var(--c-ghost-dim)";

  const playAgain = el("button", "play-again", PLAY_AGAIN_LABEL);
  playAgain.type = "button";
  playAgain.hidden = true;

  // Armed while this Round's end shows the button. A press disarms it. It arms again only after a
  // frame without the button (the Lobby or a Round that has not ended), so a second press does nothing.
  let armed = false;
  let latched = false;
  playAgain.addEventListener("click", () => {
    if (!armed) return;
    armed = false;
    playAgain.hidden = true;
    onPlayAgain();
  });

  const root = el("div", "round");
  root.hidden = true;
  root.append(cornerTitle, cornerRoom, statusLine, playAgain);

  let placedFor: SceneLayout | null = null;
  // Step the font size down by 1 px while the text overflows its box (a fake Document has no scrollHeight).
  // Measure top-aligned: with flex-end the overflow goes above the box, where scrollHeight does not count it.
  const fitStatus = (basePx: number): void => {
    statusLine.style.justifyContent = "flex-start";
    statusLine.style.fontSize = `${basePx}px`;
    let px = basePx;
    for (let i = 0; i < STATUS_FIT_STEPS; i += 1) {
      if (!(statusLine.scrollHeight > statusLine.clientHeight) || px - 1 < STATUS_FONT_MIN_PX) break;
      px -= 1;
      statusLine.style.fontSize = `${px}px`;
    }
    statusLine.style.justifyContent = "flex-end";
  };
  let fitDirty = true;
  const last: { room: string | null; status: string | null } = { room: null, status: null };

  return {
    root,
    update(round, layout) {
      root.hidden = round === null;
      if (placedFor !== layout) {
        placedFor = layout;
        place(cornerTitle, layout.cornerTitle);
        place(cornerRoom, layout.cornerRoom);
        place(statusLine, layout.status);
        place(playAgain, layout.playAgain);
        cornerTitle.style.fontSize = `${layout.text.corner}px`;
        cornerTitle.style.lineHeight = `${layout.cornerTitle.h}px`;
        cornerTitle.style.whiteSpace = "nowrap";
        cornerRoom.style.fontSize = `${layout.text.corner}px`;
        cornerRoom.style.lineHeight = `${layout.cornerRoom.h}px`;
        cornerRoom.style.whiteSpace = "nowrap";
        playAgain.style.fontSize = `${layout.text.playAgain}px`;
        fitDirty = true;
      }
      if (round === null) {
        latched = false;
        armed = false;
        playAgain.hidden = true;
        return;
      }
      const room = round.roomCode === null ? "" : ROOM_PREFIX + round.roomCode;
      if (room !== last.room) {
        last.room = room;
        cornerRoom.textContent = room;
        cornerRoom.hidden = room === "";
      }
      if (round.status !== last.status) {
        last.status = round.status;
        statusLine.textContent = round.status; // the full text, for assistive technology
        statusLine.hidden = round.status === "";
        fitDirty = true;
      }
      if (fitDirty) {
        fitDirty = false;
        if (!statusLine.hidden) fitStatus(layout.text.status);
      }
      if (!round.playAgain) {
        latched = false;
        armed = false;
        playAgain.hidden = true;
      } else if (!latched) {
        latched = true;
        armed = true;
        playAgain.hidden = false;
      }
    },
  };
}
