// Grant_Dots: four small dots on the Game_Phone that show what the Start_Tap was granted.
// The three looks differ in shape and fill, so they are told apart in greyscale (17.6).
import type { Grant } from "../../../kit/inputs/input-mode.ts";

export type GrantLabel = "Tilt" | "Shake" | "Wake lock" | "Sound";
export type GrantKey = "tilt" | "shake" | "wakeLock" | "sound";
export type GrantDotLook = "filled" | "ring" | "cross";
/** Same shape as the Phone_Shell's `GrantDotsView`; `games/` takes no type from `clients/`. */
export type GrantDotsView = { element: HTMLElement; set(k: GrantKey, g: Grant): void };

const LABELS: readonly (readonly [GrantKey, GrantLabel])[] = [
  ["tilt", "Tilt"],
  ["shake", "Shake"],
  ["wakeLock", "Wake lock"],
  ["sound", "Sound"],
];

/** granted: filled dot; denied: empty ring; not supported: dot with a cross. */
export function grantDotLook(g: Grant): GrantDotLook {
  if (g === "granted") return "filled";
  if (g === "denied") return "ring";
  return "cross";
}

/** The accessible name, such as "Wake lock: denied". */
export function grantDotName(label: GrantLabel, g: Grant): string {
  return `${label}: ${g}`;
}

export function createGrantDots(doc: Document): GrantDotsView {
  const element = doc.createElement("div");
  element.className = "grant-dots";
  const dots = new Map<GrantKey, { row: HTMLElement; dot: HTMLElement; label: GrantLabel }>();

  function paint(key: GrantKey, g: Grant): void {
    const entry = dots.get(key);
    if (entry === undefined) return;
    // A granted row is hidden; a denied or not supported row shows.
    entry.row.hidden = g === "granted";
    const allGranted = [...dots.values()].every((e) => e.row.hidden);
    element.className = allGranted ? "grant-dots all-granted" : "grant-dots";
    entry.dot.className = `grant-dot ${grantDotLook(g)}`;
    entry.dot.setAttribute("aria-label", grantDotName(entry.label, g));
    entry.dot.textContent = grantDotLook(g) === "cross" ? "\u00d7" : "";
  }

  for (const [key, label] of LABELS) {
    const row = doc.createElement("span");
    row.className = "grant-row";
    const dot = doc.createElement("span");
    dot.setAttribute("role", "img");
    const text = doc.createElement("span");
    text.className = "grant-label";
    text.textContent = label;
    row.append(dot, text);
    element.append(row);
    row.hidden = false;
    dots.set(key, { row, dot, label });
    paint(key, "not supported");
  }

  return { element, set: paint };
}
