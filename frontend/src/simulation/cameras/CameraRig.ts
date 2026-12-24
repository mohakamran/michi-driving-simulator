import * as THREE from 'three';
import type { VehicleParams } from '../vehicles/params';
import { wrapAngle } from '../../utils/math';

export type CameraMode = 'chase' | 'far' | 'driver' | 'passenger' | 'rear' | 'hood' | 'bumper' | 'side' | 'drone' | 'cinematic' | 'overhead';
/** Order the C key steps through. */
export const CAMERA_MODES: CameraMode[] = ['chase', 'driver', 'passenger', 'rear', 'hood', 'bumper', 'side', 'far', 'drone', 'cinematic', 'overhead'];
/** Views from a seat inside the cabin (cars only: bikes have no passenger seat). */
const SEATS: CameraMode[] = ['passenger', 'rear'];
/** The view after `mode`, skipping the ones this vehicle does not have. */
export function nextCamera(mode: CameraMode, isCar: boolean): CameraMode {
  const list = isCar ? CAMERA_MODES : CAMERA_MODES.filter((m) => !SEATS.includes(m));
  return list[(list.indexOf(mode) + 1) % list.length];
}

export const CAMERA_LABEL: Record<CameraMode, string> = {
  chase: 'Chase (3rd person)',
  far: 'Far chase',
  driver: "Driver's eye (RHD)",
  passenger: 'Front passenger seat',
  rear: 'Back seat',
  hood: 'Bonnet',
  bumper: 'Bumper',
  side: 'Kerb side (wheels and lane line)',
  drone: 'Drone',
  cinematic: 'Cinematic',
  overhead: 'Overhead (debug)',
};

export interface CameraTarget {
  x: number;
  y: number; // chassis height
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  /** +1 forward, −1 reverse gear. */
  direction: number;
  /** Body-frame accelerations (m/s²) for driver head motion. */
  axLong?: number;
  ayLat?: number;
}

/**
 * Camera rigs driven by the interpolated vehicle pose. The chase camera
 * smooths only its yaw (critically-damped exponential), keeping the vehicle
 * rigidly framed so it never jitters at high frame rates.
 */
export class CameraRig {
  mode: CameraMode = 'chase';
  /** Downward tilt of the rider's view (rad), set per bike so the bars and hands sit low in view. */
  riderTilt: number | null = null;
  private smoothYaw = 0;
  private smoothHeight = 0;
  private initialised = false;
  private snapping = false;
  private readonly look = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpVec = new THREE.Vector3();
  /** Smoothed head offset in the vehicle frame (inertia under acceleration / cornering). */
  private head = new THREE.Vector3();
  private time = 0;
  /**
   * Fixed driver view, worked out per car (see setDriverFrame): the horizontal field of view a
   * driver takes in with eyes and peripheral vision, and a slight turn toward the lane centre
   * (left of a right-hand-drive seat), so the road, the rear-view mirror and both door mirrors
   * are on screen together.
   */
  private driverHfov = (100 * Math.PI) / 180;
  private viewBias = 0;
  /** Smoothed head turn (rad, + = left) and tilt. */
  private lookYaw = 0;
  private lookPitch = 0;
  lookTarget = { yaw: 0, pitch: 0 };

  constructor(private readonly params: VehicleParams) {}

  /** Fit the driver view to this car: `eye` and door `mirrors` in the body frame (+X left, +Z forward). */
  setDriverFrame(eye: THREE.Vector3, mirrors: THREE.Vector3[]): void {
    if (!mirrors.length) return;
    const ang = mirrors.map((m) => Math.atan2(m.x - eye.x, m.z - eye.z));
    const lo = Math.min(...ang);
    const hi = Math.max(...ang);
    this.viewBias = Math.max(-0.26, Math.min(0.26, (lo + hi) / 2));
    const half = Math.max(hi - this.viewBias, this.viewBias - lo) + 0.12; // + half a mirror and a margin
    // Up to 124° across: wide enough for both door mirrors on a normal monitor without a fish-eye look.
    this.driverHfov = Math.max((96 * Math.PI) / 180, Math.min((124 * Math.PI) / 180, 2 * half));
  }

  /** The camera sits inside the cabin (or on the saddle). */
  get inside(): boolean {
    return this.mode === 'driver' || SEATS.includes(this.mode);
  }

  /** Jump straight to the view (also its zoom and head position) instead of gliding there. */
  snap(): void {
    this.initialised = false;
    this.snapping = true;
  }

