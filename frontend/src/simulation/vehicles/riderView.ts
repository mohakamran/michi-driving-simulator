import * as THREE from 'three';
import type { CarModel } from './carModel';
import type { BikeKind } from './bikeModel';
import { buildGripHand } from './driverHands';

/**
 * First-person view on a two-wheeler: the rider's own forearms and hands on the grips (turning
 * with the handlebars), gloves and jacket sleeves on a motorbike, a shirt sleeve on a bicycle,
 * and the instrument the rider actually looks at — a speedometer on motorbikes, the assist
 * display on an electric bicycle. Only shown in the rider's view.
 */
export interface RiderView {
  /** Parts that turn with the handlebars (hands, arms, bar mirrors, bar-mounted instrument). */
  group: THREE.Group;
  /** Show or hide every first-person part (also the fairing-mounted mirrors and dash, if any). */
  setVisible(v: boolean): void;
  update(speedKmh: number, batteryPct: number | null, assist: boolean): void;
}

const GRIP_R = 0.017;

/** Upper arm and forearm lengths (m), shoulder to elbow and elbow to wrist. */
const UPPER = 0.3;
const FORE = 0.27;

/**
 * @param eye The rider's eye point in the bike's body frame (+X left, +Y up from the ground, +Z forward).
 */
export function buildRiderView(model: CarModel, mirrorTextures: THREE.Texture[] = [], eye = new THREE.Vector3(0, 1.35, -0.2)): RiderView | null {
  const grips = model.root.userData.grips as [THREE.Vector3, THREE.Vector3] | undefined;
  const pivot = model.root.userData.pivot as THREE.Group | undefined;
  const kind = model.root.userData.bikeKind as BikeKind | undefined;
  if (!grips || !pivot || !kind) return null;
  const motor = kind !== 'bicycle' && kind !== 'ebike';
  const group = new THREE.Group();
  group.visible = false;
  pivot.add(group);
  // Sports bike: mirrors and instrument are mounted on the fairing and stay still while the bars turn.
  const cockpit = model.root.userData.fixedCockpit as { display: THREE.Vector3; tilt: number; width: number; height: number } | undefined;
  const fixed = new THREE.Group();
  fixed.visible = false;
  pivot.parent!.add(fixed);
  // Grips are stored in the body frame; the pivot sits at the front axle.
  const toPivot = (p: THREE.Vector3) => p.clone().sub(pivot.position);
  const mirrorParent = cockpit ? fixed : group;
  const mirrorPos = (p: THREE.Vector3) => (cockpit ? p.clone() : toPivot(p));

  const glove = motor ? new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.55, metalness: 0.05 }) : undefined;
  const sleeve = new THREE.MeshStandardMaterial({
    color: kind === 'cruiser' ? '#3b2a20' : motor ? '#24262b' : kind === 'ebike' ? '#5d6b7a' : '#6c7f95',
    roughness: motor ? 0.45 : 0.85,
    side: THREE.DoubleSide,
  });
  const up = new THREE.Vector3(0, 1, 0);
  const arms: { side: number; shoulder: THREE.Vector3; wrist: THREE.Object3D; upperM: THREE.Mesh; foreM: THREE.Mesh; elbowM: THREE.Mesh; cuffM: THREE.Mesh }[] = [];
  for (let i = 0; i < 2; i++) {
    const left = i === 0; // grips[0] is the left grip (+x)
    const gp = toPivot(grips[i]);
    // Hand frame (see buildGripHand): local X = "outward" from the rim, Y = along the rim (thumb),
    // Z = toward the driver. On a handlebar: outward = up, along = toward the stem, Z = back.
    const sx: 1 | -1 = left ? -1 : 1;
    const { group: hand, wrist } = buildGripHand(sx, 0, GRIP_R, { glove, cuff: sleeve });
    const xL = left ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 1, 0);
    const yL = left ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(1, 0, 0);
    const zL = new THREE.Vector3(0, 0, -1);
    hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xL, yL, zL));
    hand.position.copy(gp).add(new THREE.Vector3(left ? -0.045 : 0.045, 0, 0));
    group.add(hand);
    // Two-bone arm: shoulder (fixed to the rider's body) → elbow → wrist (on the grip, turns with
    // the bars). Solved every frame in update(), so the arms stay attached whatever the bike's
    // riding position — upright scooter, low clip-ons, wide cruiser bars — and while steering.
    const side = left ? 1 : -1;
    const shoulder = eye.clone().add(new THREE.Vector3(side * 0.2, -0.3, -0.06));
    const upperM = new THREE.Mesh(new THREE.CylinderGeometry(motor ? 0.062 : 0.05, motor ? 0.056 : 0.045, 1, 16, 1), sleeve);
    const foreM = new THREE.Mesh(new THREE.CylinderGeometry(motor ? 0.056 : 0.045, motor ? 0.047 : 0.037, 1, 16, 1), sleeve);
    const elbowM = new THREE.Mesh(new THREE.SphereGeometry(motor ? 0.06 : 0.048, 14, 10), sleeve);
    // Jacket cuff overlapping the glove so there is no gap at the wrist.
    const cuffM = new THREE.Mesh(new THREE.CylinderGeometry(motor ? 0.054 : 0.042, motor ? 0.058 : 0.044, 0.07, 16, 1), sleeve);
    group.add(upperM, foreM, elbowM, cuffM);
    arms.push({ side, shoulder, wrist, upperM, foreM, elbowM, cuffM });
  }
  const tmpA = new THREE.Vector3();
  const tmpW = new THREE.Vector3();
  const tmpE = new THREE.Vector3();
  const tmpD = new THREE.Vector3();
  const placeBone = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, extend = 0) => {
    tmpD.subVectors(b, a);
    const len = tmpD.length();
    m.position.copy(a).addScaledVector(tmpD, 0.5);
    m.scale.set(1, len + extend, 1);
    m.quaternion.setFromUnitVectors(up, tmpD.divideScalar(len || 1));
  };
  const body = pivot.parent!;
  const solveArms = () => {
    body.updateMatrixWorld(true);
    for (const A of arms) {
      // Everything in the group's (steering pivot's) frame.
      group.worldToLocal(body.localToWorld(tmpA.copy(A.shoulder)));
      group.worldToLocal(A.wrist.getWorldPosition(tmpW));
      tmpD.subVectors(tmpW, tmpA);
      const d = tmpD.length();
      // Stretch a little if the grips are out of reach (long sports-bike reach), never hyperextend.
      const k = Math.max(1, d / ((UPPER + FORE) * 0.985));
      const a = UPPER * k;
      const b = FORE * k;
      const along = (a * a - b * b + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, a * a - along * along));
      const dir = tmpD.divideScalar(d || 1);
      // Elbows bend outward and down (relaxed riding position).
      const pole = new THREE.Vector3(A.side * 1, -0.75, 0);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      tmpE.copy(tmpA).addScaledVector(dir, along).addScaledVector(pole, h);
      placeBone(A.upperM, tmpA, tmpE, 0.04);
      placeBone(A.foreM, tmpE, tmpW, 0.02);
      A.elbowM.position.copy(tmpE);
      // Cuff: short sleeve end just behind the wrist, along the forearm.
      tmpD.subVectors(tmpW, tmpE).normalize();
      A.cuffM.position.copy(tmpW).addScaledVector(tmpD, -0.03);
      A.cuffM.quaternion.setFromUnitVectors(up, tmpD);
    }
  };
  solveArms();

  // Bar-end mirrors: the rider sees their glass, so give it a reflective face (sky and road).
  // With live textures (one rear camera per mirror) they work like real mirrors.
  const fallbackGlass = new THREE.MeshStandardMaterial({ color: '#c9d6df', metalness: 1, roughness: 0.04, envMapIntensity: 1.2 });
  ((model.root.userData.barMirrors as THREE.Vector3[] | undefined) ?? []).forEach((m, i) => {
    const tex = mirrorTextures[i];
    // The cruiser has round chrome mirrors (a 5 cm ball): a round glass on the rider's side of it.
    const round = kind === 'cruiser';
    const geo = round ? new THREE.CircleGeometry(0.046, 24) : new THREE.PlaneGeometry(motor ? 0.1 : 0.08, 0.06);
    // A mirror shows the scene left–right reversed.
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));
    const mat = tex ? new THREE.MeshBasicMaterial({ map: tex, color: '#dde3ea', toneMapped: false }) : fallbackGlass;
    const glassFace = new THREE.Mesh(geo, mat);
    glassFace.userData.mirrorGlass = true;
    glassFace.position.copy(mirrorPos(m)).add(new THREE.Vector3(0, 0, round ? -0.052 : -0.012));
    glassFace.rotation.y = Math.PI;
    mirrorParent.add(glassFace);
  });

  // Instrument on the bars.
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const needsDisplay = motor || kind === 'ebike';
  if (needsDisplay && cockpit) {
    const w = cockpit.width;
    const h = cockpit.height;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.025, h + 0.025, 0.03), new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.45 }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    const mount = new THREE.Group();
    mount.position.copy(cockpit.display);
    mount.rotation.x = cockpit.tilt;
    face.position.set(0, 0, -0.016);
    face.rotation.y = Math.PI;
    mount.add(bezel, face);
    fixed.add(mount);
  } else if (needsDisplay) {
    const mid = toPivot(grips[0]).add(toPivot(grips[1])).multiplyScalar(0.5);
    const w = motor ? 0.17 : 0.09;
    const h = motor ? 0.106 : 0.056;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.04), new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.5 }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    // Mounted ahead of the bar centre, tilted toward the rider.
    const at = mid.clone().add(new THREE.Vector3(0, motor ? 0.07 : 0.03, motor ? 0.06 : 0.0));
    const mount = new THREE.Group();
    mount.position.copy(at);
    mount.rotation.x = 0.55; // face tipped up toward the rider's eyes
    face.position.set(0, 0, -0.021);
    face.rotation.y = Math.PI; // the plane faces back, toward the rider
    mount.add(housing, face);
    group.add(mount);
  }

  let lastDraw = -1;
  const draw = (kmh: number, battery: number | null, assist: boolean) => {
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, 256, 160);
    if (motor) {
      // Analogue-style sweep and digital speed.
      const max = kind === 'scooter' ? 60 : kind === 'motorcycle' ? 180 : 300;
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#1f2a33';
      ctx.beginPath();
      ctx.arc(128, 128, 98, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.strokeStyle = kmh > max * 0.8 ? '#ff5a3c' : '#5fd0ff';
      ctx.beginPath();
      ctx.arc(128, 128, 98, Math.PI * 1.05, Math.PI * (1.05 + 0.9 * Math.min(1, kmh / max)));
      ctx.stroke();
      ctx.fillStyle = '#f2f5f7';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.round(kmh)), 128, 118);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillStyle = '#9fb3c2';
      ctx.fillText('km/h', 128, 146);
    } else {
      // E-bike assist display: battery bars, assist mode, speed.
      const pct = battery ?? 0;
      ctx.fillStyle = '#9fb3c2';
      ctx.font = '22px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(assist && pct > 0 ? 'ASSIST' : pct > 0 ? 'ECO' : 'OFF', 14, 34);
      for (let b = 0; b < 5; b++) {
        ctx.fillStyle = pct > b * 20 ? (pct <= 20 ? '#ffb020' : '#3ddc84') : '#1f2a33';
        ctx.fillRect(150 + b * 20, 16, 16, 22);
      }
      ctx.fillStyle = '#f2f5f7';
      ctx.font = 'bold 72px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.round(kmh)), 128, 128);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillStyle = '#9fb3c2';
      ctx.fillText(`km/h · ${Math.round(pct)}%`, 128, 152);
    }
    tex.needsUpdate = true;
  };

  return {
    group,
    setVisible(v: boolean) {
      group.visible = v;
      fixed.visible = v;
    },
    update(speedKmh, batteryPct, assist) {
      if (!group.visible) return;
      solveArms();
      if (!needsDisplay) return;
      const key = Math.round(speedKmh) * 1000 + Math.round(batteryPct ?? 0) * 2 + (assist ? 1 : 0);
      if (key === lastDraw) return;
      lastDraw = key;
      draw(speedKmh, batteryPct, assist);
    },
  };
}
