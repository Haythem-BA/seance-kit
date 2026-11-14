import { signalCommand, voteCloseCommand, voteOpenCommand } from "../../kit/inputs/commands.ts";
import type { VoteCloseCommand, VoteOpenCommand } from "../../kit/inputs/commands.ts";
import { parseEvent } from "../../kit/inputs/events.ts";
import type { InputEvent } from "../../kit/inputs/events.ts";
import type { PlayerEntry, ScreenLink } from "../../kit/sync/screen-link.ts";

export type DebugVoteState = { nextId: number; lastSentId: number | null };

export const INITIAL_DEBUG_VOTE_STATE: DebugVoteState = { nextId: 1, lastSentId: null };

/** Requirements 11.4, 11.5. Null when no Player is connected; the state is then unchanged. */
export function openTestVote(
  players: readonly PlayerEntry[],
  s: DebugVoteState,
): { cmd: VoteOpenCommand; next: DebugVoteState } | null {
  const names = players
    .filter((p) => p.st === "connected")
    .sort((a, b) => a.slot - b.slot)
    .map((p) => p.name);
  if (names.length === 0) return null;
  return {
    cmd: voteOpenCommand(s.nextId, names),
    next: { nextId: s.nextId + 1, lastSentId: s.nextId },
  };
}

/** Requirements 11.6, 11.9. */
export function closeVote(s: DebugVoteState): VoteCloseCommand | null {
  return s.lastSentId === null ? null : voteCloseCommand(s.lastSentId);
}

export type EventLogEntry = { name: string; ev: InputEvent };
export const EVENT_LOG_SIZE = 10;

/** Newest first, at most 10 (Requirement 11.7). */
export function addLogEntry(log: readonly EventLogEntry[], e: EventLogEntry): EventLogEntry[] {
  return [e, ...log].slice(0, EVENT_LOG_SIZE);
}

export function logText(e: EventLogEntry): string {
  const { ev } = e;
  if (ev.k === "vote") return `${e.name}: vote ${ev.id} → ${ev.c}`;
  return `${e.name}: ${ev.k}`;
}

export type DebugLink = Pick<ScreenLink, "broadcast" | "sendPrivate" | "onEvent" | "players">;

export type DebugControls = {
  /** For `createPlayerListView`: a "Signal" button for a connected Player, else null. */
  extra(player: PlayerEntry): HTMLElement | null;
};

/**
 * Requirements 7.6, 11.1, 11.2, 11.3, 11.7, 11.8, 11.10. Call only when debug=1.
 * Draws with textContent only. Sends nothing except on a button press.
 */
export function mountDebugControls(container: HTMLElement, link: DebugLink): DebugControls {
  const doc = container.ownerDocument;
  let vote: DebugVoteState = INITIAL_DEBUG_VOTE_STATE;
  let log: EventLogEntry[] = [];

  const button = (text: string, onPress: () => void): HTMLButtonElement => {
    const b = doc.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.addEventListener("click", onPress);
    return b;
  };

  const openBtn = button("Open test vote", () => {
    const r = openTestVote(link.players, vote);
    if (r === null) return;
    vote = r.next;
    link.broadcast(r.cmd);
  });
  const closeBtn = button("Close vote", () => {
    const cmd = closeVote(vote);
    if (cmd !== null) link.broadcast(cmd);
  });
  const list = doc.createElement("ul");
  list.className = "event-log";
  container.append(openBtn, closeBtn, list);

  link.onEvent((from, p) => {
    const parsed = parseEvent(p);
    if (!parsed.ok) return;
    const name = link.players.find((x) => x.id === from)?.name ?? "?";
    log = addLogEntry(log, { name, ev: parsed.value });
    list.replaceChildren(
      ...log.map((e) => {
        const li = doc.createElement("li");
        li.textContent = logText(e);
        return li;
      }),
    );
  });

  return {
    extra(player) {
      if (player.st !== "connected") return null;
      return button("Signal", () => {
        link.sendPrivate(player.id, signalCommand());
      });
    },
  };
}
