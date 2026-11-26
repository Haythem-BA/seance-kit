// The DOM end screen of the Ghost Run Screen (Requirement 6). It is built in the 960 x 540 stage:
// the title and line, the art (the gate with four ghosts on ESCAPED, or the Shroud with its reaching
// hands on CAUGHT), three Stat_Plates and the Another run button. The text comes from endLabels.
// The inline styles and the art follow design.md section 6. The art does not animate, and no
// Snag_Flash starts in this view.
import type { RoundHost } from "../host/round-host.ts";
import type { RoundResult } from "../rules/step.ts";
import type { GhostRunArt } from "./art.ts";
import { FONTS, GHOST_BODY_PATH, PALETTE, SCENE, SEAT_COLOURS, SHROUD } from "../theme.ts";
import { GHOST_OUTLINE, ghostFaceSvg } from "../look/ghost-face.ts";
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
  /**
   * Shows the result. `art` is the Art_Set, or null while it is not loaded (code art is drawn then).
   * Calling it again with the same result object does nothing.
   */
  update(result: RoundResult, ghostCount: number, art: GhostRunArt | null): void;
  dispose(): void;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const GHOST_SCALE = SCENE.ghostScale;

/** Title and line. The title is 96 px Fredoka on a 112 px line box (design section 6). */
const TITLE_TOP = 58;
const TITLE_FONT_PX = 96;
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

/** ESCAPED: the gate, and the four ghosts in front of it with the first ghost (index 0) on the right. */
const GATE_GHOST_TOP = 486 - 72 * GHOST_SCALE;
const GATE_GHOST_X = [842, 758, 674, 590];

/** CAUGHT: the Shroud at scale 1.5 on the right, with its hands reaching over the ghosts. */
const LOST_SHROUD = { x: 720, y: 170, scale: 1.5 } as const;
const LOST_GHOST_TOP = 330;
const LOST_GHOST_X = [842, 758, 674, 590];
const HANDS = ["M735,262 Q700,300 705,352", "M795,262 Q812,300 812,352"] as const;

/** The picture boxes (design section "Boxes"). Ghost boxes are in the ghost's path space. */
const GHOST_PICTURE = { x: -4.12, y: -1.67, w: 67.81, h: 75.35 } as const;
const SHROUD_PICTURE = { x: 627, y: 100, w: 186, h: 173 } as const;
const GATE_PICTURE = { x: 582.5, y: 160, w: 267, h: 332 } as const;

/** Creates an SVG element in the SVG namespace, with the given attributes. */
function svgNode(doc: Document, tag: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el as SVGElement;
}

