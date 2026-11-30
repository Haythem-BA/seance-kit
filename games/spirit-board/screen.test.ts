import { describe, expect, it, vi } from "vitest";
import type { AudioOut } from "../../kit/outputs/audio.ts";
import type { LoopSpec, SoundSpec } from "../../kit/outputs/sounds.ts";
import type { Json, Ms, PlayerId } from "../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenStatus, SendResult } from "../../kit/sync/screen-link.ts";
import { CANDLE_START_MS, JUMP_SCARE_MS } from "./constants.ts";
import type { HostLink } from "./host/round-host.ts";
import { JOIN_FAILED_TEXT, PLAY_AGAIN_TEXT, START_TEXT, TASK_TEXT, mountSpiritBoardScreen } from "./screen.ts";
import { AMBIENCE, HEART_SOUND, SCARE_SOUNDS } from "./screen/screen-sounds.ts";
import { LOST_TEXT } from "./screen/screen-fx.ts";
import { HEART_SOUND_LEVEL_CALM, HEART_SOUND_LEVEL_FRENZY } from "./look/motion.ts";
import { THEME } from "./theme.ts";

// The Phantom is the network boundary: a fake seat takes the id the test hands out when it joins.
const phantomHooks = vi.hoisted(() => ({ onJoin: null as null | ((name: string) => number) }));
vi.mock("../../kit/phantoms/phantom.ts", () => ({
  Phantom: class {
    id: number | null = null;
    privates: readonly unknown[] = [];
    join(_room: string, name: string): void {
      this.id = phantomHooks.onJoin === null ? null : phantomHooks.onJoin(name);
    }
    close(): void {}
    shake(): "sent" {
      return "sent";
    }
    tap(): "sent" {
      return "sent";
    }
  },
}));

// ---- a small fake DOM ----

type Listener = (ev?: unknown) => void;

class FakeEl {
  tag: string;
  className = "";
  textContent = "";
  hidden = false;
  disabled = false;
  type = "";
  name = "";
  value = "";
  checked = false;
  style: Record<string, string> = {};
  attrs = new Map<string, string>();
  width = 300;
  height = 150;
  clientWidth = 0;
  clientHeight = 0;
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  listeners = new Map<string, Set<Listener>>();
  ctx: object | null = null;
  contextRequests = 0;

