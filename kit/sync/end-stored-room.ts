// The sessionStorage key and the shape of a stored Screen room. Kept apart from
// shell.ts so the Picker can read the same key without importing the Screen shell.

import { encode } from "./messages.ts";
import type { SocketLike } from "./phone-link.ts";

export const STORE_KEY = "seance-screen";

export type StoredRoom = {
  tok: string; // Screen_Token
  room: string; // Room_Code
  game: string; // Game_Id: "spirit-board", "ghost-run" or "demo"
};

/**
 * Ends the stored Screen room, if there is one, so the Picker does not leave a
 * room open. The key is removed at once; one socket then sends `close-room` on
 * open and is closed. Storage and socket errors are caught. If the socket never
 * opens, the server removes the room after its grace period.
 */
export function endStoredRoom(opts: {
  storage: Pick<Storage, "getItem" | "removeItem">;
  url: string;
  openSocket: (url: string) => SocketLike;
}): void {
  try {
    const raw = opts.storage.getItem(STORE_KEY);
    if (raw === null) return;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return;
    const tok = (v as { tok?: unknown }).tok;
    if (typeof tok !== "string" || tok === "") return;

    opts.storage.removeItem(STORE_KEY);
    const socket = opts.openSocket(opts.url);
    socket.onopen = () => {
      try {
        socket.send(encode({ type: "close-room", tok }));
        socket.close();
      } catch {
        // the socket failed after opening; nothing else to do
      }
    };
    socket.onerror = () => {};
    socket.onclose = () => {};
  } catch {
    // storage or socket unavailable: the Picker still shows its cards
  }
}
