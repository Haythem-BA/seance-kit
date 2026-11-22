// Page entry of the Haunted Canvas Game_Screen. It starts the Screen_Shell and hands the shell
// parts to the game stub. The game makes its own Phantoms through screen.ts.
import { mountHauntedCanvasScreen } from "../../games/haunted-canvas/screen.ts";
import { startScreenShell } from "./shell.ts";

function main(): void {
  const app = document.getElementById("app");
  if (app === null) return;

  const shell = startScreenShell({
    doc: document,
    win: window,
    phonePath: "/haunted-canvas/phone/",
    gameId: "haunted-canvas",
  });

  // The page placeholder text is replaced by the game.
  app.textContent = "";
  mountHauntedCanvasScreen({ doc: document, win: window, app, link: shell.link, wsUrl: shell.wsUrl, shell });
}

main();
