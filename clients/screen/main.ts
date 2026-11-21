import type { DelayStatsTable } from "../../kit/sync/delay-stats.ts";
import { createDelayPanel, isDebugOn } from "./delay-panel.ts";
import { mountDebugControls } from "./debug-controls.ts";
import type { DebugControls } from "./debug-controls.ts";
import { startScreenShell } from "./shell.ts";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className !== undefined) e.className = className;
  return e;
}

function main(): void {
  const app = document.getElementById("app");
  if (app === null) return;

  // The debug controls need the link, which the shell creates; the Player list asks for them lazily.
  let debugControls: DebugControls | null = null;
  const shell = startScreenShell({
    doc: document,
    win: window,
    phonePath: "/phone/",
    gameId: "demo",
    playerExtra: (p) => debugControls?.extra(p) ?? null,
  });
  const link = shell.link;

  const actionsEl = el("div", "actions");
  const delayEl = el("div", "delay-panel");
  const newRoomBtn = el("button", "new-room");
  newRoomBtn.type = "button";
  newRoomBtn.textContent = "New room";
  actionsEl.append(newRoomBtn);
  app.append(shell.status, shell.room, shell.players, actionsEl, delayEl);

  const debugOn = isDebugOn(location.search);
  if (debugOn) {
    const debugEl = el("div", "debug-controls");
    debugControls = mountDebugControls(debugEl, link);
    app.append(debugEl);
  }
  // The panel reads stats through the link, which owns the table.
  const statsTable: Pick<DelayStatsTable, "stats"> = {
    stats: (id) => link.stats(id),
  };
  createDelayPanel(delayEl, {
    stats: statsTable,
    players: () => link.players,
    now: () => performance.now(),
    shown: isDebugOn(location.search),
  });

  newRoomBtn.addEventListener("click", () => link.newRoom());
}

main();
