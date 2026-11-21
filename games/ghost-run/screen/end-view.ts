// The DOM end screen of the Ghost Run Screen (Requirement 7). It is built in the 960 x 540 stage:
// the title and line, the art (the pocket with four ghosts on ESCAPED, or the Shroud with its
// reaching hands on LOST), three Stat_Plates and the Another run button. The text comes from
// endLabels. Positions are scene units from the design. No Snag_Flash starts in this view.
import type { RoundHost } from "../host/round-host.ts";
import type { RoundResult } from "../rules/step.ts";
import { FONTS, GHOST_BODY_PATH, PALETTE, SCENE, SEAT_COLOURS, SHROUD } from "../theme.ts";
import { endLabels } from "./frame.ts";
import { makeStartButton } from "./lobby-view.ts";
import { applyFit, createStage, fitScene } from "./stage.ts";

export type EndViewParts = {
  doc: Document;
  win: Window;
  host: Pick<RoundHost, "playAgain">;
};

export type EndView = {
  /** The stage div. The screen attaches it while the phase is `ended`. */
  element: HTMLElement;
  /** Shows the result. Calling it again with the same result object does nothing. */
  update(result: RoundResult, ghostCount: number): void;
  dispose(): void;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const GHOST_SCALE = SCENE.ghostScale;

/** Title and line (Requirements 7.1, 7.3). The title is 112 px with its baseline near y 150. */
const TITLE_TOP = 58;
const TITLE_PX = 112;
const LINE_TOP = 176;

/** Stat_Plate: 330 x 50 scene units at these x and y values (Requirement 7.5). */
const PLATE_X = 60;
const PLATE_Y = [226, 288, 350];
const PLATE_W = 330;
const PLATE_H = 50;
const PLATE_PAD = 18;

/** The Another run button and its hint (Requirement 7.7). */
const LEFT_X = 56;
const BUTTON_X = 56;
const BUTTON_Y = 430;
const HINT_Y = 492;

/** ESCAPED: the four ghosts sit in the pocket, with the first ghost (index 0) on the right. */
const POCKET_GHOST_TOP = 200;
const POCKET_GHOST_X = [842, 758, 674, 590];
const POCKET_PATH = "M540,262 H900 V410 Q900,486 720,496 Q540,486 540,410Z";

/** CAUGHT: the Shroud at scale 1.5 on the right, with its hands reaching over the ghosts. */
const LOST_SHROUD = { x: 720, y: 170, scale: 1.5 } as const;
const LOST_GHOST_TOP = 330;
const LOST_GHOST_X = [842, 758, 674, 590];
const HANDS = [
  "M735,262 Q700,300 705,352",
  "M795,262 Q812,300 812,352",
] as const;

/** Creates an SVG element in the SVG namespace, with the given attributes. */
function svgNode(doc: Document, tag: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el as SVGElement;
}

/** Sets the position and size of an absolutely positioned element, in scene units. */
function place(el: HTMLElement, x: number, y: number, w?: number, h?: number): HTMLElement {
  el.style.position = "absolute";
  el.style.left = `${String(x)}px`;
  el.style.top = `${String(y)}px`;
  if (w !== undefined) el.style.width = `${String(w)}px`;
  if (h !== undefined) el.style.height = `${String(h)}px`;
  return el;
}

/** A ghost body in its Seat_Colour with its two eyes, drawn at the given centre x and top y. */
function ghostGroup(doc: Document, centreX: number, top: number, colour: string): SVGElement {
  const g = svgNode(doc, "g", {
    transform: `translate(${String(centreX - 30 * GHOST_SCALE)} ${String(top)}) scale(${String(GHOST_SCALE)})`,
  });
  g.append(svgNode(doc, "path", { d: GHOST_BODY_PATH, fill: colour }));
  for (const cx of [21, 39]) {
    g.append(svgNode(doc, "circle", { cx: String(cx), cy: "29", r: "5.6", fill: PALETTE.ink }));
    for (const dx of [-1.7, 1.7]) {
      g.append(
        svgNode(doc, "circle", { cx: String(cx + dx), cy: "29", r: "1", fill: PALETTE.linen }),
      );
    }
  }
  return g;
}

/**
 * The Shroud face and body in path space (60 x 72), with the transform set by the caller. The
 * shapes match draw-shroud.ts: the body, the dashed outline, the patch, two ears, the mouth and
 * two rows of linen teeth.
 */
function shroudGroup(doc: Document, x: number, y: number, scale: number): SVGElement {
  const g = svgNode(doc, "g", {
    transform: `translate(${String(x)} ${String(y)}) scale(${String(scale)})`,
  });
  g.append(svgNode(doc, "path", { d: GHOST_BODY_PATH, fill: SHROUD.body }));
  g.append(
    svgNode(doc, "path", {
      d: GHOST_BODY_PATH,
      fill: "none",
      stroke: SHROUD.dashedOutline,
      "stroke-width": "1",
      "stroke-dasharray": "3 2.2",
      transform: "translate(3 3.4) scale(0.9)",
    }),
  );
  g.append(
    svgNode(doc, "rect", {
      x: "44",
      y: "34",
      width: "9",
      height: "8",
      rx: "1.5",
      fill: SHROUD.patch,
      transform: "rotate(9 48.5 38)",
    }),
  );
  g.append(
    svgNode(doc, "ellipse", {
      cx: "21",
      cy: "25",
      rx: "5.4",
      ry: "8.4",
      fill: SHROUD.linen,
      transform: "rotate(10 21 25)",
    }),
  );
  g.append(
    svgNode(doc, "ellipse", {
      cx: "41",
      cy: "25",
      rx: "5.4",
      ry: "8.4",
      fill: SHROUD.linen,
      transform: "rotate(-10 41 25)",
    }),
  );
  g.append(
    svgNode(doc, "rect", {
      x: "19",
      y: "41",
      width: "24",
      height: "17",
      rx: "7.5",
      fill: SHROUD.mouth,
    }),
  );
  g.append(
    svgNode(doc, "path", {
      d: "M21.5,41.6 L24.5,47 L27.5,41.6 L31,47.6 L34.5,41.6 L37.5,47 L40.5,41.6Z",
      fill: SHROUD.linen,
    }),
  );
  g.append(
    svgNode(doc, "path", {
      d: "M22,57.4 L25,52.6 L28,57.4 L31,52 L34,57.4 L37,52.6 L40,57.4Z",
      fill: SHROUD.linen,
    }),
  );
  return g;
}

/** The ESCAPED art: four ghosts in their Seat_Colours, then the pocket with its top band and stitch. */
function escapedArt(doc: Document): SVGElement[] {
  const parts: SVGElement[] = POCKET_GHOST_X.map((x, k) =>
    ghostGroup(doc, x, POCKET_GHOST_TOP, SEAT_COLOURS[k] ?? PALETTE.linen),
  );
  parts.push(svgNode(doc, "path", { d: POCKET_PATH, fill: PALETTE.hill }));
  parts.push(
    svgNode(doc, "rect", { x: "540", y: "262", width: "360", height: "26", fill: PALETTE.farHill }),
  );
  parts.push(
    svgNode(doc, "line", {
      x1: "552",
      y1: "275",
      x2: "888",
      y2: "275",
      stroke: PALETTE.linen,
      "stroke-width": "2",
      "stroke-dasharray": "8 6",
    }),
  );
  return parts;
}

/** The CAUGHT art: the Shroud on the right, its two hands, and the ghosts they reach over. */
function lostArt(doc: Document): SVGElement[] {
  const parts: SVGElement[] = LOST_GHOST_X.map((x, k) =>
    ghostGroup(doc, x, LOST_GHOST_TOP, SEAT_COLOURS[k] ?? PALETTE.linen),
  );
  parts.push(shroudGroup(doc, LOST_SHROUD.x, LOST_SHROUD.y, LOST_SHROUD.scale));
  for (const d of HANDS) {
    parts.push(
      svgNode(doc, "path", {
        d,
        fill: "none",
        stroke: SHROUD.body,
        "stroke-width": "12",
        "stroke-linecap": "round",
      }),
    );
  }
  return parts;
}

export function createEndView(parts: EndViewParts): EndView {
  const { doc, win, host } = parts;
  const stage = createStage(doc);

  // The art layer is an SVG in scene units, covering the stage. It does not take pointer events.
  const art = svgNode(doc, "svg", {
    width: String(SCENE.width),
    height: String(SCENE.height),
    viewBox: `0 0 ${String(SCENE.width)} ${String(SCENE.height)}`,
  }) as SVGSVGElement;
  art.style.position = "absolute";
  art.style.left = "0";
  art.style.top = "0";
  art.style.pointerEvents = "none";
  stage.append(art);

  const title = place(doc.createElement("div"), LEFT_X, TITLE_TOP);
  title.style.font = `${String(TITLE_PX)}px ${FONTS.titleStack}`;
  title.style.lineHeight = `${String(TITLE_PX)}px`;
  title.style.color = PALETTE.linen;
  title.style.whiteSpace = "nowrap";
  stage.append(title);

  const line = place(doc.createElement("div"), LEFT_X, LINE_TOP);
  line.style.font = `600 24px ${FONTS.textStack}`;
  line.style.lineHeight = "30px";
  line.style.color = PALETTE.linen;
  line.style.whiteSpace = "nowrap";
  stage.append(line);

  // The three Stat_Plates. The text is set in update. The snags plate is mustard.
  const plates = PLATE_Y.map((y, i) => {
    const plate = place(doc.createElement("div"), PLATE_X, y, PLATE_W, PLATE_H);
    plate.className = "stat-plate";
    plate.style.background = i === 2 ? PALETTE.mustard : PALETTE.linen;
    plate.style.borderRadius = "4px";

    const value = place(doc.createElement("div"), PLATE_PAD, 0, PLATE_W / 2, PLATE_H);
    value.className = "stat-value";
    value.style.font = `32px ${FONTS.titleStack}`;
    value.style.lineHeight = `${String(PLATE_H)}px`;
    value.style.color = PALETTE.ink;
    value.style.whiteSpace = "nowrap";

    const label = place(doc.createElement("div"), PLATE_PAD, 0, PLATE_W - 2 * PLATE_PAD, PLATE_H);
    label.className = "stat-label";
    label.style.font = `800 18px ${FONTS.textStack}`;
    label.style.lineHeight = `${String(PLATE_H)}px`;
    label.style.color = PALETTE.ink;
    label.style.textAlign = "right";
    label.style.whiteSpace = "nowrap";

    plate.append(value, label);
    stage.append(plate);
    return { value, label };
  });

  const button = makeStartButton(doc);
  button.textContent = "Another run";
  button.style.background = PALETTE.mustard;
  button.style.color = PALETTE.ink;
  button.style.cursor = "pointer";
  place(button, BUTTON_X, BUTTON_Y);
  button.addEventListener("click", () => {
    host.playAgain();
  });
  stage.append(button);

  const hint = place(doc.createElement("div"), LEFT_X, HINT_Y, 330, 18);
  hint.textContent = "Start for another run";
  hint.style.font = `600 14px ${FONTS.textStack}`;
  hint.style.lineHeight = "18px";
  hint.style.color = PALETTE.linen;
  hint.style.opacity = "0.7";
  hint.style.whiteSpace = "nowrap";
  stage.append(hint);

  let shown: RoundResult | null = null;

  function update(result: RoundResult, ghostCount: number): void {
    if (result === shown) return;
    shown = result;
    const labels = endLabels(result, ghostCount);
    art.replaceChildren(
      ...(result.outcome === "ESCAPED" ? escapedArt(doc) : lostArt(doc)),
    );
    title.textContent = labels.title;
    line.textContent = labels.line;
    plates.forEach((plate, i) => {
      const stat = labels.plates[i];
      plate.value.textContent = stat?.value ?? "";
      plate.label.textContent = stat?.label ?? "";
    });
  }

  const fit = (): void => {
    applyFit(stage, fitScene(win.innerWidth, win.innerHeight));
  };
  fit();
  win.addEventListener("resize", fit);

  return {
    element: stage,
    update,
    dispose() {
      win.removeEventListener("resize", fit);
      stage.remove();
    },
  };
}
