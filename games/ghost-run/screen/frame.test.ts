import { describe, expect, it } from "vitest";
import {
  clockText,
  endLabels,
  frameDeltaMs,
  gapLabel,
  jumpOf,
  lobbyStatusText,
  obstacleVisible,
  obstacleX,
  scrollStep,
  smoothStep,
  snagOf,
  tapeMarkerX,
} from "./frame.ts";
import { GHOST_SPACING_S, JUMP_WINDOW_S } from "../constants.ts";

describe("smoothStep", () => {
  it("moves 25 % of the difference at 16.67 ms and returns the target when drawn is null", () => {
    expect(smoothStep(0, 100, 16.67)).toBeCloseTo(25, 10);
    expect(smoothStep(null, 42, 16.67)).toBe(42);
  });
});

describe("frameDeltaMs", () => {
  it("caps a large gap between frames at 100 ms", () => {
    expect(frameDeltaMs(0, 5000)).toBe(100);
  });
});

describe("scrollStep", () => {
  it("adds 0.6 times the normal motion when the front ghost is snagged", () => {
    const normal = scrollStep(10, 1, false);
    expect(normal).toBeCloseTo(10 + 32, 10);
    expect(scrollStep(10, 1, true)).toBeCloseTo(10 + 0.6 * 32, 10);
  });
});

describe("clockText", () => {
  it("shows 1:00 at the start, 0:30 at 30 s and 0:00 at 59.5 s", () => {
    expect(clockText(0)).toBe("1:00");
    expect(clockText(30)).toBe("0:30");
    expect(clockText(59.5)).toBe("0:00");
  });
});

describe("tapeMarkerX", () => {
  it("is 290 at gap 0, 770 at gap 20 and gap 25, and 290 at a negative gap", () => {
    expect(tapeMarkerX(0)).toBe(290);
    expect(tapeMarkerX(20)).toBe(770);
    expect(tapeMarkerX(25)).toBe(770);
    expect(tapeMarkerX(-3)).toBe(290);
  });
});

describe("obstacleX", () => {
  it("is 740 when the obstacle time equals the round time", () => {
    expect(obstacleX(12, 12)).toBe(740);
  });
});

describe("obstacleVisible", () => {
  it("is true at -80 and 1040, and false just outside both", () => {
    expect(obstacleVisible(-80)).toBe(true);
    expect(obstacleVisible(1040)).toBe(true);
    expect(obstacleVisible(-80.5)).toBe(false);
    expect(obstacleVisible(1040.5)).toBe(false);
  });
});

describe("jumpOf", () => {
  it("lifts a jumping ghost 90 scene pixels at the centre of its window", () => {
    const t0 = 4;
    const k = 1;
    const centre = t0 + k * GHOST_SPACING_S;
    const state = jumpOf([false, true], k, t0, centre);
    expect(state.kind).toBe("jump");
    if (state.kind === "jump") {
      expect(state.lift).toBeCloseTo(90, 10);
    }
  });
});

describe("snagOf", () => {
  it("is true at the end of the jump window of a ghost that did not jump", () => {
    const t0 = 4;
    const k = 2;
    expect(snagOf([true, true, false], k, t0, t0 + k * GHOST_SPACING_S + JUMP_WINDOW_S)).toBe(
      true,
    );
  });
});

describe("gapLabel", () => {
  it("shows the gap alone when no door is placed", () => {
    expect(gapLabel(12.4, 100, null)).toBe("gap 12 m");
  });

  it("adds the metres to the gate when the door is placed", () => {
    expect(gapLabel(12.4, 100, 115.2)).toBe("gap 12 m · 15 m to the gate");
  });
});

describe("lobbyStatusText", () => {
  it("waits for a phone and disables Start with no human and no Phantoms", () => {
    expect(lobbyStatusText({ humans: 0, phantoms: 0, waiting: false, joinFailed: false })).toEqual({
      startLabel: "Waiting for a phone...",
      startDisabled: true,
      notice: null,
    });
  });

  it("enables Start with no human when Phantoms are on", () => {
    const status = lobbyStatusText({ humans: 0, phantoms: 3, waiting: false, joinFailed: false });
    expect(status.startLabel).toBe("Start");
    expect(status.startDisabled).toBe(false);
  });

  it("enables Start with a human", () => {
    const status = lobbyStatusText({ humans: 1, phantoms: 0, waiting: false, joinFailed: false });
    expect(status.startLabel).toBe("Start");
    expect(status.startDisabled).toBe(false);
  });

  it("never mentions Phantoms in a notice when Phantoms are off", () => {
    for (const humans of [0, 1]) {
      for (const waiting of [false, true]) {
        for (const joinFailed of [false, true]) {
          const status = lobbyStatusText({ humans, phantoms: 0, waiting, joinFailed });
          expect(status.notice ?? "").not.toContain("Phantom");
        }
      }
    }
  });

  it("shows the joining notice while the Phantoms are waiting", () => {
    const status = lobbyStatusText({ humans: 1, phantoms: 0, waiting: true, joinFailed: false });
    expect(status.startDisabled).toBe(false);
    expect(status.notice).toBe("The ghosts are joining...");
  });

  it("shows the join-failed notice after the Phantoms fail to join", () => {
    const status = lobbyStatusText({ humans: 1, phantoms: 0, waiting: false, joinFailed: true });
    expect(status.notice).toBe("The ghosts could not join. Press Start to try again.");
  });
});

describe("endLabels", () => {
  it("gives the ESCAPED title, line and stat plates", () => {
    const labels = endLabels({ outcome: "ESCAPED", distance: 120.4, cleanWaves: 5, snags: 2 }, 4);
    expect(labels.title).toBe("Escaped!");
    expect(labels.line).toBe("All four through the gate. Still tied.");
    expect(labels.plates).toEqual([
      { value: "120", label: "m run" },
      { value: "5", label: "clean waves" },
      { value: "2", label: "snags" },
    ]);
  });

  it("gives the End line for ghost count 1", () => {
    const labels = endLabels({ outcome: "ESCAPED", distance: 60, cleanWaves: 1, snags: 0 }, 1);
    expect(labels.line).toBe("The ghost is through the gate. Still tied.");
  });

  it("gives the End line for ghost counts 2 to 4", () => {
    const result = { outcome: "ESCAPED", distance: 60, cleanWaves: 1, snags: 0 } as const;
    expect(endLabels(result, 2).line).toBe("Both are through the gate. Still tied.");
    expect(endLabels(result, 3).line).toBe("All three through the gate. Still tied.");
    expect(endLabels(result, 4).line).toBe("All four through the gate. Still tied.");
  });

  it("gives the Caught title and line for a LOST round", () => {
    const labels = endLabels({ outcome: "LOST", distance: 60, cleanWaves: 1, snags: 4 }, 4);
    expect(labels.title).toBe("Caught!");
    expect(labels.line).toBe("The Shroud got the last ghost.");
  });
});
