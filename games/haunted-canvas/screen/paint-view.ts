// The Paint view of the Haunted Canvas Screen (Requirements 4.1 to 4.5, 7.1, 7.4). It shows the
// parchment canvas with the outline above the Paint_Layer, one Player_Dot per player with a Brush,
// the player list, and the join block. `frame` moves the dots and paints the Paint_Layer; the screen
// calls it from requestAnimationFrame, and only while the phase is "paint". Positions and sizes are
// in the CSS of look/screen-style.ts.
import type { PlayerId } from "../../../kit/sync/messages.ts";
import { CANVAS_H, CANVAS_W, FRAME_MS_MAX } from "../constants.ts";
import type { CanvasHost, HostPlayer } from "../host/canvas-host.ts";
import { COLOURS, DEFAULT_SIZE, SIZES, defaultColour } from "../rules/brush.ts";
import { PICTURES } from "../rules/pictures.ts";
import type { PickShell } from "./pick-view.ts";
import { clearLayer, paintSegment, smoothToward } from "./paint-layer.ts";
import type { Point } from "./paint-layer.ts";
import { createStageElement } from "./stage.ts";

/** The part of the Canvas_Host the Paint view uses. */
export type PaintHost = Pick<CanvasHost, "view" | "brush" | "newPicture" | "clearAll">;

export type PaintViewParts = { doc: Document; shell: PickShell; host: PaintHost };

export type PaintView = {
  /** The stage div. The screen attaches it while the phase is `paint`. */
  element: HTMLElement;
  /** Updates the dots, the list and the labels from the host. Called on each host change. */
  sync(): void;
  /** One animation frame at time `now` (ms). Only called while the phase is `paint`. */
  frame(now: number): void;
  /** A new paint phase starts: forget the drawn positions, so no line starts from an old place. */
  resetTracking(): void;
  /** Empties the Paint_Layer (Clear all, New picture). */
  clear(): void;
  dispose(): void;
};

const SVG_NS = "http://www.w3.org/2000/svg";

/** The drawn state of one player's dot. */
type Tracked = { dot: HTMLElement; tag: HTMLElement; drawn: Point | null; wasDown: boolean };