  constructor(tag: string) {
    this.tag = tag;
  }
  append(...nodes: FakeEl[]): void {
    for (const n of nodes) {
      n.remove();
      n.parent = this;
      this.children.push(n);
    }
  }
  replaceChildren(...nodes: FakeEl[]): void {
    for (const c of this.children) c.parent = null;
    this.children = [];
    this.append(...nodes);
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  remove(): void {
    if (this.parent === null) return;
    this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  addEventListener(type: string, fn: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>();
    set.add(fn);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, fn: Listener): void {
    this.listeners.get(type)?.delete(fn);
  }
  fire(type: string): void {
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn({ type });
  }
  getContext(): object | null {
    this.contextRequests += 1;
    return this.ctx;
  }
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

const asDoc = (d: unknown) => d as Document;
const asWin = (w: unknown) => w as Window;
const asEl = (e: FakeEl) => e as unknown as HTMLElement;

/** Records every draw call of a canvas with the fill and stroke colours at that moment. */
function recordingCtx() {
  const ops: { op: string; fill: unknown; stroke: unknown; args: unknown[] }[] = [];
  const props: Record<string, unknown> = {};
  const ctx = new Proxy(
    {},
    {
      get(_t, key: string) {
        if (key in props) return props[key];
        if (key === "measureText") return () => ({ width: 0 });
        if (key === "createLinearGradient" || key === "createRadialGradient") {
          return (...args: unknown[]) => {
            ops.push({ op: key, fill: props.fillStyle, stroke: props.strokeStyle, args });
            return { addColorStop: () => {} };
          };
        }
        return (...args: unknown[]) => {
          ops.push({ op: key, fill: props.fillStyle, stroke: props.strokeStyle, args });
        };
      },
      set(_t, key: string, value) {
        props[key] = value;
        return true;
      },
    },
  );
  return { ctx, ops };
}

// ---- the fake page ----

type LinkOp = "lock" | "unlock" | "private" | "broadcast";

function player(id: number, st: PlayerEntry["st"] = "connected"): PlayerEntry {
  return { id, name: `P${id}`, slot: id, st };
}

function setup(
  o: {
    players?: PlayerEntry[];
    unlock?: () => Promise<void>;
    canvasCtx?: object | null;
    /** Context of the second canvas made by the page, the jump scare canvas. */
    scareCtx?: object | null;
    status?: ScreenStatus;
    running?: boolean;
    playThrows?: boolean;
    loopThrows?: boolean;
  } = {},
) {
  const log: string[] = [];
  const played: SoundSpec[] = [];
  const playAttempts: SoundSpec[] = [];
  const playLevels: (number | undefined)[] = [];
  const loopSpecs: LoopSpec[] = [];
  const levelCalls: number[] = [];
  const clock = { t: 10_000 as Ms };
  const playersFns = new Set<(list: readonly PlayerEntry[]) => void>();
  const statusFns = new Set<(s: ScreenStatus) => void>();
  const link: { -readonly [K in keyof HostLink]: HostLink[K] } = {
    status: o.status ?? "ready",
    room: { code: "ABCD", base: null, lost: false },
    players: o.players ?? [],
    onInput: () => () => {},
    onEvent: () => () => {},
    onPlayers: (fn) => {
      playersFns.add(fn);
      return () => {
        playersFns.delete(fn);
      };
    },
    onStatus: (fn) => {
      statusFns.add(fn);
      return () => {
        statusFns.delete(fn);
      };
    },
    sendPrivate: (to: PlayerId, p: Json): SendResult => {
      log.push(`link:private:${to}:${JSON.stringify(p)}`);
      return "sent";
    },
    broadcast: (p: Json): SendResult => {
      log.push(`link:broadcast:${JSON.stringify(p)}`);
      return "sent";
    },
    lock: (): SendResult => {
      log.push("link:lock");
      return "sent";
    },
    unlock: (): SendResult => {
      log.push("link:unlock");
      return "sent";
    },
    kick: (): SendResult => "sent",
  };

  const audio: AudioOut = {
    supported: true,
    unlock: o.unlock ?? (() => (log.push("audio:unlock"), Promise.resolve())),
    resume: () => Promise.resolve(),
    isRunning: () => o.running ?? false,
    decode: () => Promise.reject(new Error("no decode in this fake")),
    playBuffer: () => {},
    play: (spec: SoundSpec, level?: number) => {
      playAttempts.push(spec);
      playLevels.push(level);
      if (o.playThrows) throw new Error("play");
      played.push(spec);
    },
    loop: (spec: LoopSpec) => {
      loopSpecs.push(spec);
      if (o.loopThrows) throw new Error("loop");
      return {
        setLevel: (level: number) => {
          levelCalls.push(level);
        },
        stop: () => {},
      };
    },
  };

  const intervals: { id: number; ms: number; fn: () => void; cleared: boolean }[] = [];
  const rafs = new Map<number, () => void>();
  let rafNext = 1;
  const cancelledRafs: number[] = [];
  const win = {
    performance: { now: () => clock.t },
    devicePixelRatio: 1,
    innerWidth: 800,
    innerHeight: 500,
    setInterval: (fn: () => void, ms: number) => {
      const entry = { id: intervals.length + 1, ms, fn, cleared: false };
      intervals.push(entry);
      return entry.id;
    },
    clearInterval: (id: number) => {
      const entry = intervals.find((i) => i.id === id);
      if (entry) entry.cleared = true;
    },
    requestAnimationFrame: (fn: () => void) => {
      const id = rafNext++;
      rafs.set(id, fn);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      rafs.delete(id);
      cancelledRafs.push(id);
    },
  };
  let canvasesMade = 0;
  const doc = {
    head: new FakeEl("head"),
    createElement(tag: string) {
      const e = new FakeEl(tag);
      if (tag === "canvas") {
        canvasesMade += 1;
        e.clientWidth = 800;
        e.clientHeight = 500;
        if (canvasesMade === 2 && o.scareCtx !== undefined) e.ctx = o.scareCtx;
        else if (o.canvasCtx !== undefined) e.ctx = o.canvasCtx;
      }
      return e;
    },
  };

  const app = new FakeEl("div");
  const qrCalls: string[] = [];
  const infoFns = new Set<() => void>();
  const shellInfo = {
    status: "",
    retry: false,
    room: { code: "ABCD", url: "https://example.test/spirit-board/phone/?room=ABCD", warnings: [] as string[] },
    serverFull: false,
  };
  const screen = mountSpiritBoardScreen({
    doc: asDoc(doc),
    win: asWin(win),
    app: asEl(app),
    link,
    shell: {
      info: () => shellInfo,
      onInfo: (fn) => {
        infoFns.add(fn);
        return () => {
          infoFns.delete(fn);
        };
      },
      drawQr: (_c, text) => {
        qrCalls.push(text);
      },
      retry: () => {},
    },
    wsUrl: "ws://localhost/ws",
    audio,
  });

  const find = (cls: string): FakeEl => {
    const hit = app.all().find((e) => e.className.split(" ").includes(cls));
    if (hit === undefined) throw new Error(`no element with class ${cls}`);
    return hit;
  };
  /** The Option_Row button of a Seat_Mode. */
  const option = (label: string): FakeEl => {
    const hit = app.all().find((e) => e.tag === "button" && e.className === "option" && e.textContent === label);
    if (hit === undefined) throw new Error(`no option ${label}`);
    return hit;
  };
  return {
    screen,
    app,
    link,
    log,
    played,
    playAttempts,
    playLevels,
    loopSpecs,
    levelCalls,
    clock,
    win,
    doc,
    intervals,
    cancelledRafs,
    qrCalls,
    find,
    option,
    infoFns,
    shellInfo,
    start: () => find("start"),
    seatChoice: () => find("option-row"),
    /** The Seat_Mode block (its label and Option_Row) is hidden with `visibility: hidden`; it keeps its space (6.17). */
    choiceHidden: () => find("seat-block").style.visibility === "hidden",
    lobbyHidden: () => find("lobby").hidden,
    seatRows: () => app.all().filter((e) => e.className === "seat-row"),
    canvas: () => find("board"),
    scareCanvas: () => find("scare"),
    playAgain: () => find("play-again"),
    setPlayers(list: PlayerEntry[]) {
      link.players = list;
      for (const fn of [...playersFns]) fn(list);
    },
    /** Choose a Seat_Mode like a click on its Option_Row button. */
    choose(label: string) {
      option(label).fire("click");
    },
    /** Run the next animation frame callback. */
    frame() {
      const [id, fn] = [...rafs.entries()][0] ?? [];
      if (id === undefined || fn === undefined) throw new Error("no frame requested");
      rafs.delete(id);
      fn();
    },
    pendingFrames: () => rafs.size,
    /** Run the Round_Host tick after moving the clock. */
    tick(ms: Ms) {
      clock.t += ms;
      for (const i of intervals) if (!i.cleared) i.fn();
    },
    text: () =>
      app
        .all()
        .map((e) => e.textContent)
        .join(" | "),
    ops: (): LinkOp[] =>
      log.flatMap((l) => (l.startsWith("link:") ? [l.split(":")[1] as LinkOp] : [])),
  };
}

const FOUR = [1, 2, 3, 4].map((id) => player(id));
const ROLE_WORDS = /guide|seer|medium|keeper/i;

describe("Game_Screen lobby", () => {
  it("2.1: shows the title, the task text, the room, the Player list, the Start button and the style", () => {
    const t = setup({ players: [player(1)] });
    expect(t.text()).toContain(TASK_TEXT);
    expect(TASK_TEXT).toBe("A spirit is here. Find its name before the candle dies.");
    expect(t.start().textContent).toBe(START_TEXT);
    t.frame();
    expect(t.lobbyHidden()).toBe(false);
    expect(t.find("seat-rows")).toBeDefined();
    expect(t.app.all().some((e) => e.textContent === "ABCD")).toBe(true);
    expect(t.qrCalls).toEqual(["https://example.test/spirit-board/phone/?room=ABCD"]);
    // The page style comes from installScreenLook (task 11.2), not from the mount.
    expect(t.doc.head.children.some((e) => e.tag === "style")).toBe(false);
  });

  it("2.2: Start is disabled with 0 connected Players and ignores presses", () => {
    const t = setup({ players: [player(1, "dropped"), player(2, "unknown")] });
    t.frame();
    expect(t.start().disabled).toBe(true);
    t.start().fire("click");
    t.start().fire("click");
    expect(t.ops()).not.toContain("lock");
    expect(t.log).not.toContain("audio:unlock");
    expect(t.log.filter((l) => l.startsWith("link:private"))).toEqual([]);

    t.setPlayers([player(1)]);
    t.frame();
    expect(t.start().disabled).toBe(false);
    t.setPlayers([player(1, "dropped")]);
    t.frame();
    expect(t.start().disabled).toBe(true);
  });

  it("2.4, 2.11: audio.unlock runs before host.start in the same handler", () => {
    const t = setup({ players: FOUR });
    t.start().fire("click");
    expect(t.log.indexOf("audio:unlock")).toBeGreaterThanOrEqual(0);
    expect(t.log.indexOf("audio:unlock")).toBeLessThan(t.log.indexOf("link:lock"));
    expect(t.log.filter((l) => l === "audio:unlock")).toHaveLength(1);
    expect(t.ops().filter((o) => o === "lock")).toHaveLength(1);
  });

  it("2.4, 2.11: a throwing audio.unlock, or one that rejects, still starts the Round", async () => {
    const throwing = setup({
      players: FOUR,
      unlock: () => {
        throw new Error("no audio");
      },
    });
    throwing.start().fire("click");
    expect(throwing.ops().filter((o) => o === "lock")).toHaveLength(1);
    throwing.frame();
    expect(throwing.lobbyHidden()).toBe(true);

    const rejecting = setup({ players: FOUR, unlock: () => Promise.reject(new Error("blocked")) });
    rejecting.start().fire("click");
    await Promise.resolve();
    await Promise.resolve();
    expect(rejecting.ops().filter((o) => o === "lock")).toHaveLength(1);
  });

  it("6.8, 2.3, 2.10: the Option_Row buttons show for 2 or 3 Players only, one is pressed, and the choice is kept", () => {
    const t = setup({ players: [player(1), player(2)] });
    t.frame();
    const labels = t.seatChoice().all().filter((e) => e.tag === "button").map((e) => e.textContent);
    expect(labels).toEqual(["share roles", "fill with Phantoms"]);
    expect(t.choiceHidden()).toBe(false);
    expect(t.app.all().some((e) => e.tag === "input")).toBe(false); // no radios
    const pressed = () => [t.option("share roles").attrs.get("aria-pressed"), t.option("fill with Phantoms").attrs.get("aria-pressed")];
    expect(pressed()).toEqual(["true", "false"]);

    t.choose("fill with Phantoms");
    expect(pressed()).toEqual(["false", "true"]);

    for (const n of [0, 1, 4, 5]) {
      t.setPlayers([1, 2, 3, 4, 5].slice(0, n).map((id) => player(id)));
      t.frame();
      expect(t.choiceHidden()).toBe(true);
    }
    t.setPlayers([player(1), player(2), player(3)]);
    t.frame();
    expect(t.choiceHidden()).toBe(false);
    expect(pressed()).toEqual(["false", "true"]);
  });

  it("2.3: Start deals with the selected Seat_Mode", () => {
    // 2 Players sharing roles need no Phantom, so the deal happens; filling needs 2 Phantoms.
    const fill = setup({ players: [player(1), player(2)] });
    fill.choose("fill with Phantoms");
    fill.start().fire("click");
    expect(fill.ops()).not.toContain("lock");

    const share = setup({ players: [player(1), player(2)] });
    share.start().fire("click");
    expect(share.ops()).toContain("lock");
  });

  it("2.7, 3.8, 5.1: the lobby shows no Role, no Clue and no locked letter, and the scene has only the room and the Lobby_Candle", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx });
    t.frame();
    t.frame();
    expect(t.text()).not.toMatch(ROLE_WORDS);
    expect(t.text()).not.toMatch(/clue/i);
    expect(t.canvas().hidden).toBe(false);
    expect(rec.ops.length).toBeGreaterThan(0);
    expect(rec.ops.some((o) => o.op === "clearRect")).toBe(true);
    // No letter, YES, NO or blank of the Board is drawn in the Lobby.
    expect(rec.ops.some((o) => o.op === "fillText")).toBe(false);
    expect(t.playAgain().hidden).toBe(true);
    expect(t.lobbyHidden()).toBe(false);
  });

  it("22.1, 22.2: link events, the Round_Host tick and its reports draw nothing and play nothing until the next frame", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx, running: true });
    expect(rec.ops).toEqual([]);
    expect(t.canvas().contextRequests).toBe(0);
    t.setPlayers([player(1), player(2)]);
    expect(rec.ops).toEqual([]);
    expect(t.canvas().contextRequests).toBe(0);

