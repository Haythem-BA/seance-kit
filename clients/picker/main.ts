import { renderPicker } from "./picker.ts";
import { GAMES } from "./games.ts";

renderPicker(document, document.getElementById("app") as HTMLElement, GAMES);
