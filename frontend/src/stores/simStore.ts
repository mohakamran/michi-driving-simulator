import { create } from 'zustand';
import type { CameraMode } from '../simulation/cameras/CameraRig';
import type { BehaviourEvent } from '../simulation/telemetry/types';

/**
 * UI-facing snapshot of the simulation, refreshed ~10× per second from the
 * render loop. The simulation itself never reads from this store.
 */
export interface HudSnapshot {
  speedKmh: number;
  limitKmh: number | null;
  gear: 'D' | 'R';
  simTime: number;
  distanceM: number;
  damagePct: number;
  collisions: number;
  sinceCollisionS: number;
  locationLabel: string;
  lane: number | null;
  control: { control: 'signal' | 'stop'; aspect: string | null; distanceM: number; timeToChangeS: number | null } | null;
  fps: number;
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  pos: { x: number; z: number };
  headingDeg: number;
  samples: number;
}

export type SessionPhase = 'briefing' | 'driving' | 'paused' | 'ended';

interface SimUiState {
  phase: SessionPhase;
  cameraMode: CameraMode;
  showDebug: boolean;
  hud: HudSnapshot;
  recentEvents: BehaviourEvent[];
  setPhase: (p: SessionPhase) => void;
  setCameraMode: (m: CameraMode) => void;
  toggleDebug: () => void;
  setHud: (h: HudSnapshot) => void;
  pushEvent: (e: BehaviourEvent) => void;
  resetSession: () => void;
}

const EMPTY_HUD: HudSnapshot = {
  speedKmh: 0,
  limitKmh: null,
  gear: 'D',
  simTime: 0,
  distanceM: 0,
  damagePct: 0,
  collisions: 0,
  sinceCollisionS: Infinity,
  locationLabel: '',
  lane: null,
  control: null,
  fps: 0,
  steer: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  pos: { x: 0, z: 0 },
  headingDeg: 0,
  samples: 0,
};

export const useSimStore = create<SimUiState>((set) => ({
  phase: 'briefing',
  cameraMode: 'chase',
  showDebug: false,
  hud: EMPTY_HUD,
  recentEvents: [],
  setPhase: (phase) => set({ phase }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleDebug: () => set((s) => ({ showDebug: !s.showDebug })),
  setHud: (hud) => set({ hud }),
  pushEvent: (e) => set((s) => ({ recentEvents: [e, ...s.recentEvents].slice(0, 12) })),
  resetSession: () => set({ phase: 'briefing', hud: EMPTY_HUD, recentEvents: [] }),
}));
