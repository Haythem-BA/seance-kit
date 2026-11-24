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

/**
 * Creates the stage div: 960 x 540 scene units, absolutely positioned, scaled from its top left
 * corner. Its background is denim with a 7 px felt dot pattern (white 6 %, black 8 %). With `art`,
 * the background is the shade over the picture, covering the stage, and the dots are not drawn.
 */
export function createStage(doc: Document, opts?: { art?: StageArt }): HTMLElement {
  const stage = doc.createElement("div");
  stage.style.position = "absolute";
  stage.style.width = `${String(SCENE.width)}px`;
  stage.style.height = `${String(SCENE.height)}px`;
  stage.style.transformOrigin = "0 0";
  stage.style.overflow = "hidden";
  const art = opts?.art;
  stage.style.background =
    art === undefined
      ? [
          "radial-gradient(circle at 1.5px 1.5px, rgba(255, 255, 255, 0.06) 0.8px, transparent 0.9px) 0 0 / 7px 7px",
          "radial-gradient(circle at 5px 5px, rgba(0, 0, 0, 0.08) 0.8px, transparent 0.9px) 0 0 / 7px 7px",
          PALETTE.denim,
        ].join(", ")
      : `linear-gradient(${art.shade}, ${art.shade}), url("${art.path}") center / cover no-repeat`;
  return stage;
}

/** Places and scales a stage made by createStage. */
export function applyFit(stage: HTMLElement, fit: SceneFit): void {
  stage.style.left = `${String(fit.left)}px`;
  stage.style.top = `${String(fit.top)}px`;
  stage.style.transform = `scale(${String(fit.scale)})`;
}
