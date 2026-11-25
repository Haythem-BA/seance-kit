// The 960 x 540 stage that the DOM screens (lobby and end) are built in, and the fit maths that
// scales it to the window. The play canvas in screen.ts uses the same fitScene.
import { PALETTE, SCENE } from "../theme.ts";

export type SceneFit = { scale: number; left: number; top: number };

/**
 * The scale and offset that fit the 960 x 540 scene in the window, centred. The scene keeps its
 * aspect ratio and the rest of the window shows the page background.
 */
export function fitScene(innerWidth: number, innerHeight: number): SceneFit {
  const scale = Math.min(innerWidth / SCENE.width, innerHeight / SCENE.height);
  return {
    scale,
    left: (innerWidth - SCENE.width * scale) / 2,
    top: (innerHeight - SCENE.height * scale) / 2,
  };
}

/** A picture for the stage background: its path and the shade laid over it. */
export type StageArt = { path: string; shade: string };

/** Six small star dots placed over the denim sky (the end stage, Requirement 2.7). */
const STAGE_STAR_DOTS = [
  `radial-gradient(2px 2px at 12% 18%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(1.5px 1.5px at 30% 8%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(2px 2px at 55% 14%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(1.5px 1.5px at 72% 26%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(2px 2px at 90% 10%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(1.5px 1.5px at 44% 30%, ${PALETTE.star} 50%, transparent 51%)`,
] as const;

/**
 * Creates the stage div: 960 x 540 scene units, absolutely positioned, scaled from its top left
 * corner. Without `art` (the end view), its background is six star dots over the denim sky.
 * With `art` (the lobby), the background is transparent: the page draws the Lobby_Art once, so
 * the stage draws no copy of the picture and shows no seam at its edges.
 */
export function createStage(doc: Document, opts?: { art?: StageArt }): HTMLElement {
  const stage = doc.createElement("div");
  stage.style.position = "absolute";
  stage.style.width = `${String(SCENE.width)}px`;
  stage.style.height = `${String(SCENE.height)}px`;
  stage.style.transformOrigin = "0 0";
  stage.style.overflow = "hidden";
  stage.style.background =
    opts?.art === undefined ? [...STAGE_STAR_DOTS, PALETTE.denim].join(", ") : "transparent";
  return stage;
}

/** Places and scales a stage made by createStage. */
export function applyFit(stage: HTMLElement, fit: SceneFit): void {
  stage.style.left = `${String(fit.left)}px`;
  stage.style.top = `${String(fit.top)}px`;
  stage.style.transform = `scale(${String(fit.scale)})`;
}
