// Page entry of the Spirit Board Game_Phone. It starts the Phone_Shell and hands the shell
// parts to the game. No Demo_Controller.
import { buildJoinHeader, createGrantDots, installPhoneLook, mountSpiritBoardPhone } from "../../games/spirit-board/phone.ts";
import { startPhoneShell } from "./shell.ts";

// The page placeholder text is replaced by the shell views.
const app = document.getElementById("app");
if (app !== null) app.textContent = "";

// The Theme look is in place before the shell shows its first view (17.2).
installPhoneLook(document);
startPhoneShell({
  doc: document,
  win: window,
  createGame: mountSpiritBoardPhone,
  grantDots: createGrantDots,
  joinHeader: buildJoinHeader,
});
