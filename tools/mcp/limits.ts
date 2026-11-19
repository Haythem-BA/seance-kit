// Input ranges, defaults and time limits of the MCP_Server.
// This file imports nothing.

// ghosts (Requirement 2.2)
export const GHOSTS_MIN = 1;
export const GHOSTS_MAX = 4;

// rounds (Requirements 2.3, 2.4)
export const ROUNDS_DEFAULT = 200;
export const ROUNDS_MAX = 1000;

// skill.missRate (Requirement 2.5); the lower bound is 0
export const MISS_RATE_MAX = 1;

// skill.timingErrorMs (Requirement 2.5); the lower bound is 0
export const TIMING_ERROR_MAX_MS = 450;

// seed (Requirements 2.6, 3.3)
export const SEED_DEFAULT = 1;
export const SEED_MAX = 4294967295;

// Child process kill timeout, in milliseconds
export const SIM_TIMEOUT_MS = 60000;

// Tick cap for one Round in the sim worker. A 60 s Round is about 1200 ticks
// at HOST_TICK_MS 50, so this cap is ample.
export const WORKER_MAX_TICKS = 10000;
