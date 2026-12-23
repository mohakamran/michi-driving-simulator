import * as THREE from 'three';
import { buildBikeModel, pedal, type BikeKind } from '../simulation/vehicles/bikeModel';
import { loadOwnBody, loadPeople } from '../simulation/world/PeopleRenderer';
import { addMissingCabin, driverEyeOf, windowBounds } from '../simulation/vehicles/lightCabin';
import { driverSpec, instructorSpec, motoristSpec, RiderRenderer, type RiderPose } from '../simulation/world/RiderRenderer';
import type { RealId } from '../simulation/vehicles/realVehicles';

const KINDS: [BikeKind, RealId | undefined][] = [
  ['bicycle', undefined],
  ['bicycle', 'citybike'],
  ['ebike', 'ebike'],
  ['scooter', undefined],
  ['sport', undefined],
  ['cruiser', undefined],
];

/** Development only: every two-wheeler with its rider in a row at `at`, 3 m apart along x. */
export async function riderStudio(scene: THREE.Scene, at: THREE.Vector3, speed = 5, own = false): Promise<number> {
  scene.getObjectByName('riderStudio')?.removeFromParent();
  const g = new THREE.Group();
  g.name = 'riderStudio';
  const people = own ? await loadOwnBody() : await loadPeople();
  const models = KINDS.map(([kind, real], i) => {
    const m = buildBikeModel(kind, '#3a6ea5', { lights: false, rider: false, real });
    m.root.position.copy(at).add(new THREE.Vector3(i * 3, 0, 0));
    pedal(m, 0.9);
    g.add(m.root);
    m.root.updateMatrixWorld(true);
    return m;
  });
  const riders = new RiderRenderer(models.map((m, i) => ({ kind: KINDS[i][0], pose: m.root.userData.riderPose as RiderPose, look: i, person: own ? 'Driver' : undefined })), false, people);
  riders.begin();
  models.forEach((m, i) => riders.draw(i, { matrix: m.root.matrixWorld, speed, crank: 0.9 }, 1));
  riders.end();
  g.add(riders.root);
  scene.add(g);
  return models.length;
}

/** Development only: the catalogue vehicles in a row at `at`, 3.5 m apart along x; returns their ids in order. */
export async function carStudio(scene: THREE.Scene, at: THREE.Vector3): Promise<string[]> {
  const [{ VEHICLE_MODELS }, { buildVehicleModel, isTwoWheeler, realIdOf }, { ensureDetailed }] = await Promise.all([import('../simulation/vehicles/catalog'), import('../simulation/vehicles/vehicleModel'), import('../simulation/vehicles/realVehicles')]);
  scene.getObjectByName('carStudio')?.removeFromParent();
  const g = new THREE.Group();
  g.name = 'carStudio';
  const cars = VEHICLE_MODELS.filter((v) => !isTwoWheeler(v));
  const people = await loadPeople();
  await Promise.all(cars.map((v) => { const id = realIdOf(v); return id && ensureDetailed(id); }));
  cars.forEach((v, i) => {
    const m = buildVehicleModel(v, v.colors[0].hex, { lights: true });
    m.root.position.copy(at).add(new THREE.Vector3(i * 3.5, 0, 0));
    g.add(m.root);
    const car = m as import('../simulation/vehicles/carModel').CarModel;
    const windows = windowBounds(car);
    const eye = driverEyeOf(car.style, v.params.cgToFront, -v.params.cgToRear, windows);
    addMissingCabin(car, eye, windows);
    car.glass.opacity = 0.45;
    const who = new RiderRenderer([{ ...motoristSpec(eye, 0), person: 'Male_Adult_02' }], false, people);
    who.begin();
    m.root.updateMatrixWorld(true);
    who.draw(0, { matrix: m.root.matrixWorld, speed: 5, crank: 0 }, 1);
    who.end();
    g.add(who.root);
  });
  scene.add(g);
  return cars.map((v) => v.id);
}