    t.setPlayers(FOUR);
    t.start().fire("click");
    t.frame();
    const marks = { ops: rec.ops.length, asked: t.canvas().contextRequests, played: t.played.length };
    expect(marks.ops).toBeGreaterThan(0);
    t.tick(1010); // Beat 1 is reached and the Round_Host tick runs
    t.setPlayers([player(1), player(2), player(3)]);
    expect(rec.ops.length).toBe(marks.ops);
    expect(t.canvas().contextRequests).toBe(marks.asked);
    expect(t.played.length).toBe(marks.played);
    t.frame();
    expect(rec.ops.length).toBeGreaterThan(marks.ops);
    expect(t.played).toEqual([HEART_SOUND]);
  });

  it("2.6: a host created on a link that is already ready unlocks the room and sends the Lobby broadcast", () => {
    const t = setup({ players: FOUR });
    expect(t.log.filter((l) => l.startsWith("link:"))).toEqual(["link:unlock", 'link:broadcast:{"k":"phase","ph":"lobby"}']);
  });
});

describe("Game_Screen Seat_Rows", () => {
  /** Two Phantoms that join as dropped seats, so they stay live while the Start press waits. */
  function withPhantoms() {
    const t = setup({ players: [player(1), player(2)] });
    let next = 10;
    phantomHooks.onJoin = (name) => {
      const id = next++;
      t.link.players = [...t.link.players, { id, name, slot: id - 6, st: "dropped" }];
      return id;
    };
    return t;
  }

  it("6.16, 15.8: the Phantom_Mark shows only for live Phantoms, and a kicked Phantom leaves the Seat_Rows from the next frame", () => {
    const t = withPhantoms();
    try {
      t.frame();
      expect(t.app.all().some((e) => e.className === "phantom-mark")).toBe(false);
      expect(t.seatRows()).toHaveLength(4);

      t.choose("fill with Phantoms");
      t.start().fire("click"); // two Phantoms join (not connected yet)
      t.frame();
      expect(t.app.all().filter((e) => e.className === "phantom-mark")).toHaveLength(2);
      const phantomNames = t.link.players.filter((p) => p.id >= 10).map((p) => p.name);
      expect(phantomNames).toHaveLength(2);
      const rowsText = () => t.seatRows().map((r) => r.all().map((e) => e.textContent).join(" ")).join(" | ");
      for (const name of phantomNames) expect(rowsText()).toContain(name);

      t.tick(5000); // the join limit: the Phantoms are kicked
      for (const name of phantomNames) expect(rowsText()).toContain(name); // the rows change in the next frame only
      t.frame();
      for (const name of phantomNames) expect(rowsText()).not.toContain(name);
      expect(t.app.all().some((e) => e.className === "phantom-mark")).toBe(false);
    } finally {
      phantomHooks.onJoin = null;
    }
  });

  it("15.1: the Lobby_Screen shows nothing of the Round_Screen", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx });
    t.frame();
    expect(t.lobbyHidden()).toBe(false);
    expect(t.playAgain().hidden).toBe(true);
    expect(t.scareCanvas().hidden).toBe(true);
    expect(t.text()).not.toContain(LOST_TEXT);
    expect(rec.ops.some((o) => o.op === "fillText")).toBe(false);
  });
});

