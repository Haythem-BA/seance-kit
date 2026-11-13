export const BAD_NAME_TEXT = "That name can't be used. Use 1–16 characters.";
export const NAME_TAKEN_TEXT = "Someone already has that name.";
export const NO_SUCH_ROOM_TEXT = "No room with that code.";
export const ROOM_LOCKED_TEXT = "That room has started.";
export const ROOM_FULL_TEXT = "That room is full.";
export const CHECK_CODE_TEXT = "Check the code or ask the host.";
export const TOO_MANY_TRIES_TEXT = "Too many tries. Wait one minute.";
export const JOIN_FAILED_TEXT = "Could not reach the room, try again.";

/** Which field the form keeps after a rejection. The other field is cleared and focused. */
export type Keep = "room" | "name" | "both";
export type RejectView = { lines: string[]; keep: Keep };

/** Text and kept field for a server rejection reason, or null for a reason the form does not show. */
export function rejectView(reason: string): RejectView | null {
  switch (reason) {
    case "bad-name":
      return { lines: [BAD_NAME_TEXT], keep: "room" };
    case "name-taken":
      return { lines: [NAME_TAKEN_TEXT], keep: "room" };
    case "no-such-room":
      return { lines: [NO_SUCH_ROOM_TEXT, CHECK_CODE_TEXT], keep: "name" };
    case "room-locked":
      return { lines: [ROOM_LOCKED_TEXT, CHECK_CODE_TEXT], keep: "name" };
    case "room-full":
      return { lines: [ROOM_FULL_TEXT, CHECK_CODE_TEXT], keep: "name" };
    case "too-many-tries":
      return { lines: [TOO_MANY_TRIES_TEXT], keep: "both" };
    default:
      return null;
  }
}

/** Reads `?room=` from a query string and uppercases it. Empty when absent. */
export function roomFromSearch(search: string): string {
  return (new URLSearchParams(search).get("room") ?? "").trim().toUpperCase();
}

export type JoinFormOptions = {
  initialRoom: string;
  onJoin: (room: string, name: string) => void;
};

export type JoinForm = {
  readonly element: HTMLElement;
  /** Shows a server rejection reason. Unknown reasons show the could-not-reach text. */
  showReject(reason: string): void;
  /** Shows the could-not-reach text after an ended `join-failed`. Keeps both fields. */
  showJoinFailed(): void;
  setRoom(room: string): void;
  clearMessage(): void;
};

/** Builds the join form: a room code field, a name field with no maxlength, and a Join button. textContent only. */
export function createJoinForm(doc: Document, opts: JoinFormOptions): JoinForm {
  const form = doc.createElement("form");
  form.className = "join-form";

  const roomLabel = doc.createElement("label");
  roomLabel.textContent = "Room code";
  const room = doc.createElement("input");
  room.type = "text";
  room.name = "room";
  room.setAttribute("autocapitalize", "characters");
  room.autocomplete = "off";
  room.spellcheck = false;
  room.value = opts.initialRoom.toUpperCase();
  roomLabel.append(room);

  const nameLabel = doc.createElement("label");
  nameLabel.textContent = "Your name";
  const name = doc.createElement("input");
  name.type = "text";
  name.name = "name";
  name.autocomplete = "off";
  nameLabel.append(name);

  const button = doc.createElement("button");
  button.type = "submit";
  button.textContent = "Join";

  const message = doc.createElement("div");
  message.className = "join-message";
  message.setAttribute("role", "alert");

  form.append(roomLabel, nameLabel, button, message);

  function setLines(lines: readonly string[]): void {
    message.replaceChildren();
    for (const line of lines) {
      const p = doc.createElement("p");
      p.textContent = line;
      message.append(p);
    }
  }

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    opts.onJoin(room.value.trim(), name.value);
  });

  return {
    element: form,
    showReject(reason) {
      const view = rejectView(reason);
      if (view === null) {
        setLines([JOIN_FAILED_TEXT]);
        return;
      }
      setLines(view.lines);
      if (view.keep === "room") {
        name.value = "";
        name.focus();
      } else if (view.keep === "name") {
        room.focus();
        room.select();
      }
    },
    showJoinFailed() {
      setLines([JOIN_FAILED_TEXT]);
    },
    setRoom(code) {
      room.value = code.toUpperCase();
    },
    clearMessage() {
      setLines([]);
    },
  };
}
