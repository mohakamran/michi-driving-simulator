import * as THREE from 'three';
import type { VehicleParams } from '../vehicles/params';
import { wrapAngle } from '../../utils/math';

export type CameraMode = 'chase' | 'driver' | 'overhead';
export const CAMERA_MODES: CameraMode[] = ['chase', 'driver', 'overhead'];
export const CAMERA_LABEL: Record<CameraMode, string> = {
  chase: 'Chase (3rd person)',
  driver: "Driver's eye (RHD)",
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
  private smoothYaw = 0;
  private smoothHeight = 0;
  private initialised = false;
  private readonly look = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpVec = new THREE.Vector3();
  /** Smoothed head offset in the vehicle frame (inertia under acceleration / cornering). */
  private head = new THREE.Vector3();
  private time = 0;
  /** Driver-view field of view (deg). */
  driverFov = 70;
  /** Smoothed head turn (rad, + = left) and tilt. */
  private lookYaw = 0;
  private lookPitch = 0;
  lookTarget = { yaw: 0, pitch: 0 };

  constructor(private readonly params: VehicleParams) {}

  snap(): void {
    this.initialised = false;
  }

  update(cam: THREE.PerspectiveCamera, t: CameraTarget, dt: number): void {
    if (!this.initialised) {
      this.smoothYaw = t.yaw;
      this.smoothHeight = t.y;
      this.initialised = true;
    }
    const k = 1 - Math.exp(-dt * 4.5);
    // When reversing, keep looking along the vehicle heading (like a real chase cam).
    this.smoothYaw += wrapAngle(t.yaw - this.smoothYaw) * k;
    this.smoothHeight += (t.y - this.smoothHeight) * (1 - Math.exp(-dt * 8));

    if (this.mode === 'chase') {
      const dist = 6.4 + Math.min(t.speed, 30) * 0.035;
      const fx = Math.sin(this.smoothYaw);
      const fz = Math.cos(this.smoothYaw);
      cam.position.set(t.x - fx * dist, this.smoothHeight + 2.5, t.z - fz * dist);
      this.look.set(t.x + fx * 3.5, this.smoothHeight + 1.0, t.z + fz * 3.5);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
      this.setFov(cam, 62 + Math.min(t.speed, 30) * 0.12);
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
      // Turning the head also moves it: lean toward the side being checked, and forward to see past the pillar.
      target.x += Math.sin(this.lookYaw) * 0.09;
      target.z += Math.abs(Math.sin(this.lookYaw)) * 0.06;
      this.head.lerp(target, 1 - Math.exp(-dt * 6));
      // Eye position in the vehicle frame (+X left, +Y up, +Z forward), rotated by body attitude.
      this.tmpEuler.set(-t.pitch, t.yaw, t.roll, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpVec
        .set(-e.right + this.head.x, this.params.cgHeight + e.up + this.head.y, e.forward + this.head.z)
        .applyQuaternion(this.tmpQuat);
      cam.position.set(t.x + this.tmpVec.x, t.y + this.tmpVec.y, t.z + this.tmpVec.z);
      // Look straight ahead with a slight downward tilt.
      this.tmpEuler.set(t.pitch - 0.11 + this.lookPitch, t.yaw + Math.PI + this.lookYaw, -t.roll, 'YXZ');
      cam.quaternion.setFromEuler(this.tmpEuler);
      cam.up.set(0, 1, 0);
      this.setFov(cam, this.driverFov);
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
  }

  private setFov(cam: THREE.PerspectiveCamera, fov: number) {
    cam.fov += (fov - cam.fov) * 0.1;
  }
}
