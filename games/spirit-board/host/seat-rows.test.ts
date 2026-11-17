import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { PlayerEntry } from "../../../kit/sync/screen-link.ts";
import { seatRows } from "./seat-rows.ts";
import type { PhantomView } from "./seat-rows.ts";
import { playerListArb } from "../test-arbitraries.ts";

const NONE: PhantomView = { live: new Set(), gone: new Set() };

function entry(id: number, slot: number, st: PlayerEntry["st"] = "connected"): PlayerEntry {
  return { id, name: `P${id}`, slot, st };
}

describe("seatRows", () => {
  it("gives four empty rows for an empty list (6.5)", () => {
    expect(seatRows([], NONE)).toEqual([1, 2, 3, 4].map((slot) => ({ slot, player: null })));
  });

  it("adds one row after Slot 4 for a Player in Slot 6 (6.5)", () => {
    const rows = seatRows([entry(7, 6)], NONE);
    expect(rows.map((r) => r.slot)).toEqual([1, 2, 3, 4, 6]);
    expect(rows[4]?.player?.name).toBe("P7");
  });

  it('keeps the "dropped" and "unknown" statuses (6.6, 6.14)', () => {
    const rows = seatRows([entry(1, 1, "dropped"), entry(2, 2, "unknown")], NONE);
    expect(rows[0]?.player?.status).toBe("dropped");
    expect(rows[1]?.player?.status).toBe("unknown");
  });

  it("marks only live Players as Phantoms (6.16)", () => {
    const rows = seatRows([entry(1, 1), entry(2, 2)], { live: new Set([2]), gone: new Set() });
    expect(rows[0]?.player?.phantom).toBe(false);
    expect(rows[1]?.player?.phantom).toBe(true);
  });

  it("leaves out a Player in gone (15.8)", () => {
    const rows = seatRows([entry(1, 1), entry(2, 6)], { live: new Set(), gone: new Set([1, 2]) });
    expect(rows).toEqual([1, 2, 3, 4].map((slot) => ({ slot, player: null })));
  });
});

describe("seatRows properties", () => {
  // Feature: spirit-board-look, Property 26: Seat_Rows list the seats as specified
  // **Validates: Requirements 6.5, 6.6, 6.14, 6.16, 15.8**
  it("lists the seats as specified", () => {
    fc.assert(
      fc.property(playerListArb, ({ players, live, gone }) => {
        const rows = seatRows(players, { live, gone });
        const shown = players.filter((p) => !gone.has(p.id));
        const expectedSlots = [
          ...new Set([1, 2, 3, 4, ...shown.filter((p) => p.slot > 4).map((p) => p.slot)]),
        ].sort((a, b) => a - b);
        expect(rows.map((r) => r.slot)).toEqual(expectedSlots);
        for (const row of rows) {
          const p = shown.find((q) => q.slot === row.slot);
          if (p === undefined) {
            expect(row.slot).toBeLessThanOrEqual(4);
            expect(row.player).toBeNull();
          } else {
            expect(row.player).toEqual({ name: p.name, status: p.st, phantom: live.has(p.id) });
          }
        }
      }),
    );
  });
});
