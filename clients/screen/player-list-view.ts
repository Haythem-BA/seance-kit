import type { PlayerEntry } from "../../kit/sync/screen-link.ts";

export const NO_PLAYERS_TEXT = "No players yet";
export const RECONNECTING_TEXT = "reconnecting";
export const AWAY_TEXT = "away";

export type PlayerListView = { update(list: readonly PlayerEntry[]): void };

/** Renders the player list into `container`, replacing the previous list on each call. Uses textContent only. */
export function createPlayerListView(
  container: HTMLElement,
  /** Optional node appended to that Player's row (the debug "Signal" button). */
  extra?: (player: PlayerEntry) => Node | null,
): PlayerListView {
  const doc = container.ownerDocument;
  return {
    update(list) {
      container.replaceChildren();
      if (list.length === 0) {
        const p = doc.createElement("p");
        p.className = "no-players";
        p.textContent = NO_PLAYERS_TEXT;
        container.append(p);
        return;
      }
      const ol = doc.createElement("ol");
      ol.className = "player-list";
      const sorted = [...list].sort((a, b) => a.slot - b.slot);
      for (const player of sorted) {
        const li = doc.createElement("li");
        li.dataset["slot"] = String(player.slot);
        const name = doc.createElement("span");
        name.className = "player-name";
        name.textContent = player.name;
        li.append(name);
        if (player.st === "dropped" || player.st === "unknown") {
          const marker = doc.createElement("span");
          marker.className = player.st === "dropped" ? "marker reconnecting" : "marker away";
          marker.textContent = player.st === "dropped" ? RECONNECTING_TEXT : AWAY_TEXT;
          li.append(" ", marker);
        }
        const more = extra?.(player) ?? null;
        if (more !== null) li.append(" ", more);
        ol.append(li);
      }
      container.append(ol);
    },
  };
}