describe("Game_Screen Rounds", () => {
  it("2.9, 3.8, 5.1: Start, the Seat_Mode choice and the Player list are hidden while Playing; no Role text", () => {
    const t = setup({ players: [player(1), player(2), player(3)] });
    t.frame();
    expect(t.choiceHidden()).toBe(false); // the Lobby shows it for 3 Players
    t.start().fire("click");
    t.frame();
    expect(t.lobbyHidden()).toBe(true);
    expect(t.canvas().hidden).toBe(false);
    expect(t.playAgain().hidden).toBe(true);
    t.frame();
    expect(t.lobbyHidden()).toBe(true);
    // Late presses and player changes do not bring them back.
    t.start().fire("click");
    t.setPlayers([player(1), player(2)]);
    t.frame();
    expect(t.lobbyHidden()).toBe(true);
    expect(t.ops().filter((o) => o === "lock")).toHaveLength(1);
    expect(t.text()).not.toMatch(ROLE_WORDS);
  });

  it("2.9, 5.1, 9.10, 15.1, 15.3: no Start, Seat_Mode choice or Player list in Lost, Play again shows, and it returns to a clean Lobby", () => {
    const rec = recordingCtx();
    const t = setup({ players: [player(1), player(2)], canvasCtx: rec.ctx });
    t.choose("share roles");
    t.start().fire("click");
    t.tick(CANDLE_START_MS + 1000);
    t.frame();
    expect(t.lobbyHidden()).toBe(true); // the Round_Screen hides the Player list in Lost (5.1)
    // Play again waits for the jump scare to end (9.10).
    expect(t.playAgain().hidden).toBe(true);
    t.clock.t += JUMP_SCARE_MS;
    t.frame();
    expect(t.playAgain().hidden).toBe(false);
    expect(t.playAgain().textContent).toBe(PLAY_AGAIN_TEXT);

    t.playAgain().fire("click");
    expect(t.playAgain().hidden).toBe(true);
    const mark = rec.ops.length;
    t.frame();
    expect(t.lobbyHidden()).toBe(false);
    expect(t.choiceHidden()).toBe(false);
    expect(t.playAgain().hidden).toBe(true);
    // The Lobby frame draws none of the end looks or the Board's text (15.1, 15.3).
    expect(rec.ops.slice(mark).some((o) => o.op === "fillText")).toBe(false);
    expect(t.option("share roles").attrs.get("aria-pressed")).toBe("true");
    expect(t.ops().filter((o) => o === "unlock")).toHaveLength(2);
  });

  it("3.7, 3.12, 5.6, 22.4: each frame draws the scene from stepFrame on a window-sized canvas, sized in the frame", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx });
    t.start().fire("click"); // Round starts at 10000
    expect(rec.ops).toEqual([]); // the press itself draws nothing
    t.frame(); // first frame of the Round
    expect(t.canvas().width).toBe(800);
    expect(t.canvas().height).toBe(500);
    expect(rec.ops.some((o) => o.op === "clearRect")).toBe(true);
    const room = rec.ops.find((o) => o.op === "fillRect");
    expect(room?.args).toEqual([0, 0, 800, 500]);
    expect(room?.fill).toBe(THEME.colours.room);
    // The Board's letters are drawn (Playing).
    expect(rec.ops.filter((o) => o.op === "fillText").length).toBeGreaterThan(20);

    // A resized window is taken up in the next frame, with no resize handler on the window
    // (the fake window has no addEventListener).
    t.win.innerWidth = 1000;
    t.win.innerHeight = 600;
    expect(t.canvas().width).toBe(800);
    t.frame();
    expect(t.canvas().width).toBe(1000);
    expect(t.canvas().height).toBe(600);
  });

  it("3.7: the canvas is sized to the window times devicePixelRatio, and the context is scaled by it", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx });
    t.win.devicePixelRatio = 2;
    t.frame();
    expect(t.canvas().width).toBe(1600);
    expect(t.canvas().height).toBe(1000);
    const set = rec.ops.find((o) => o.op === "setTransform");
    expect(set?.args).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it("one frame loop: each frame asks for the next one, and dispose stops everything", () => {
    const t = setup({ players: FOUR });
    expect(t.pendingFrames()).toBe(1);
    t.frame();
    expect(t.pendingFrames()).toBe(1);
    expect(t.intervals).toHaveLength(1);
    expect(t.intervals[0]?.ms).toBe(20);

    t.screen.dispose();
    expect(t.pendingFrames()).toBe(0);
    expect(t.cancelledRafs.length).toBeGreaterThan(0);
    expect(t.intervals[0]?.cleared).toBe(true);
    // The game removes all of its elements.
    expect(t.app.children).toEqual([]);
    expect(t.doc.head.children).toEqual([]);
    t.screen.dispose(); // a second dispose does nothing
  });

  it("the Phantom join failure line is not shown in the Lobby by default", () => {
    const t = setup({ players: FOUR });
    t.frame();
    expect(t.find("join-failed").hidden).toBe(true);
    expect(t.find("join-failed").textContent).toBe(JOIN_FAILED_TEXT);
  });
});

