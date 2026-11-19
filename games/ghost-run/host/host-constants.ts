// Host-only numbers of Ghost Run: the Tick period, the step length, the
// Phantom join limit and the seat count. This file imports nothing.

export const HOST_TICK_MS = 50; // the Tick period (host requirement 3.2)
export const DT_S = 0.05; // the step length in round seconds; equals HOST_TICK_MS / 1000
export const PHANTOM_JOIN_LIMIT_MS = 5000; // the longest wait for Phantoms after a Start press
export const SEATS = 4; // Ghost_Count; the same value as MAX_GHOSTS in constants.ts
