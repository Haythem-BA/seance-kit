// Tunable numbers for the Ghost Run phone. Pure: imports nothing.

/** How long the Snagged view stays on the phone, in milliseconds (Requirement 5.1). */
export const SNAG_MS = 1000;

/** The phone view size in CSS px. The target is a 390 px wide phone (Requirement 1.9). */
export const PHONE_VIEWPORT = { width: 390, height: 664 } as const;
