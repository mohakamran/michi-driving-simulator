import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CarModel } from './carModel';
import type { BikeKind, RealFit } from './bikeModel';

/**
 * The bike's own parts seen from the rider's eyes: bar mirrors and the instrument the rider looks at, a
 * speedometer on motorbikes, the assist display on an electric bicycle. (The rider's arms and body are the
 * 'Driver' person of RiderRenderer.) Only shown in the rider's view.
 */
export interface RiderView {
  /** Parts that turn with the handlebars (bar mirrors, bar-mounted instrument). */
  group: THREE.Group;
  /** Show or hide every first-person part (also the fairing-mounted mirrors and dash, if any). */
  setVisible(v: boolean): void;
  update(speedKmh: number, batteryPct: number | null, assist: boolean): void;
}

/** A flat plate with round corners, its picture stretched over it as over a plane. */
function roundedPlate(w: number, h: number, r: number): THREE.BufferGeometry {
  const [x, y] = [w / 2, h / 2];
  const s = new THREE.Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  const geo = new THREE.ShapeGeometry(s, 6);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5);
  return geo;
}

export function buildRiderView(model: CarModel, mirrorTextures: THREE.Texture[] = []): RiderView | null {
  const grips = model.root.userData.grips as [THREE.Vector3, THREE.Vector3] | undefined;
  const pivot = model.root.userData.pivot as THREE.Group | undefined;
  const kind = model.root.userData.bikeKind as BikeKind | undefined;
  if (!grips || !pivot || !kind) return null;
  const motor = kind !== 'bicycle' && kind !== 'ebike';
  const group = new THREE.Group();
  group.visible = false;
  ((pivot.userData.level as THREE.Group | undefined) ?? pivot).add(group);
  // Sports bike: the instrument, and mirrors that are mounted on the fairing, stay still while the bars turn.
  const real = model.root.userData.realFit as RealFit | undefined;
  const cockpit = model.root.userData.fixedCockpit as { display: THREE.Vector3; tilt: number; width: number; height: number } | undefined;
  const fixed = new THREE.Group();
  fixed.visible = false;
  model.body.add(fixed);
  // Grips are stored in the body frame; the pivot sits at the front axle.
  const toPivot = (p: THREE.Vector3) => p.clone().sub((pivot.userData.origin as THREE.Vector3 | undefined) ?? pivot.position);
  const onFairing = !!cockpit || (!!real && (kind === 'motorcycle' || kind === 'sport' || kind === 'cruiser'));
  const dashParent = onFairing ? fixed : group;
  const dashPos = (p: THREE.Vector3) => (onFairing ? p.clone() : toPivot(p));
  // A mirror on the bars goes round with them: left behind, it would hang in the air.
  const mirrorsTurn = real?.mirror?.bars ?? !onFairing;
  const mirrorParent = mirrorsTurn ? group : fixed;
  const mirrorPos = (p: THREE.Vector3) => (mirrorsTurn ? toPivot(p) : p.clone());

  // Bar-end mirrors: the rider sees their glass, so give it a reflective face (sky and road).
  // With live textures (one rear camera per mirror) they work like real mirrors.
  const fallbackGlass = new THREE.MeshStandardMaterial({ color: '#c9d6df', metalness: 1, roughness: 0.04, envMapIntensity: 1.2 });
  ((model.root.userData.barMirrors as THREE.Vector3[] | undefined) ?? []).forEach((m, i) => {
    const tex = mirrorTextures[i];
    // The cruiser has round chrome mirrors (a 5 cm ball): a round glass on the rider's side of it.
    const own = real?.mirror;
    const round = own ? !!own.round : kind === 'cruiser';
    const [w, h] = own ? [own.w, own.h] : round ? [0.092, 0.092] : [motor ? 0.1 : 0.08, 0.06];
    const geo = round ? new THREE.CircleGeometry(w / 2, 28) : own ? roundedPlate(w, h, h * 0.28) : new THREE.PlaneGeometry(w, h);
    // A mirror shows the scene left–right reversed.
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));
    const mat = tex ? new THREE.MeshBasicMaterial({ map: tex, color: '#dde3ea', toneMapped: false }) : fallbackGlass;
    const glassFace = new THREE.Mesh(geo, mat);
    glassFace.userData.mirrorGlass = true;
    glassFace.position.copy(mirrorPos(m)).add(new THREE.Vector3(0, 0, own ? -0.004 : round ? -0.052 : -0.012));
    glassFace.rotation.y = Math.PI;
    if (own?.n) {
      // Flat on the model's own mirror, which looks a little inward, at the rider.
      const n = new THREE.Vector3(Math.sign(m.x) * own.n[0] * Math.sign(own.at[0]), own.n[1], own.n[2]).normalize();
      const side = new THREE.Vector3(0, 1, 0).cross(n).normalize();
      glassFace.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, n.clone().cross(side), n));
      glassFace.position.copy(mirrorPos(m)).addScaledVector(n, 0.003);
    }
    mirrorParent.add(glassFace);
    if (own?.stalk) {
      // A mirror the downloaded model lacks: a housing on a stalk from the bar.
      const black = new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.45 });
      const back = new THREE.Mesh(new RoundedBoxGeometry(w + 0.016, h + 0.016, 0.03, 3, 0.012), black);
      back.position.copy(mirrorPos(m)).add(new THREE.Vector3(0, 0, 0.012));
      const s = Math.sign(m.x);
      const grip = grips.find((g) => Math.sign(g.x) === s) ?? grips[0];
      const foot = mirrorPos(grip.clone().add(new THREE.Vector3(s * own.stalk[0], own.stalk[1], own.stalk[2])));
      const top = back.position.clone().setY(back.position.y - h / 2);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, foot.distanceTo(top), 10), black);
      stalk.position.copy(foot).add(top).multiplyScalar(0.5);
      stalk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.sub(foot).normalize());
      mirrorParent.add(back, stalk);
    }
  });

  // Instrument on the bars.
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const needsDisplay = (motor || kind === 'ebike') && real?.gauge !== null;
  const gauge = real?.gauge;
  if (gauge) {
    // On the face of the model's own speedometer.
    const face = new THREE.Mesh(new THREE.CircleGeometry(gauge.r, 32), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    const uv = face.geometry.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.5 + (uv.getX(k) - 0.5) * 0.95, 0.5 + (uv.getY(k) - 0.5) * 1.5);
    const up = new THREE.Vector3(0, Math.cos(gauge.tilt), -Math.sin(gauge.tilt));
    face.position.copy(toPivot(new THREE.Vector3(...gauge.at))).addScaledVector(up, 0.022);
    face.rotation.set(-(Math.PI / 2 + gauge.tilt), 0, Math.PI);
    group.add(face);
  } else if (needsDisplay && cockpit) {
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
    const mid = dashPos(grips[0]).add(dashPos(grips[1])).multiplyScalar(0.5);
    const w = motor ? 0.17 : 0.09;
    const h = motor ? 0.106 : 0.056;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.04), new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.5 }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    // Mounted ahead of the bar centre, tilted toward the rider.
    const own = model.root.userData.displayAt as THREE.Vector3 | undefined;
    const at = own ? dashPos(own) : mid.add(new THREE.Vector3(0, motor ? 0.07 : 0.03, motor ? 0.06 : 0.0));
    const mount = new THREE.Group();
    mount.position.copy(at);
    mount.rotation.x = 0.55; // face tipped up toward the rider's eyes
    face.position.set(0, 0, -0.021);
    face.rotation.y = Math.PI; // the plane faces back, toward the rider
    mount.add(housing, face);
    dashParent.add(mount);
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
      if (!needsDisplay) return;
      const key = Math.round(speedKmh) * 1000 + Math.round(batteryPct ?? 0) * 2 + (assist ? 1 : 0);
      if (key === lastDraw) return;
      lastDraw = key;
      draw(speedKmh, batteryPct, assist);
    },
  };
}