describe("Game_Screen sounds", () => {
  it("8.12: the heart sound plays once per pulse, with the context running", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx, running: true });
    t.start().fire("click");
    t.frame(); // first frame of the Round: no pulse
    expect(t.played).toEqual([]);
    t.clock.t += 1010; // Beat 1
    t.frame();
    expect(t.played).toEqual([HEART_SOUND]);
    t.clock.t += 16;
    t.frame(); // same Beat: no second sound
    expect(t.played).toEqual([HEART_SOUND]);
    t.clock.t += 1000; // Beat 2
    t.frame();
    expect(t.played).toEqual([HEART_SOUND, HEART_SOUND]);
  });

  it("2.11, 19.5: no sound is started while isRunning() is false, and the scene is still drawn", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx, running: false });
    t.start().fire("click");
    t.frame();
    t.clock.t += 1010;
    const before = rec.ops.length;
    t.frame();
    expect(t.playAttempts).toEqual([]);
    expect(rec.ops.length).toBeGreaterThan(before);
  });

  it("2.11, 5.13: a throwing play does not stop the drawing or the frame loop", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx, running: true, playThrows: true });
    t.start().fire("click");
    t.frame();
    t.clock.t += 1010;
    const before = rec.ops.length;
    t.frame();
    expect(t.playAttempts).toEqual([HEART_SOUND]); // it was tried
    expect(rec.ops.length).toBeGreaterThan(before); // and the frame still drew
    expect(t.pendingFrames()).toBe(1);
  });

  it("9.5: the scare starts both scare tones, and a throwing play still tries the second", () => {
    const t = setup({ players: FOUR, canvasCtx: recordingCtx().ctx, running: true });
    t.start().fire("click");
    t.tick(CANDLE_START_MS + 1000);
    t.frame();
    expect(t.played).toEqual([...SCARE_SOUNDS]);

    const bad = setup({ players: FOUR, canvasCtx: recordingCtx().ctx, running: true, playThrows: true });
    bad.start().fire("click");
    bad.tick(CANDLE_START_MS + 1000);
    bad.frame();
    expect(bad.playAttempts).toEqual([...SCARE_SOUNDS]);
  });

  it("19.5: a frame with only a Candle_Flicker plays no sound and still draws", () => {
    const rec = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: rec.ctx, running: true });
    t.start().fire("click");
    t.frame();
    t.clock.t += 1010;
    t.frame(); // Beat 1: heart sound
    expect(t.played).toEqual([HEART_SOUND]);

    t.tick(390); // Beat 1's window ends at 1350 ms with no Keeper tap: one Missed_Beat
    const before = rec.ops.length;
    t.frame();
    expect(t.played).toEqual([HEART_SOUND]); // nothing new
    expect(rec.ops.length).toBeGreaterThan(before);
  });
});