/** Development only: each car's cabin, seen from the driver's eye. Returns [id, eye x, y, z] per car. */
export async function cabinStudio(scene: THREE.Scene, at: THREE.Vector3): Promise<[string, number, number, number][]> {
  const [{ VEHICLE_MODELS }, { buildVehicleModel, isTwoWheeler }, { CarInterior }, { showExterior }] = await Promise.all([
    import('../simulation/vehicles/catalog'),
    import('../simulation/vehicles/vehicleModel'),
    import('../simulation/vehicles/interior'),
    import('../simulation/vehicles/carModel'),
  ]);
  scene.getObjectByName('cabinStudio')?.removeFromParent();
  const g = new THREE.Group();
  g.name = 'cabinStudio';
  scene.add(g);
  const people = await loadOwnBody();
  return VEHICLE_MODELS.filter((v) => !isTwoWheeler(v)).map((v, i) => {
    const car = buildVehicleModel(v, v.colors[0].hex, { lights: true });
    car.glass.opacity = 0.06;
    const cabin = new CarInterior(v.params, car, null);
    car.body.add(cabin.group);
    showExterior(car, true);
    // Far apart, so that each cabin's lamps light only itself.
    const o = at.clone().add(new THREE.Vector3(i * 8, 0, 0));
    car.root.position.copy(o);
    g.add(car.root);
    car.root.updateMatrixWorld(true);
    cabin.update({ speedKmh: 38, throttle: 0.3, steerInput: 0, gear: 'D', handbrake: false, indicator: 'left', blinkOn: true, headlights: false, limitKmh: 40, clock: '', navLine1: '桜通りを直進', navLine2: '300 m 先 右折', missionLine: '' }, 1e6 + i);
    const crew = new RiderRenderer([driverSpec(cabin), instructorSpec(cabin)], false, people);
    crew.begin();
    crew.draw(0, { matrix: car.body.matrixWorld, speed: 5, crank: 0, hands: cabin.hands() }, 1);
    crew.draw(1, { matrix: car.body.matrixWorld, speed: 5, crank: 0, look: -0.4 }, 1);
    crew.end();
    g.add(crew.root);
    return [v.id, o.x - v.params.driverEye.right, o.y + v.params.cgHeight + v.params.driverEye.up, o.z + v.params.driverEye.forward];
  });
}

/** Development only: every two-wheeler of the catalogue from the rider's own eyes. Returns [id, eye x, y, z] per bike. */
export async function rideStudio(scene: THREE.Scene, at: THREE.Vector3, steer = 0, own = true): Promise<[string, number, number, number][]> {
  const [{ VEHICLE_MODELS }, { buildVehicleModel, isTwoWheeler, realIdOf }, { ensureDetailed }, { buildRiderView }] = await Promise.all([
    import('../simulation/vehicles/catalog'),
    import('../simulation/vehicles/vehicleModel'),
    import('../simulation/vehicles/realVehicles'),
    import('../simulation/vehicles/riderView'),
  ]);
  scene.getObjectByName('rideStudio')?.removeFromParent();
  const g = new THREE.Group();
  g.name = 'rideStudio';
  scene.add(g);
  const people = await loadOwnBody();
  const list = VEHICLE_MODELS.filter(isTwoWheeler);
  await Promise.all(list.map((v) => { const id = realIdOf(v); return id && ensureDetailed(id); }));
  return list.map((v, i) => {
    const bike = buildVehicleModel(v, v.colors[0].hex, { lights: false });
    bike.root.traverse((o) => { if (((o as THREE.Mesh).material as THREE.Material | undefined)?.userData?.rider) o.visible = false; });
    const o = at.clone().add(new THREE.Vector3(i * 4, 0, 0));
    bike.root.position.copy(o);
    g.add(bike.root);
    for (const p of bike.frontWheelPivots) p.rotation.y = steer;
    const view = buildRiderView(bike);
    view?.setVisible(true);
    view?.update(28, 70, true);
    bike.root.updateMatrixWorld(true);
    const e = v.params.driverEye;
    const eye = new THREE.Vector3(-e.right, v.params.cgHeight + e.up, e.forward);
    const kind = bike.root.userData.bikeKind as BikeKind;
    const me = new RiderRenderer([{ kind, pose: bike.root.userData.riderPose as RiderPose, look: 0, person: own ? 'Driver' : 'Male_Adult_02', eye: own ? eye : undefined, gloves: kind !== 'bicycle' && kind !== 'ebike' }], false, people);
    me.begin();
    me.draw(0, { matrix: bike.body.matrixWorld, speed: 5, crank: 0.6, steer }, 1);
    me.end();
    g.add(me.root);
    return [v.id, o.x + eye.x, o.y + eye.y, o.z + eye.z];
  });
}