export function createPaintView(parts: PaintViewParts): PaintView {
  const { doc, shell, host } = parts;
  const element = createStageElement(doc);
  element.classList.add("hc-stage-paint");
  const tracked = new Map<PlayerId, Tracked>();
  let lastTime: number | null = null;

  // The canvas area: the Paint_Layer, the outline above it, and the dots above that.
  const area = doc.createElement("div");
  area.className = "hc-canvas-area";

  const layer = doc.createElement("canvas");
  layer.className = "hc-paint-layer";
  // Pixels are 2 x the CSS size, so the paint stays sharp. The transform keeps CSS coordinates.
  layer.width = CANVAS_W * 2;
  layer.height = CANVAS_H * 2;
  const ctx = layer.getContext("2d");
  ctx?.setTransform(2, 0, 0, 2, 0, 0);

  const outline = doc.createElementNS(SVG_NS, "svg");
  outline.setAttribute("class", "hc-outline");
  outline.setAttribute("viewBox", "0 0 120 120");
  const outlinePath = doc.createElementNS(SVG_NS, "path");
  outline.append(outlinePath);

  const dotLayer = doc.createElement("div");
  dotLayer.className = "hc-dots-layer";

  area.append(layer, outline, dotLayer);

  // The side column: "Painting", the Picture name, the player list, the hint and the two buttons.
  const side = doc.createElement("div");
  side.className = "hc-side";
  const label = doc.createElement("div");
  label.className = "hc-side-label";
  label.textContent = "Painting";
  const picName = doc.createElement("div");
  picName.className = "hc-side-pic";
  const list = doc.createElement("div");
  list.className = "hc-list";
  const hint = doc.createElement("div");
  hint.className = "hc-hint";
  hint.textContent = "Point your phone like a TV remote. Hold your thumb down to paint.";

  const newButton = doc.createElement("button");
  newButton.type = "button";
  newButton.className = "hc-btn-new";
  newButton.textContent = "New picture";
  newButton.addEventListener("click", () => {
    host.newPicture();
  });

  const clearButton = doc.createElement("button");
  clearButton.type = "button";
  clearButton.className = "hc-btn-clear";
  clearButton.textContent = "Clear all";
  clearButton.addEventListener("click", () => {
    host.clearAll();
  });

  side.append(label, picName, list, hint, newButton, clearButton);

  // The join block: the QR code, "Join anytime" and the Room_Code.
  const join = doc.createElement("div");
  join.className = "hc-join-paint";
  const qr = doc.createElement("canvas");
  qr.className = "hc-qr-paint";
  const joinText = doc.createElement("div");
  joinText.className = "hc-join-text";
  const joinLabel = doc.createElement("div");
  joinLabel.className = "hc-join-paint-label";
  joinLabel.textContent = "Join anytime";
  const code = doc.createElement("div");
  code.className = "hc-code-paint";
  joinText.append(joinLabel, code);
  join.append(qr, joinText);

  element.append(area, side, join);

  // The QR code is drawn once per URL, and the Room_Code follows the shell's info.
  let qrUrl: string | null = null;
  function refreshRoom(): void {
    const room = shell.info().room;
    code.textContent = room?.code ?? "";
    const url = room?.url ?? null;
    if (url === qrUrl) return;
    qrUrl = url;
    if (url !== null) shell.drawQr(qr, url);
  }
  refreshRoom();
  const stopInfo = shell.onInfo(refreshRoom);

  /** The dot of a player, made on first use. */
  function dotFor(id: PlayerId): Tracked {
    const found = tracked.get(id);
    if (found !== undefined) return found;
    const dot = doc.createElement("div");
    dot.className = "hc-player-dot";
    const tag = doc.createElement("div");
    tag.className = "hc-tag";
    dot.append(tag);
    dotLayer.append(dot);
    const made: Tracked = { dot, tag, drawn: null, wasDown: false };
    tracked.set(id, made);
    return made;
  }

  /** One player's list row: swatch, name and state. */
  function rowFor(p: HostPlayer): HTMLElement {
    const brush = p.brush;
    const down = brush?.down ?? false;
    const row = doc.createElement("div");
    row.className = "hc-row";

    const swatch = doc.createElement("span");
    swatch.className = "hc-swatch";
    const dot = doc.createElement("span");
    dot.className = "hc-swatch-dot";
    const colour = COLOURS[brush?.colour ?? defaultColour(p.slot)];
    const size = SIZES[brush?.size ?? DEFAULT_SIZE];
    dot.style.backgroundColor = colour.hex;
    dot.style.width = `${String(size.listPx)}px`;
    dot.style.height = `${String(size.listPx)}px`;
    swatch.append(dot);

    const name = doc.createElement("span");
    name.className = "hc-row-name";
    name.textContent = p.name;

    const state = doc.createElement("span");
    state.className = down ? "hc-row-state down" : "hc-row-state";
    state.textContent = down ? "painting" : "pointing";

    row.append(swatch, name, state);
    return row;
  }

  function sync(): void {
    const view = host.view;

    const picture = view.pic === null ? undefined : PICTURES[view.pic];
    picName.textContent = picture?.name ?? "";
    // Blank has no outline on the canvas.
    outlinePath.setAttribute("d", picture === undefined || picture.id === "blank" ? "" : picture.d);

    list.replaceChildren(...view.players.map(rowFor));

    const live = new Set<PlayerId>();
    for (const p of view.players) {
      const brush = p.brush;
      if (brush === null) continue; // a player with no valid Brush has no dot yet
      live.add(p.id);
      const t = dotFor(p.id);
      const colour = COLOURS[brush.colour];
      const size = SIZES[brush.size];
      t.dot.style.setProperty("--c", colour.hex);
      t.dot.style.width = `${String(size.stagePx)}px`;
      t.dot.style.height = `${String(size.stagePx)}px`;
      t.dot.classList.toggle("down", brush.down);
      t.dot.classList.toggle("small", SIZES[brush.size]?.id === "small");
      t.tag.textContent = p.name;
    }
    // A player who left or dropped loses the dot. Its paint stays on the Paint_Layer.
    for (const [id, t] of tracked) {
      if (live.has(id)) continue;
      t.dot.remove();
      tracked.delete(id);
    }
  }

  function frame(now: number): void {
    const dt = lastTime === null ? 0 : Math.min(Math.max(now - lastTime, 0), FRAME_MS_MAX);
    lastTime = now;

    for (const p of host.view.players) {
      const t = tracked.get(p.id);
      const brush = host.brush(p.id);
      if (t === undefined || brush === null) continue;

      const target: Point = { x: brush.x * CANVAS_W, y: brush.y * CANVAS_H };
      const prev = t.drawn;
      // The first frame of a dot sets its position directly. Later frames move it part of the way.
      const drawn = prev === null ? target : smoothToward(prev, target, dt);
      if (prev !== null && t.wasDown && brush.down && ctx !== null) {
        paintSegment(ctx, prev, drawn, COLOURS[brush.colour].hex, SIZES[brush.size].stagePx);
      }
      t.drawn = drawn;
      t.wasDown = brush.down;
      t.dot.style.left = `${String(drawn.x)}px`;
      t.dot.style.top = `${String(drawn.y)}px`;
    }
  }

  function resetTracking(): void {
    lastTime = null;
    for (const t of tracked.values()) {
      t.drawn = null;
      t.wasDown = false;
    }
  }

  function clear(): void {
    if (ctx !== null) clearLayer(ctx, CANVAS_W, CANVAS_H);
  }

  return {
    element,
    sync,
    frame,
    resetTracking,
    clear,
    dispose() {
      stopInfo();
    },
  };
}
