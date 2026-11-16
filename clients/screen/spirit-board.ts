// Page entry of the Spirit Board Game_Screen. It starts the Screen_Shell and hands the
// shell parts to the game. No "New room", no Delay_Stats_Panel, no Debug_Controls.
import { installScreenLook, mountSpiritBoardScreen } from "../../games/spirit-board/screen.ts";
import { createAudioOut } from "../../kit/outputs/audio.ts";
import type { AudioContextLike } from "../../kit/outputs/audio.ts";
import { startScreenShell } from "./shell.ts";

function main(): void {
  const app = document.getElementById("app");
  if (app === null) return;
  installScreenLook(document);

  // One AudioOut per page. The Start handler unlocks it.
  const AudioCtor: (new () => AudioContextLike) | undefined =
    (window as unknown as { AudioContext?: new () => AudioContextLike }).AudioContext ??
    (window as unknown as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
  const audio = createAudioOut(AudioCtor === undefined ? null : () => new AudioCtor());

  const shell = startScreenShell({
    doc: document,
    win: window,
    phonePath: "/spirit-board/phone/",
  });

  // The page placeholder text is replaced by the game.
  app.textContent = "";
  mountSpiritBoardScreen({
    doc: document,
    win: window,
    app,
    link: shell.link,
    lobby: { status: shell.status, room: shell.room, players: shell.players },
    wsUrl: shell.wsUrl,
    audio,
  });
}

main();