describe("Game_Screen Ambience", () => {
  it("19.1, 19.2: one Ambience after the first Start, none more after later Starts or Play again", () => {
    const t = setup({ players: FOUR, canvasCtx: recordingCtx().ctx, scareCtx: recordingCtx().ctx, running: true });
    expect(t.loopSpecs).toEqual([]);
    t.start().fire("click");
    expect(t.loopSpecs).toEqual([AMBIENCE]);
    t.start().fire("click"); // ignored outside the Lobby
    t.frame();
    t.tick(CANDLE_START_MS + 1000); // Lost
    t.frame();
    t.clock.t += JUMP_SCARE_MS + 10;
    t.frame();
    t.playAgain().fire("click");
    t.frame();
    t.start().fire("click");
    expect(t.loopSpecs).toHaveLength(1);
  });

  it("19.6, 14.2: no Web Audio or a throwing unlock gives no Ambience and Start still deals", () => {
    const noAudio = setup({
      players: FOUR,
      unlock: () => Promise.reject(new Error("no Web Audio")),
      loopThrows: true,
    });
    noAudio.start().fire("click");
    expect(noAudio.ops().filter((o) => o === "lock")).toHaveLength(1);
    noAudio.frame();
    expect(noAudio.levelCalls).toEqual([]);

    const throwing = setup({
      players: FOUR,
      unlock: () => {
        throw new Error("no audio");
      },
    });
    throwing.start().fire("click");
    expect(throwing.loopSpecs).toEqual([]);
    expect(throwing.ops().filter((o) => o === "lock")).toHaveLength(1);
    expect(throwing.log.some((l) => l.startsWith("link:private"))).toBe(true);
  });

  it("19.7: a throwing loop still lets the heart, wrong and scare sounds play", () => {
    const t = setup({ players: FOUR, canvasCtx: recordingCtx().ctx, running: true, loopThrows: true });
    t.start().fire("click");
    t.frame();
    t.clock.t += 1010; // Beat 1
    t.frame();
    expect(t.played).toEqual([HEART_SOUND]);
    t.tick(CANDLE_START_MS + 1000);
    t.frame();
    expect(t.played).toEqual([HEART_SOUND, ...SCARE_SOUNDS]);
    expect(t.levelCalls).toEqual([]);
  });

  it("12.8, 19.3: the heart sound plays at the frame's heart level", () => {
    const t = setup({ players: FOUR, canvasCtx: recordingCtx().ctx, running: true });
    t.start().fire("click");
    t.frame();
    t.clock.t += 1010;
    t.frame();
    expect(t.played).toEqual([HEART_SOUND]);
    expect(t.playLevels).toHaveLength(1);
    expect(t.playLevels[0]).toBeGreaterThanOrEqual(HEART_SOUND_LEVEL_CALM);
    expect(t.playLevels[0]).toBeLessThanOrEqual(HEART_SOUND_LEVEL_FRENZY);
  });

  it("19.9: the Ambience level ramps to 0 during the scare and back after it", () => {
    const t = setup({ players: FOUR, canvasCtx: recordingCtx().ctx, scareCtx: recordingCtx().ctx, running: true });
    t.start().fire("click");
    t.frame();
    expect(t.levelCalls.at(-1)).toBeGreaterThan(0);
    t.tick(CANDLE_START_MS + 1000); // Lost: the scare shows
    const lostAt = t.clock.t;
    t.frame();
    expect(t.levelCalls.at(-1)).toBe(0);
    t.clock.t = lostAt + JUMP_SCARE_MS - 1;
    t.frame();
    expect(t.levelCalls.at(-1)).toBe(0);
    t.clock.t = lostAt + JUMP_SCARE_MS + 10;
    t.frame();
    expect(t.levelCalls.at(-1)).toBeGreaterThan(0);
  });
});

