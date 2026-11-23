// Page entry of the Haunted Canvas Game_Phone. It starts the Phone_Shell and hands it the game.
import { buildJoinHeader, mountHauntedCanvasPhone, preparePhonePage } from "../../games/haunted-canvas/phone.ts";
import { startPhoneShell } from "./shell.ts";

// The page placeholder text is replaced by the shell views.
const app = document.getElementById("app");
if (app !== null) app.textContent = "";

// The page style and fonts go in before the shell shows its start and join views.
preparePhonePage(document);
startPhoneShell({
  doc: document,
  win: window,
  createGame: mountHauntedCanvasPhone,
  joinHeader: buildJoinHeader,
});
