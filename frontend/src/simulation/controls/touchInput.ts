/**
 * Analog steering from the on-screen wheel (phones and tablets). `steer` is
 * −1…+1 (+ = left) while the wheel is held or returning to centre, and null
 * when the touch wheel is idle so the keyboard / game wheel steer as usual.
 */
export const TOUCH_STEER: { steer: number | null } = { steer: null };
