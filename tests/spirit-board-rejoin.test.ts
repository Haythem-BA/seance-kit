// Requirement 13.6: four test Phantoms join before Start and the Round_Host deals one
// Role each. While the Round is Playing, the Seer's Phantom goes offline until the Player
// list shows it dropped, then comes back within the Grace_Period. After it is joined
// again, test code sends one State_Request through it. The Round must have gone on with
// no pause, the Seer must keep its Player_Id, and within 2000 ms the Seer's Phantom must
// get a private message with the Seer Role and the Round_Host's current Clue_Set.

import { describe, expect, it } from "vitest";
import { GRACE_MS } from "../kit/lobby/lobby.ts";
import { clueSet, letterNumber } from "../games/spirit-board/rules/rules.ts";
import { parseHostMsg, rolesMsg } from "../games/spirit-board/rules/wire.ts";
import { createGameDriver, phantomOf, sleep, waitUntil } from "./helpers/spirit-board-driver.ts";

const HOST_SEED = 20261204;
const BOT_SEED = 1031;
const WARM_UP_MS = 10_000; // Screen time played before the drop
const DROPPED_MS = 5_000; // Screen time played while the Seer is dropped
const AFTER_MS = 2_000; // Screen time played after the Seer is back
const REPLY_LIMIT_MS = 2000; // real time from the State_Request to the reply
const REAL_LIMIT_MS = 30_000;

describe("Spirit Board: the Seer drops and rejoins", () => {
  it("keeps the Round running and gives the Seer its Role and current Clue_Set back", { timeout: 30_000 }, async () => {
    const realStart = performance.now();
    const d = await createGameDriver({ hostSeed: HOST_SEED, botSeed: BOT_SEED });
    const phantoms = await d.joinPhantoms(4);

    // Start: "share", 4 humans, one Role each.
    expect(d.host.humans()).toHaveLength(4);
    expect(d.host.start("share")).toBe("started");
    const first = d.host.view.state;
    if (first === null) throw new Error("no Round after Start");
    const holders = [first.holders.guide, first.holders.seer, first.holders.medium, first.holders.keeper];
    expect(new Set(holders).size).toBe(4);
    for (const id of holders) expect(phantoms.some((p) => p.id === id)).toBe(true);

    const seer = phantomOf(phantoms, first.holders.seer);
    const medium = phantomOf(phantoms, first.holders.medium);
    const keeper = phantomOf(phantoms, first.holders.keeper);
    await waitUntil(() => phantoms.every((p) => p.privates.length >= 1), "every Phantom to get its first private");
    d.addBot(medium);
    d.addBot(keeper);

    // Play for a while, then take the Seer's Phantom offline.
    await d.advance(WARM_UP_MS);
    expect(d.host.view.phase).toBe("playing");
    const seerId = seer.id;
    if (seerId === null) throw new Error("the Seer's Phantom has no Player_Id");
    const candleBefore = d.host.view.state?.candle ?? Number.NaN;

    seer.goOffline();
    await waitUntil(
      () => d.link.players.some((p) => p.id === seerId && p.st === "dropped"),
      "the Player list to show the Seer as dropped",
    );

    // The Round goes on with no pause while the Seer is dropped.
    const droppedAt = d.server.clock.now();
    await d.advance(DROPPED_MS);
    expect(d.host.view.phase).toBe("playing");
    const whileDropped = d.host.view.state;
    if (whileDropped === null) throw new Error("no Round state while the Seer is dropped");
    expect(whileDropped.candle).toBeLessThan(candleBefore);
    expect(whileDropped.holders.seer).toBe(seerId);
    expect(d.link.players.find((p) => p.id === seerId)?.st).toBe("dropped");

    // Back online within the Grace_Period (the Server's clock has not moved past it).
    expect(d.server.clock.now() - droppedAt).toBeLessThan(GRACE_MS);
    seer.goOnline();
    await seer.waitFor((p) => p.status === "connected");
    await waitUntil(
      () => d.link.players.some((p) => p.id === seerId && p.st === "connected"),
      "the Player list to show the Seer as connected again",
    );
    expect(seer.id).toBe(seerId);
    expect(d.host.view.phase).toBe("playing");

    await d.advance(AFTER_MS);
    expect(d.host.view.phase).toBe("playing");

    // One State_Request through the Seer's Phantom. The game clock stands still until the
    // reply is in, so the Round_Host's current Clue_Set is the one the reply must carry.
    const before = seer.privates.length;
    const sentAt = performance.now();
    expect(seer.sendEvent({ k: "sync" })).toBe("sent");
    await waitUntil(() => seer.privates.length > before, "the Seer's Phantom to get a reply", REPLY_LIMIT_MS);
    expect(performance.now() - sentAt).toBeLessThanOrEqual(REPLY_LIMIT_MS);
    await sleep(50); // a second reply would show up here
    const replies = seer.privates.slice(before);
    expect(replies).toHaveLength(1);

    const now = d.host.view.state;
    if (now === null) throw new Error("no Round state after the rejoin");
    expect(now.phase).toBe("playing");
    expect(now.holders.seer).toBe(seerId);
    const expected = rolesMsg(["seer"], { clues: clueSet(now), ln: letterNumber(now) });
    expect(parseHostMsg(replies[0])).toEqual(expected);

    expect(performance.now() - realStart).toBeLessThan(REAL_LIMIT_MS);
  });
});