describe("Game_Screen jump scare on Lost", () => {
  it("9.5, 9.10: the scare covers the page for 2000 ms with no Lost text, then the name, the text and Play again show", () => {
    const board = recordingCtx();
    const scare = recordingCtx();
    const t = setup({ players: FOUR, canvasCtx: board.ctx, scareCtx: scare.ctx, running: true });
    const texts = (ops: typeof board.ops, from: number) =>
      ops.slice(from).filter((o) => o.op === "fillText");
    const lostTexts = (from: number) => texts(board.ops, from).filter((o) => o.args[0] === LOST_TEXT);
    const nameTexts = (from: number) => texts(board.ops, from).filter((o) => o.fill === THEME.colours.lostName);

    t.start().fire("click");
    t.frame();
    expect(t.scareCanvas().hidden).toBe(true); // Playing: no scare
    expect(scare.ops).toEqual([]);

    t.tick(CANDLE_START_MS + 1000); // the Candle burns out: Lost
    const lostAt = t.clock.t;
    const mark = board.ops.length;
    t.frame(); // the frame of the Lost report

    // The scare image and the scare sound start in this same frame.
    expect(t.played).toEqual([...SCARE_SOUNDS]);
    expect(t.scareCanvas().hidden).toBe(false);
    expect(t.scareCanvas().width).toBe(800);
    expect(t.scareCanvas().height).toBe(500);
    const cover = scare.ops.find((o) => o.op === "fillRect");
    expect(cover?.args).toEqual([0, 0, 800, 500]);
    expect(cover?.fill).toBe(THEME.colours.scareBg);
    expect(scare.ops.some((o) => o.op === "fill" && o.fill === THEME.colours.scareFace)).toBe(true);
    expect(scare.ops.some((o) => o.op === "fillText")).toBe(false);
    expect(t.playAgain().hidden).toBe(true);

    // It stays for the whole of 2000 ms, and no Lost text and no name is drawn meanwhile.
    for (const dt of [500, 1000, JUMP_SCARE_MS - 1]) {
      t.clock.t = lostAt + dt;
      t.frame();
      expect(t.scareCanvas().hidden).toBe(false);
      expect(t.playAgain().hidden).toBe(true);
    }
    expect(lostTexts(mark)).toEqual([]);
    expect(nameTexts(mark)).toEqual([]);
    expect(t.played).toEqual([...SCARE_SOUNDS]); // the sound was not started again

    // At 2000 ms the scare is gone and the end screen shows.
    t.clock.t = lostAt + JUMP_SCARE_MS;
    const after = board.ops.length;
    t.frame();
    expect(t.scareCanvas().hidden).toBe(true);
    expect(lostTexts(after)).toHaveLength(1);
    const names = nameTexts(after);
    expect(names.length).toBeGreaterThanOrEqual(4);
    expect(names.length).toBeLessThanOrEqual(6);
    expect(names.map((n) => String(n.args[0])).join("")).toMatch(/^[A-Z]{4,6}$/);
    expect(t.playAgain().hidden).toBe(false);
    expect(t.playAgain().textContent).toBe(PLAY_AGAIN_TEXT);
  });

  it("9.5: dispose removes the scare canvas", () => {
    const t = setup({ players: FOUR });
    expect(t.app.all()).toContain(t.scareCanvas());
    t.screen.dispose();
    expect(t.app.all().some((e) => e.className === "scare")).toBe(false);
  });
});