  update(cam: THREE.PerspectiveCamera, t: CameraTarget, dt: number): void {
    if (!this.initialised) {
      this.smoothYaw = t.yaw;
      this.smoothHeight = t.y;
      this.lookYaw = this.lookTarget.yaw;
      this.lookPitch = this.lookTarget.pitch;
      this.head.set(0, 0, 0);
      this.initialised = true;
    }
    const k = 1 - Math.exp(-dt * 4.5);
    // When reversing, keep looking along the vehicle heading (like a real chase cam).
    this.smoothYaw += wrapAngle(t.yaw - this.smoothYaw) * k;
    this.smoothHeight += (t.y - this.smoothHeight) * (1 - Math.exp(-dt * 8));

    if (this.mode === 'chase' || this.mode === 'far') {
      const far = this.mode === 'far';
      const dist = (far ? 11.5 : 6.4) + Math.min(t.speed, 30) * (far ? 0.06 : 0.035);
      const fx = Math.sin(this.smoothYaw);
      const fz = Math.cos(this.smoothYaw);
      cam.position.set(t.x - fx * dist, this.smoothHeight + (far ? 4.6 : 2.5), t.z - fz * dist);
      this.look.set(t.x + fx * 3.5, this.smoothHeight + 1.0, t.z + fz * 3.5);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
      this.setFov(cam, 62 + Math.min(t.speed, 30) * 0.12);
      cam.near = 0.1;
    } else if (this.mode === 'hood' || this.mode === 'bumper') {
      // Fixed to the body: on the bonnet just ahead of the windscreen, or low on the front bumper.
      const p = this.params;
      const hood = this.mode === 'hood';
      const front = p.length / 2 + (p.bodyCentreOffset ?? 0);
      this.tmpEuler.set(-t.pitch, t.yaw, t.roll, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpVec.set(0, hood ? p.cgHeight + p.driverEye.up + 0.12 : 0.55, hood ? p.driverEye.forward + 0.55 : front + 0.05).applyQuaternion(this.tmpQuat);
      cam.position.set(t.x + this.tmpVec.x, t.y + this.tmpVec.y, t.z + this.tmpVec.z);
      this.tmpEuler.set(t.pitch - (hood ? 0.06 : 0.02), t.yaw + Math.PI, -t.roll, 'YXZ');
      cam.quaternion.setFromEuler(this.tmpEuler);
      cam.up.set(0, 1, 0);
      this.setFov(cam, hood ? 68 : 74);
      cam.near = 0.05;
    } else if (SEATS.includes(this.mode)) {
      // Other seats: the front passenger (left), or the middle of the back seat looking over both.
      const e = this.params.driverEye;
      const rear = this.mode === 'rear';
      const kl = 1 - Math.exp(-dt * 7);
      this.lookYaw += (this.lookTarget.yaw - this.lookYaw) * kl;
      this.tmpEuler.set(-t.pitch, t.yaw, t.roll, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpVec.set(rear ? 0 : e.right, this.params.cgHeight + e.up + (rear ? 0.04 : 0), e.forward - (rear ? 0.78 : 0.05)).applyQuaternion(this.tmpQuat);
      cam.position.set(t.x + this.tmpVec.x, t.y + this.tmpVec.y, t.z + this.tmpVec.z);
      // The passenger looks slightly toward the driver, so wheel, dials and road are all in view.
      this.tmpEuler.set(t.pitch - (rear ? 0.09 : 0.12), t.yaw + Math.PI + this.lookYaw - (rear ? 0 : 0.22), -t.roll, 'YXZ');
      cam.quaternion.setFromEuler(this.tmpEuler);
      cam.up.set(0, 1, 0);
      this.setFov(cam, rear ? 64 : 68);
      cam.near = 0.05;
    } else if (this.mode === 'side') {
      // Low beside the left rear wheel, looking forward: shows the gap to the kerb and the lane line.
      const p = this.params;
      this.tmpEuler.set(0, t.yaw, 0, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpVec.set(p.width / 2 + 0.85, 1.15 - this.smoothHeight + t.y, -p.length / 2 - 0.9).applyQuaternion(this.tmpQuat);
      cam.position.set(t.x + this.tmpVec.x, this.smoothHeight + this.tmpVec.y - 0.1, t.z + this.tmpVec.z);
      this.tmpEuler.set(-0.14, t.yaw + Math.PI - 0.12, 0, 'YXZ');
      cam.quaternion.setFromEuler(this.tmpEuler);
      cam.up.set(0, 1, 0);
      this.setFov(cam, 66);
      cam.near = 0.05;
    } else if (this.mode === 'drone') {
      const fx = Math.sin(this.smoothYaw);
      const fz = Math.cos(this.smoothYaw);
      cam.position.set(t.x - fx * 24, this.smoothHeight + 21, t.z - fz * 24);
      this.look.set(t.x + fx * 9, 0, t.z + fz * 9);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
      this.setFov(cam, 58);
      cam.near = 0.5;
    } else if (this.mode === 'cinematic') {
      // Slow orbit around the car at a low height, like a replay camera.
      this.time += dt;
      const a = this.smoothYaw + Math.PI * 0.75 + this.time * 0.12;
      const r = 7.5;
      cam.position.set(t.x + Math.sin(a) * r, this.smoothHeight + 1.4, t.z + Math.cos(a) * r);
      this.look.set(t.x, this.smoothHeight + 0.7, t.z);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
      this.setFov(cam, 50);
      cam.near = 0.1;
    } else if (this.mode === 'driver') {
      const e = this.params.driverEye;
      this.time += dt;
      // Head inertia: lean back when accelerating, forward under braking, outward in corners;
      // plus a faint road vibration that grows with speed.
      const target = new THREE.Vector3(
        -(t.ayLat ?? 0) * 0.004,
        Math.sin(this.time * 23) * 0.0015 * Math.min(t.speed / 15, 1),
        -(t.axLong ?? 0) * 0.005,
      );
      // Head turn (glance through the side windows / over the shoulder).
      const kl = 1 - Math.exp(-dt * 7);
      this.lookYaw += (this.lookTarget.yaw - this.lookYaw) * kl;
      this.lookPitch += (this.lookTarget.pitch - this.lookPitch) * kl;
      // Turning the head also moves it: a little toward the side being checked, and forward to see past the
      // pillar. (A bigger sideways lean put the eye almost against the door glass, so the window frame
      // fell out of view and the side looked open.)
      target.x += Math.sin(this.lookYaw) * 0.03;
      target.z += Math.abs(Math.sin(this.lookYaw)) * 0.08;
      this.head.lerp(target, 1 - Math.exp(-dt * 6));
      // Eye position in the vehicle frame (+X left, +Y up, +Z forward), rotated by body attitude.
      this.tmpEuler.set(-t.pitch, t.yaw, t.roll, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpVec
        .set(-e.right + this.head.x, this.params.cgHeight + e.up + this.head.y, e.forward + this.head.z)
        .applyQuaternion(this.tmpQuat);
      cam.position.set(t.x + this.tmpVec.x, t.y + this.tmpVec.y, t.z + this.tmpVec.z);
      // Look straight ahead with a slight downward tilt.
      // On a bicycle the rider sits upright over low bars and looks a little further down.
      const tilt = this.riderTilt ?? (this.params.kind === 'bicycle' ? 0.3 : 0.11);
      // Glancing sideways the head also tips down a little, so the door, sill and mirror stay in view.
      const glanceDip = this.riderTilt === null && this.params.kind !== 'bicycle' ? 0.16 * Math.abs(Math.sin(this.lookYaw)) : 0;
      this.tmpEuler.set(t.pitch - tilt - glanceDip + this.lookPitch, t.yaw + Math.PI + this.lookYaw + this.viewBias, -t.roll, 'YXZ');
      cam.quaternion.setFromEuler(this.tmpEuler);
      cam.up.set(0, 1, 0);
      // Same horizontal view on every screen shape (within sensible vertical limits).
      const vfov = (2 * Math.atan(Math.tan(this.driverHfov / 2) / Math.max(cam.aspect, 0.5)) * 180) / Math.PI;
      // Capped at 90° tall; on narrower screens a door mirror that still does not fit is shown as an
      // edge panel instead (SimulationScene).
      // A side glance also takes in more (peripheral vision): without it the door glass, only ~0.3 m
      // away, filled the whole picture and the window frame was out of view, so the side looked open.
      const glanceWiden = 18 * Math.abs(Math.sin(this.lookYaw));
      this.setFov(cam, Math.max(50, Math.min(90, vfov)) + glanceWiden);
      cam.near = 0.05;
    } else {
      cam.position.set(t.x, 85, t.z + 0.001);
      cam.up.set(0, 0, -1); // north (−Z) at the top of the screen
      this.look.set(t.x, 0, t.z);
      cam.lookAt(this.look);
      this.setFov(cam, 55);
      cam.near = 1;
    }
    cam.updateProjectionMatrix();
    this.snapping = false;
  }

  private setFov(cam: THREE.PerspectiveCamera, fov: number) {
    cam.fov += (fov - cam.fov) * (this.snapping ? 1 : 0.1);
  }
}
