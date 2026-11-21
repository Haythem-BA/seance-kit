import { renderPicker } from "./picker.ts";
import { GAMES } from "./games.ts";
import { endStoredRoom } from "../../kit/sync/end-stored-room.ts";
import type { SocketLike } from "../../kit/sync/phone-link.ts";

// Same rule as wsUrl() in clients/screen/shell.ts: ws or wss from the page protocol.
const wsUrl = `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`;

// A stored Screen room from an earlier game is ended before the cards show.
// The cards do not wait for the socket. Reading sessionStorage can throw when
// storage is blocked, so the access is guarded.
let storage: Pick<Storage, "getItem" | "removeItem"> | null = null;
try {
  storage = sessionStorage;
} catch {
  storage = null;
}
if (storage !== null) {
  endStoredRoom({
    storage,
    url: wsUrl,
    openSocket: (url) => new WebSocket(url) as unknown as SocketLike,
  });
}

renderPicker(document, document.getElementById("app") as HTMLElement, GAMES);
