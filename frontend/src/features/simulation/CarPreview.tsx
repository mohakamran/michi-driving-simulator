import { useTheme } from '../../app/theme';
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { loadOwnBody } from '../../simulation/world/PeopleRenderer';
import { seatRider } from '../../simulation/world/showRider';
import { buildVehicleModel, isTwoWheeler, realIdOf } from '../../simulation/vehicles/vehicleModel';
import { pedal } from '../../simulation/vehicles/bikeModel';
import type { VehicleModel } from '../../simulation/vehicles/catalog';
import { useRealVehicles } from '../../simulation/vehicles/realVehicles';

function Turntable({ model, color }: { model: VehicleModel; color: string }) {
  const group = useRef<THREE.Group>(null);
  const crank = useRef(0.6);
  const realReady = useRealVehicles(realIdOf(model));
  const car = useMemo(() => buildVehicleModel(model, color, { lights: true }), [model, color, realReady]);
  useEffect(() => {
    car.headLights.emissiveIntensity = 1.6;
    car.root.position.z = -car.profile.zc; // centre the body on the turntable
  }, [car]);
  const turnPedals = useRef<((crank: number) => void) | null>(null);
  useEffect(() => {
    turnPedals.current = null;
    if (!isTwoWheeler(model)) return;
    let live = true;
    void loadOwnBody()
      .then((people) => live && (turnPedals.current = seatRider(car.root, people)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [car, model]);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.35;
    crank.current += dt * 2.4; // a bicycle rider pedals on the turntable
    pedal(car, crank.current);
    turnPedals.current?.(crank.current);
  });
  return (
    <group ref={group} rotation={[0, -0.6, 0]}>
      <primitive object={car.root} />
    </group>
  );
}

/** Showroom preview of the selected car (studio lighting, slow turntable). */
export function CarPreview({ model, color }: { model: VehicleModel; color: string }) {
  const dark = useTheme() === 'dark';
  return (
    <Canvas camera={{ position: [5.2, 1.9, 5.2], fov: 32 }} dpr={[1, 2]} gl={{ antialias: true }} onCreated={({ camera }) => camera.lookAt(0, 0.6, 0)}>
      <color attach="background" args={[dark ? '#121a18' : '#e9efec']} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 6, 3]} intensity={2.2} castShadow />
      <Environment resolution={256}>
        <Lightformer intensity={2.5} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer intensity={1.5} position={[-6, 1.5, 0]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} color="#9cc4ff" />
        <Lightformer intensity={1.5} position={[6, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} color="#ffd9b0" />
      </Environment>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.001, 0]} receiveShadow>
        <circleGeometry args={[4.2, 64]} />
        <meshStandardMaterial color={dark ? '#1c2724' : '#dbe4e0'} metalness={0.3} roughness={0.6} />
      </mesh>
      <ContactShadows position={[0, 0.002, 0]} opacity={0.7} scale={8} blur={2.4} far={2} />
      <Turntable model={model} color={color} />
    </Canvas>
  );
}
