// The Seat_Row list of the Lobby_Screen. Pure: no DOM, no timers.
import type { PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry } from "../../../kit/sync/screen-link.ts";

export type SeatRow = {
  slot: number;
  player: { name: string; status: "connected" | "dropped" | "unknown"; phantom: boolean } | null;
};

export type PhantomView = { live: ReadonlySet<PlayerId>; gone: ReadonlySet<PlayerId> };

const FIXED_SLOTS = 4;

/**
 * One row for each Slot 1 to 4 and one row for each Player in a higher Slot, in Slot order.
 * Players in `phantoms.gone` are left out. `phantom` is true exactly for Players in `phantoms.live`.
 */
export function seatRows(players: readonly PlayerEntry[], phantoms: PhantomView): SeatRow[] {
  const bySlot = new Map<number, PlayerEntry>();
  for (const p of players) {
    if (!phantoms.gone.has(p.id)) bySlot.set(p.slot, p);
  }
  const slots = new Set<number>();
  for (let s = 1; s <= FIXED_SLOTS; s++) slots.add(s);
  for (const s of bySlot.keys()) if (s > FIXED_SLOTS) slots.add(s);

  return [...slots]
    .sort((a, b) => a - b)
    .map((slot): SeatRow => {
      const p = bySlot.get(slot);
      if (p === undefined) return { slot, player: null };
      return { slot, player: { name: p.name, status: p.st, phantom: phantoms.live.has(p.id) } };
    });
}
