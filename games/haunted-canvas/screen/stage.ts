// The 1280 x 800 stage that the Screen views are built in, and the fit that scales it to the window.
// The stage is fixed to the viewport, so the fit uses window coordinates.
import { STAGE_H, STAGE_W } from "../constants.ts";

export type StageFit = { scale: number; left: number; top: number };

/**
 * The scale and offset that fit the 1280 x 800 stage in the window, centred. The stage keeps its
 * aspect ratio and the rest of the window shows the page background.
 */
export function fitStage(innerWidth: number, innerHeight: number): StageFit {
  const scale = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H);
  return {
    scale,
    left: (innerWidth - STAGE_W * scale) / 2,
    top: (innerHeight - STAGE_H * scale) / 2,
  };
}

/** Creates an empty stage div. Its look (background and vignette) comes from the `hc-stage` class. */
export function createStageElement(doc: Document): HTMLElement {
  const stage = doc.createElement("div");
  stage.className = "hc-stage";
  stage.style.width = `${String(STAGE_W)}px`;
  stage.style.height = `${String(STAGE_H)}px`;
  return stage;
}

/** Places and scales a stage made by createStageElement. */
export function applyFit(stage: HTMLElement, fit: StageFit): void {
  stage.style.left = `${String(fit.left)}px`;
  stage.style.top = `${String(fit.top)}px`;
  stage.style.transform = `scale(${String(fit.scale)})`;
}
