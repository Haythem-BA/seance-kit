// Integration tests: Phantom input events reach the screen. Each Phantom call
// produces exactly one event from that Player_Id, and parseEvent of its payload
// equals what the Phantom built (Requirements 12.3, 13.4). "Exactly one" is
// proved with a marker sent over the same socket right after the call.

import { describe, expect, it } from "vitest";
import { signalCommand, voteOpenCommand } from "../kit/inputs/commands.ts";
import { parseEvent, shakeEvent, tapEvent, voteEvent } from "../kit/inputs/events.ts";
import type { InputEvent } from "../kit/inputs/events.ts";
import type { Phantom } from "../kit/phantoms/phantom.ts";
import { connectFakeScreen } from "./helpers/fake-screen.ts";
import type { FakeScreen } from "./helpers/fake-screen.ts";
import { makePhantom, startTestServer } from "./helpers/test-server.ts";

const TEST = { timeout: 10_000 };
const MARKER = "marker";

async function openRoomWithPhantoms(): Promise<{ screen: FakeScreen; phantoms: [Phantom, Phantom] }> {
  const server = await startTestServer();
  const screen = await connectFakeScreen(server.url);
  screen.create();
  await screen.waitFor((s) => s.room !== null);
  const code = screen.room?.room;
  if (code === undefined) throw new Error("no room code");
  const a = makePhantom(server);
  const b = makePhantom(server);
  for (const [ph, name] of [[a, "Ann"], [b, "Bob"]] as const) {
    ph.join(code, name);
    await ph.waitFor((p) => p.status === "connected");
  }
  await screen.waitFor((s) => s.players?.length === 2);
  return { screen, phantoms: [a, b] };
}

/** Run `act`, send a marker, and return the payloads that arrived before the marker. */
async function eventsBeforeMarker(screen: FakeScreen, ph: Phantom, act: () => unknown): Promise<unknown[]> {
  const id = ph.id;
  if (id === null) throw new Error("Phantom has no id");
  const start = screen.of("event").filter((m) => m.from === id).length;
  expect(act()).toBe("sent");
  expect(ph.sendEvent(MARKER)).toBe("sent");
  await screen.waitFor((s) => s.of("event").some((m) => m.from === id && m.p === MARKER));
  return screen
    .of("event")
    .filter((m) => m.from === id)
    .slice(start)
    .map((m) => m.p)
    .filter((p) => p !== MARKER);
}

describe("Phantom input events", () => {
  const cases: [string, (ph: Phantom) => "sent" | "not sent", InputEvent][] = [
    ["tap()", (ph) => ph.tap(), tapEvent()],
    ["shake()", (ph) => ph.shake(), shakeEvent()],
    ["vote(id, c)", (ph) => ph.vote(5, 2), voteEvent(5, 2)],
  ];

  for (const [name, call, built] of cases) {
    it(`${name} reaches the screen as exactly one event from that Player_Id`, TEST, async () => {
      const { screen, phantoms } = await openRoomWithPhantoms();
      for (const ph of phantoms) {
        const payloads = await eventsBeforeMarker(screen, ph, () => call(ph));
        expect(payloads).toHaveLength(1);
        const parsed = parseEvent(payloads[0]);
        expect(parsed).toEqual({ ok: true, value: built });
      }
    });
  }
});

describe("Screen commands reach Phantoms", () => {
  it("a private signal counts for one Phantom only, a broadcast signal for none", TEST, async () => {
    const { screen, phantoms } = await openRoomWithPhantoms();
    const [a, b] = phantoms;
    if (a.id === null) throw new Error("Phantom has no id");
    screen.sendPrivate(a.id, signalCommand());
    screen.broadcast(signalCommand());
    for (const ph of phantoms) await ph.waitFor((p) => p.broadcasts.length === 1);
    await a.waitFor((p) => p.privates.length === 1);
    expect(a.signals).toBe(1);
    expect(b.signals).toBe(0);
  });

  it("a broadcast vote-open gives every Phantom the same id and Choices in order", TEST, async () => {
    const { screen, phantoms } = await openRoomWithPhantoms();
    const choices = ["Ann", "Bob", "<b>&"];
    screen.broadcast(voteOpenCommand(3, choices));
    for (const ph of phantoms) await ph.waitFor((p) => p.openVote !== null);
    for (const ph of phantoms) expect(ph.openVote).toEqual({ id: 3, ch: choices });
  });
});
