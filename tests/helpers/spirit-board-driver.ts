// Test helper: plays a whole Spirit Board Round in Node. The Server and the sockets
// are real. The game clock, the Round_Host tick and the Phantom_Bot polling are
// driven by hand in 20 ms lock steps, so a 90 s Round takes a few real seconds.
// Screen time stands still while messages cross the sockets (one 1 ms real wait
// per step), so an event is judged at the Screen time at which it was sent.

import { tiltToValue } from "../../kit/inputs/tilt.ts";
import { Phantom } from "../../kit/phantoms/phantom.ts";
import type { Cancel, Ms, PlayerId } from "../../kit/sync/messages.ts";
import { createScreenLink } from "../../kit/sync/screen-link.ts";
import type { ScreenLink, ScreenStore } from "../../kit/sync/screen-link.ts";
import type { SocketLike } from "../../kit/sync/phone-link.ts";
import { HOST_TICK_MS } from "../../games/spirit-board/constants.ts";
import { createBotDriver } from "../../games/spirit-board/host/phantom-bot.ts";
import { nextRandom, seedRng } from "../../games/spirit-board/rules/random.ts";
import { createRoundHost } from "../../games/spirit-board/host/round-host.ts";
import type { RoundHost } from "../../games/spirit-board/host/round-host.ts";
import { createManualClock, startTestServer, track } from "./test-server.ts";
import type { ManualClock, TestServer } from "./test-server.ts";

const REAL_POLL_MS = 1;
const DEFAULT_REAL_WAIT_MS = 3000;

/** A seeded random source in [0, 1): mulberry32 from the game folder. */
export function seededRandom(seed: number): () => number {
  let rng = seedRng(seed);
  return () => {
    const d = nextRandom(rng);
    rng = d.rng;
    return d.value;
  };
}

/** Real-time pause. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll `pred` every real millisecond until it is true. Rejects after `timeoutMs` of real time. */
export async function waitUntil(
  pred: () => boolean,
  what: string,
  timeoutMs: number = DEFAULT_REAL_WAIT_MS,
): Promise<void> {
  const start = performance.now();
  while (!pred()) {
    if (performance.now() - start > timeoutMs) throw new Error(`timed out waiting for ${what}`);
    await sleep(REAL_POLL_MS);
  }
}

function memoryStore(): ScreenStore {
  let v: { tok: string; room: string } | null = null;
  return {
    get: () => v,
    set: (x) => {
      v = x;
    },
    clear: () => {
      v = null;
    },
  };
}

export type GameDriver = {
  server: TestServer;
  link: ScreenLink;
  clock: ManualClock;
  host: RoundHost;
  /** Create `count` test Phantoms, join them to the Room and wait until the Player list shows them connected. */
  joinPhantoms(count: number): Promise<Phantom[]>;
  /** Poll a Phantom_Bot driver for this Phantom on every step of `advance`. */
  addBot(ph: Phantom): void;
  /** Move the game clock by `ms` in 20 ms lock steps. */
  advance(ms: Ms): Promise<void>;
  /** Send one tilt from a Phantom and wait until the Round_Host holds that value. */
  tilt(ph: Phantom, x: number, y: number): Promise<void>;
};

export async function createGameDriver(opts: { hostSeed: number; botSeed: number }): Promise<GameDriver> {
  const server = await startTestServer();
  const link = createScreenLink({
    url: server.url,
    openSocket: (u) => new WebSocket(u) as unknown as SocketLike,
    now: () => performance.now(),
    setTimer: (ms, fn) => {
      const h = setTimeout(fn, ms);
      return () => clearTimeout(h);
    },
    onWake: () => () => {},
    store: memoryStore(),
  });
  const clock = createManualClock();

  // The manual scheduler keeps the tick function; `advance` runs it.
  const ticks = new Set<() => void>();
  const every = (_ms: Ms, fn: () => void): Cancel => {
    ticks.add(fn);
    return () => {
      ticks.delete(fn);
    };
  };

  const host = createRoundHost({
    link,
    now: clock.now,
    every,
    random: seededRandom(opts.hostSeed),
    newPhantom: () => track(new Phantom({ url: server.url })),
  });
  // Closed first on cleanup, before the Phantoms and the Server.
  track({
    close: () => {
      host.dispose();
      link.dispose();
    },
  });

  link.start("new");
  await waitUntil(() => link.status === "ready" && link.room !== null, "the Screen_Link to be ready");

  const bots: { poll(now: Ms): void }[] = [];
  let botCount = 0;

  async function advance(ms: Ms): Promise<void> {
    const steps = Math.round(ms / HOST_TICK_MS);
    for (let i = 0; i < steps; i += 1) {
      clock.advance(HOST_TICK_MS);
      for (const fn of [...ticks]) fn();
      for (const b of bots) b.poll(clock.now());
      await sleep(REAL_POLL_MS);
    }
  }

  return {
    server,
    link,
    clock,
    host,
    async joinPhantoms(count) {
      const code = link.room?.code;
      if (code === undefined) throw new Error("no Room code");
      const names = ["Ann", "Bob", "Cy", "Di", "Ed", "Flo", "Gus", "Hal"];
      const out: Phantom[] = [];
      for (let i = 0; i < count; i += 1) {
        const ph = track(new Phantom({ url: server.url }));
        ph.join(code, names[i] ?? `Guest ${i + 1}`);
        await ph.waitFor((p) => p.status === "connected");
        out.push(ph);
      }
      await waitUntil(
        () => out.every((p) => link.players.some((e) => e.id === p.id && e.st === "connected")),
        "the Player list to show every Phantom",
      );
      return out;
    },
    addBot(ph) {
      botCount += 1;
      bots.push(createBotDriver(ph, seededRandom(opts.botSeed + botCount)));
    },
    advance,
    async tilt(ph, x, y) {
      ph.tilt(x, y);
      const want = tiltToValue(x, y);
      await waitUntil(() => {
        const t = host.view.state?.tilt;
        return t !== undefined && t[0] === want[0] && t[1] === want[1];
      }, `the Round_Host to hold tilt ${want.join(",")}`);
    },
  };
}

/** The Phantom with this Player_Id, or throws. */
export function phantomOf(phantoms: readonly Phantom[], id: PlayerId | null): Phantom {
  const ph = phantoms.find((p) => id !== null && p.id === id);
  if (ph === undefined) throw new Error(`no Phantom with Player_Id ${String(id)}`);
  return ph;
}