/** Development only: any .glb files in a row at `at`, `gap` metres apart. Returns each one's size as authored. */
export async function propStudio(scene: THREE.Scene, at: THREE.Vector3, urls: string[], gap = 12, height?: number): Promise<[string, number[], number][]> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  scene.getObjectByName('propStudio')?.removeFromParent();
  const g = new THREE.Group();
  g.name = 'propStudio';
  scene.add(g);
  return Promise.all(
    urls.map(async (u, i) => {
      const o = (await loader.loadAsync(u)).scene;
      const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
      if (height) o.scale.multiplyScalar(height / size.y);
      const box = new THREE.Box3().setFromObject(o);
      const c = box.getCenter(new THREE.Vector3());
      o.position.add(at).add(new THREE.Vector3(i * gap - c.x, -box.min.y, -c.z));
      let tris = 0;
      o.traverse((m) => {
        const mesh = m as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = mesh.receiveShadow = true;
        tris += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
      });
      g.add(o);
      return [u.split('/').pop()!, size.toArray().map((v) => +v.toFixed(2)), tris] as [string, number[], number];
    }),
  );
}

/** Development only: every AI car, bus and truck with the people inside, 4 m apart along x, drawn as traffic. Returns the styles in order. */
export async function trafficStudio(scene: THREE.Scene, at: THREE.Vector3, xray = false): Promise<string[]> {
  const [{ TrafficRenderer }, { CAR_STYLE_DIMS }] = await Promise.all([import('../simulation/world/TrafficRenderer'), import('../simulation/traffic/TrafficSystem')]);
  scene.getObjectByName('trafficStudio')?.removeFromParent();
  await loadPeople();
  const styles = ['hatch', 'kei', 'sedan', 'taxi', 'minivan', 'sports', 'sports', 'suv', 'wagon', 'liftback', 'kei_truck', 'kei_van', 'bus', 'minibus', 'truck'] as (keyof typeof CAR_STYLE_DIMS)[];
  const agents = styles.map((style, i) => {
    const pose = { x: at.x + i * 4, z: at.z, yaw: 0 };
    return { id: i, style, trainer: i === 0, color: ['#c9ccd1', '#7a1f24', '#2c4a6e'][i % 3], ...CAR_STYLE_DIMS[style], pose, prev: pose, v: 8, elev: at.y, lean: 0, indicator: null, braking: false };
  });
  const r = new TrafficRenderer({ agents } as unknown as import('../simulation/traffic/TrafficSystem').TrafficSystem, false);
  await new Promise((f) => setTimeout(f, 300));
  r.update(1, 1, 0);
  if (xray)
    r.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh || m.geometry.getAttribute('skinIndex')) return;
      m.material = new THREE.MeshBasicMaterial({ color: (m.material as THREE.Material).name === 'glass' ? '#39f' : '#fff', transparent: true, opacity: (m.material as THREE.Material).name === 'glass' ? 0.5 : 0.12, depthWrite: false });
    });
  r.root.name = 'trafficStudio';
  scene.add(r.root);
  return styles.map(String);
}
