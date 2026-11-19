// Snag_Flash maths of the Ghost Run Screen (Requirements 5.6, 8.1 to 8.4, 8.7). Each flash start
// rises from 0 to the peak over FLASH_RISE_MS, falls back to 0 over FLASH_FALL_MS, and contributes
// nothing from FLASH_COOLDOWN_MS on. The Flash_Level is the maximum over all starts. The file has
// no DOM, so Vitest runs it in Node.
import {
  FLASH_COOLDOWN_MS,
  FLASH_FALL_MS,
  FLASH_PEAK,
  FLASH_RISE_MS,
} from "./motion.ts";

/** The level one flash start contributes at `dtMs` ms after it started. */
function startLevel(dtMs: number): number {
  if (dtMs < 0 || dtMs >= FLASH_COOLDOWN_MS) return 0;
  if (dtMs < FLASH_RISE_MS) return (FLASH_PEAK * dtMs) / FLASH_RISE_MS;
  const fall = (dtMs - FLASH_RISE_MS) / FLASH_FALL_MS;
  return Math.max(0, FLASH_PEAK * (1 - fall));
}

/** The Flash_Level (0 to 0.25) at `nowMs`, given the times when flash starts began. */
export function flashLevel(startsMs: readonly number[], nowMs: number): number {
  let level = 0;
  for (const startMs of startsMs) {
    level = Math.max(level, startLevel(nowMs - startMs));
  }
  return level;
}

/**
 * True when a new flash may start at `nowMs`. A new start must wait FLASH_COOLDOWN_MS after the
 * latest earlier start. An empty list allows a start.
 */
export function snagStartsFlash(startsMs: readonly number[], nowMs: number): boolean {
  if (startsMs.length === 0) return true;
  let latest = -Infinity;
  for (const startMs of startsMs) latest = Math.max(latest, startMs);
  return nowMs - latest >= FLASH_COOLDOWN_MS;
}