/** An SVG image element that shows a picture from the Art_Set in the given box. */
function pictureNode(
  doc: Document,
  img: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
): SVGElement {
  return svgNode(doc, "image", {
    href: (img as HTMLImageElement).src,
    x: String(x),
    y: String(y),
    width: String(w),
    height: String(h),
  });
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

/**
 * A ghost in its Seat_Colour, drawn with the shared face at the given centre x and top y. With a
 * picture, the picture replaces the face in the same group.
 */
function ghostGroup(
  doc: Document,
  centreX: number,
  top: number,
  colour: string,
  picture: CanvasImageSource | null,
): SVGElement {
  const g = svgNode(doc, "g", {
    transform: `translate(${String(centreX - 30 * GHOST_SCALE)} ${String(top)}) scale(${String(GHOST_SCALE)})`,
  });
  if (picture !== null) {
    const b = GHOST_PICTURE;
    g.append(pictureNode(doc, picture, b.x, b.y, b.w, b.h));
    return g;
  }
  for (const child of ghostFaceSvg(doc, colour, GHOST_OUTLINE.end)) g.append(child);
  return g;
}

/**
 * The Shroud face and body in path space (60 x 72), with the transform set by the caller. The
 * shapes match draw-shroud.ts: the body, a solid rim (no dash, no patch), two ears, the mouth and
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

/** The four code paths of the gate: the stone body, its shade, the lit arch and the moon arc. */
function gateCodeParts(doc: Document): SVGElement[] {
  return [
    svgNode(doc, "path", {
      d: "M536 492 V340 A180 180 0 0 1 896 340 V492 Z",
      fill: PALETTE.stone,
      stroke: PALETTE.ink,
      "stroke-width": "4",
      "stroke-linejoin": "round",
    }),
    svgNode(doc, "path", {
      d: "M820 192 A180 180 0 0 1 896 340 V492 H872 V340 A156 156 0 0 0 800 208 Z",
      fill: PALETTE.stoneShade,
    }),
    svgNode(doc, "path", {
      d: "M562 492 V340 A154 154 0 0 1 870 340 V492 Z",
      fill: PALETTE.gateLight,
      stroke: PALETTE.ink,
      "stroke-width": "4",
      "stroke-linejoin": "round",
    }),
    svgNode(doc, "path", {
      d: "M562 340 A154 154 0 0 1 870 340",
      fill: "none",
      stroke: PALETTE.moon,
      "stroke-width": "8",
    }),
  ];
}

/**
 * The ESCAPED art in scene units, in the order of design section 6: the mound, the gate with its
 * light and moon arc (or the Gate picture), the ghost shadows, the four ghosts, and the ground line
 * in front of them. `art` null draws the code gate.
 */
function escapedArt(doc: Document, art: GhostRunArt | null): SVGElement[] {
  const parts: SVGElement[] = [
    svgNode(doc, "ellipse", {
      cx: "716",
      cy: "512",
      rx: "250",
      ry: "40",
      fill: PALETTE.plum,
      stroke: PALETTE.ink,
      "stroke-width": "3",
    }),
    svgNode(doc, "circle", { cx: "716", cy: "330", r: "250", fill: PALETTE.gateLight, opacity: "0.05" }),
    svgNode(doc, "circle", { cx: "716", cy: "330", r: "212", fill: PALETTE.gateLight, opacity: "0.07" }),
  ];
  if (art === null) {
    parts.push(...gateCodeParts(doc));
  } else {
    const b = GATE_PICTURE;
    parts.push(pictureNode(doc, art.gate, b.x, b.y, b.w, b.h));
  }
  for (const cx of GATE_GHOST_X) {
    parts.push(
      svgNode(doc, "ellipse", {
        cx: String(cx),
        cy: "489",
        rx: "30",
        ry: "5",
        fill: PALETTE.ink,
        opacity: "0.25",
      }),
    );
  }
  GATE_GHOST_X.forEach((x, k) => {
    parts.push(ghostGroup(doc, x, GATE_GHOST_TOP, SEAT_COLOURS[k] ?? PALETTE.linen, art?.ghosts[k] ?? null));
  });
  parts.push(
    svgNode(doc, "path", {
      d: "M524 492 H908",
      fill: "none",
      stroke: PALETTE.ink,
      "stroke-width": "4",
      "stroke-linecap": "round",
    }),
  );
  return parts;
}

/**
 * The CAUGHT art: the ghosts the Shroud reaches over, then the Shroud. With `art`, the Shroud_Body
 * picture replaces the code Shroud and its hands. With null, the code Shroud and hands are drawn.
 */
function lostArt(doc: Document, art: GhostRunArt | null): SVGElement[] {
  const parts: SVGElement[] = LOST_GHOST_X.map((x, k) =>
    ghostGroup(doc, x, LOST_GHOST_TOP, SEAT_COLOURS[k] ?? PALETTE.linen, art?.ghosts[k] ?? null),
  );
  if (art !== null) {
    const b = SHROUD_PICTURE;
    parts.push(pictureNode(doc, art.shroudBody, b.x, b.y, b.w, b.h));
    return parts;
  }
  parts.push(shroudGroup(doc, LOST_SHROUD.x, LOST_SHROUD.y, LOST_SHROUD.scale));
  // Each hand is stroked twice: the rim (16) first, then the body (11) on top of it.
  for (const d of HANDS) {
    parts.push(
      svgNode(doc, "path", {
        d,
        fill: "none",
        stroke: SHROUD.dashedOutline,
        "stroke-width": "16",
        "stroke-linecap": "round",
      }),
    );
    parts.push(
      svgNode(doc, "path", {
        d,
        fill: "none",
        stroke: SHROUD.body,
        "stroke-width": "11",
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
  const artLayer = svgNode(doc, "svg", {
    width: String(SCENE.width),
    height: String(SCENE.height),
    viewBox: `0 0 ${String(SCENE.width)} ${String(SCENE.height)}`,
  }) as SVGSVGElement;
  artLayer.style.position = "absolute";
  artLayer.style.left = "0";
  artLayer.style.top = "0";
  artLayer.style.pointerEvents = "none";
  stage.append(artLayer);

  const title = place(doc.createElement("div"), LEFT_X, TITLE_TOP);
  title.style.font = `700 ${String(TITLE_FONT_PX)}px ${FONTS.titleStack}`;
  title.style.lineHeight = `${String(TITLE_PX)}px`;
  title.style.color = PALETTE.linen;
  title.style.textShadow = `0 6px 0 ${PALETTE.tileFoot}`;
  title.style.whiteSpace = "nowrap";
  stage.append(title);

  const line = place(doc.createElement("div"), LEFT_X, LINE_TOP);
  line.style.font = `500 24px ${FONTS.textStack}`;
  line.style.lineHeight = "30px";
  line.style.color = PALETTE.linenShade;
  line.style.whiteSpace = "nowrap";
  stage.append(line);

  // The three Stat_Plates. The text is set in update. The third (the snags plate) is moon.
  const plates = PLATE_Y.map((y, i) => {
    const last = i === 2;
    const plate = place(doc.createElement("div"), PLATE_X, y, PLATE_W, PLATE_H);
    plate.className = "stat-plate";
    plate.style.background = last ? PALETTE.moon : PALETTE.tile;
    plate.style.borderRadius = "16px";
    plate.style.boxShadow = last ? "none" : `inset 0 0 0 2px ${PALETTE.tileLine}`;

    const value = place(doc.createElement("div"), PLATE_PAD, 0, PLATE_W / 2, PLATE_H);
    value.className = "stat-value";
    value.style.font = `700 30px ${FONTS.titleStack}`;
    value.style.lineHeight = `${String(PLATE_H)}px`;
    value.style.color = last ? PALETTE.ink : PALETTE.moon;
    value.style.whiteSpace = "nowrap";

    const label = place(doc.createElement("div"), PLATE_PAD, 0, PLATE_W - 2 * PLATE_PAD, PLATE_H);
    label.className = "stat-label";
    label.style.font = `600 18px ${FONTS.textStack}`;
    label.style.lineHeight = `${String(PLATE_H)}px`;
    label.style.color = last ? PALETTE.ink : PALETTE.linenShade;
    label.style.textAlign = "right";
    label.style.whiteSpace = "nowrap";

    plate.append(value, label);
    stage.append(plate);
    return { value, label };
  });

  const button = makeStartButton(doc);
  button.textContent = "Another run";
  button.style.cursor = "pointer";
  place(button, BUTTON_X, BUTTON_Y);
  button.addEventListener("click", () => {
    host.playAgain();
  });
  stage.append(button);

  const hint = place(doc.createElement("div"), LEFT_X, HINT_Y, 330, 18);
  hint.textContent = "Start for another run";
  hint.style.font = `500 14px ${FONTS.textStack}`;
  hint.style.lineHeight = "18px";
  hint.style.color = PALETTE.linenShade;
  hint.style.whiteSpace = "nowrap";
  stage.append(hint);

  let shown: RoundResult | null = null;

  function update(result: RoundResult, ghostCount: number, art: GhostRunArt | null): void {
    if (result === shown) return;
    shown = result;
    const labels = endLabels(result, ghostCount);
    artLayer.replaceChildren(
      ...(result.outcome === "ESCAPED" ? escapedArt(doc, art) : lostArt(doc, art)),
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
