// Flash_Limiter: lets at most FLASH_LIMIT flashes start in any sliding FLASH_WINDOW_MS window.
// Pure: it takes the time as an argument and touches no DOM or timer.
import { FLASH_LIMIT, FLASH_WINDOW_MS } from "./constants.ts";

export type FlashLimiter = { allow(nowMs: number): boolean };

export function createFlashLimiter(): FlashLimiter {
  // Start times of the flashes allowed so far and still inside the window, oldest first.
  const starts: number[] = [];
  return {
    allow(nowMs) {
      while (starts.length > 0 && nowMs - (starts[0] ?? 0) >= FLASH_WINDOW_MS) starts.shift();
      if (starts.length >= FLASH_LIMIT) return false;
      starts.push(nowMs);
      return true;
    },
  };
}
