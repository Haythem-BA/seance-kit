// Test helper: starts the real server on a free port with a manual clock.
// Importing this file registers an `afterEach` that closes every tracked
// Phantom and fake screen and then awaits `server.close()`, whether the test
// passed or failed (Requirement 16.9).

import { afterEach } from "vitest";
import { startServer } from "../../server/start-server.ts";
import type { RunningServer } from "../../server/start-server.ts";
import type { Ms } from "../../kit/sync/messages.ts";
import { Phantom } from "../../kit/phantoms/phantom.ts";

/** A clock that only moves when the test moves it. */
export type ManualClock = {
  now: () => Ms;
  advance: (ms: Ms) => void;
  set: (t: Ms) => void;
};

export type TestServer = {
  url: string; // "ws://127.0.0.1:<port>/ws"
  clock: ManualClock;
  tickNow: () => void; // run the lobby tick at once, after moving the clock
  close: () => Promise<void>;
};

type Closable = { close: () => void };

const running: TestServer[] = [];
const tracked: Closable[] = [];

export function createManualClock(start: Ms = 0): ManualClock {
  let t = start;
  return {
    now: () => t,
    advance: (ms) => {
      t += ms;
    },
    set: (v) => {
      t = v;
    },
  };
}

/** Start the server on port 0 with a manual clock and no public URL. */
export async function startTestServer(): Promise<TestServer> {
  const clock = createManualClock();
  const server: RunningServer = await startServer({ port: 0, publicUrl: null, now: clock.now });
  const handle: TestServer = {
    url: `ws://127.0.0.1:${server.port}/ws`,
    clock,
    tickNow: () => server.tickNow(),
    close: () => server.close(),
  };
  running.push(handle);
  return handle;
}

/** Register a Phantom, fake screen or any object with `close()` for cleanup. */
export function track<T extends Closable>(item: T): T {
  tracked.push(item);
  return item;
}

/** A Phantom on `server`, closed automatically after the test. */
export function makePhantom(server: TestServer): Phantom {
  return track(new Phantom({ url: server.url }));
}

/** Close every tracked client, then stop every server. Runs after each test. */
export async function cleanupAll(): Promise<void> {
  const errors: unknown[] = [];
  for (const item of tracked.splice(0)) {
    try {
      item.close();
    } catch (err) {
      errors.push(err);
    }
  }
  for (const server of running.splice(0)) {
    try {
      await server.close();
    } catch (err) {
      errors.push(err);
    }
  }
  if (errors.length > 0) throw errors[0];
}

afterEach(cleanupAll);
