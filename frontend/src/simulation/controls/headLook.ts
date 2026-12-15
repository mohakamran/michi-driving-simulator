/**
 * Driver head-turn input shared by the keyboard (hold Z / X / G, G + X for the right shoulder) and mouse
 * drag in the driver view. Camera only — it never affects the vehicle.
 */
export const HEAD_LOOK = {
  left: false,
  right: false,
  back: false,
  /** Mouse free-look offsets (rad); spring back to centre when released. */
  mouseYaw: 0,
  mousePitch: 0,
  dragging: false,
};

/** Target head yaw / pitch (rad, + = left / up) from the current input. */
export function headTarget(): { yaw: number; pitch: number } {
  let yaw = 0;
  // Back over the left shoulder (G), or over the right shoulder (G + X).
  if (HEAD_LOOK.back) yaw = HEAD_LOOK.right && !HEAD_LOOK.left ? -2.5 : 2.5;
  else if (HEAD_LOOK.left && !HEAD_LOOK.right) yaw = 1.25;
  else if (HEAD_LOOK.right && !HEAD_LOOK.left) yaw = -1.25;
  return { yaw: yaw + HEAD_LOOK.mouseYaw, pitch: HEAD_LOOK.mousePitch };
}

if (import.meta.env.DEV) (globalThis as unknown as { __look?: typeof HEAD_LOOK }).__look = HEAD_LOOK;
