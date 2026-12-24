import type { MissionReward } from '../simulation/missions/missions';
import { create } from 'zustand';
import type { CameraMode } from '../simulation/cameras/CameraRig';
import type { BehaviourEvent } from '../simulation/telemetry/types';
import type { EnvironmentConfig } from '../simulation/scenarios/types';
import type { Manoeuvre } from '../simulation/navigation/Navigator';
import type { PoliceState, ArrestRecord } from '../simulation/police/PoliceSystem';

export interface PenaltyNotice {
  id: number;
  ruleJa: string;
  ruleEn: string;
  points: number;
  fineJpy: number | null;
  detail: string;
  /** minor / standard / serious (serious = criminal case or 3+ points). */
  severity?: 'minor' | 'standard' | 'serious';
  shownAt: number; // performance.now()
}

/**
 * UI-facing snapshot of the simulation, refreshed ~10× per second from the
 * render loop. The simulation itself never reads from this store.
 */
export interface HudSnapshot {
  speedKmh: number;
  limitKmh: number | null;
  /** P R N D (automatic) or R N 1–6 (manual). */
  /** The player has got out: no speedometer or lamps. */
  onFoot?: boolean;
  gear: string;
  /** Manual gearbox. */
  manual?: boolean;
  rpm?: number;
  simTime: number;
  distanceM: number;
  damagePct: number;
  /** Gap to the car ahead (m) and the guideline distance (m); null when nobody is close ahead. */
  leadGapM?: number | null;
  guideGapM?: number;
  /** Electric bicycle: battery left (%), seconds left of a battery swap (0 = not swapping), assist on. */
  battery?: { pct: number; charging: number; assist: boolean } | null;
  collisions: number;
  sinceCollisionS: number;
  locationLabel: string;
  lane: number | null;
  control: {
    control: 'signal' | 'stop';
    aspect: string | null;
    distanceM: number;
    timeToChangeS: number | null;
  } | null;
  fps: number;
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  pos: { x: number; z: number };
  headingDeg: number;
  samples: number;
  indicator: 'left' | 'right' | null;
  penaltyPoints: number;
  finesJpy: number;
  violations: number;
  police: PoliceState | null;
  nav: {
    manoeuvre: Manoeuvre;
    distanceM: number;
    roadName: string;
    remainingM: number;
    destination: string;
  } | null;
  /** Tyres at the limit: sliding, ABS working or wheelspin. */
  slip: 'skid' | 'abs' | 'wheelspin' | null;
  /** Heavy rain / snow: caution lamp. */
  slippery: boolean;
  weather: string;
  lights: 'off' | 'low' | 'high';
}

export type SessionPhase = 'briefing' | 'driving' | 'paused' | 'mission_result' | 'lesson_result' | 'test_result' | 'hazard_result' | 'arrested' | 'wrecked' | 'battery_empty' | 'ended';

export interface MissionHud {
  title: string;
  titleJa: string;
  clock: string;
  deadline: string;
  timeLeft: string;
  timeLeftS: number;
  destination: string;
  rules: string[];
  status: 'active' | 'success' | 'failed';
  reason: string;
  stars: number;
  reward: MissionReward;
  /** Reward if the car arrived right now (time bonus shrinks as the clock runs). */
  potential: number;
  violations: number;
  collisions: number;
}

/** A short, prominent driving prompt (indicator, headlights, weather). */
export interface DrivePrompt {
  id: number;
  key: string;
  icon: string;
  en: string;
  ja: string;
  tone: 'warn' | 'info';
  shownAt: number;
  durationMs: number;
}

interface SimUiState {
  prompts: DrivePrompt[];
  pushPrompt: (
    p: Omit<DrivePrompt, 'id' | 'shownAt' | 'durationMs'> & {
      durationMs?: number;
    },
  ) => void;
  dismissPrompt: (id: number) => void;
  phase: SessionPhase;
  cameraMode: CameraMode;
  showDebug: boolean;
  hud: HudSnapshot;
  recentEvents: BehaviourEvent[];
  environment: EnvironmentConfig;
  destinationId: string | null;
  notices: PenaltyNotice[];
  mapExpanded: boolean;
  mission: MissionHud | null;
  arrest: ArrestRecord | null;
  setArrest: (a: ArrestRecord | null) => void;
  showViolations: boolean;
  showHelp: boolean;
  showManual: boolean;
  setManual: (v: boolean) => void;
  setMission: (m: MissionHud | null) => void;
  toggleViolations: () => void;
  toggleHelp: () => void;
  setEnvironment: (e: EnvironmentConfig) => void;
  setDestinationId: (id: string | null) => void;
  pushNotice: (n: Omit<PenaltyNotice, 'id' | 'shownAt'>) => void;
  dismissNotice: (id: number) => void;
  toggleMap: () => void;
  setPhase: (p: SessionPhase) => void;
  setCameraMode: (m: CameraMode) => void;
  /** On foot: through one's own eyes, or from behind. Apart from cameraMode, so the car's view is kept. */
  footEyes: boolean;
  setFootEyes: (on: boolean) => void;
  toggleDebug: () => void;
  setHud: (h: HudSnapshot) => void;
  pushEvent: (e: BehaviourEvent) => void;
  resetSession: () => void;
  /** Rear camera (バックモニター) switched on: it shows while reversing. */
  rearCam: boolean;
  /** Phone / tablet layout with on-screen driving controls. */
  touch: boolean;
  setTouch: (on: boolean) => void;
  /** Phone-sized touch screen: minimal HUD. */
  compact: boolean;
  setCompact: (on: boolean) => void;
  setRearCam: (on: boolean) => void;
  toggleRearCam: () => void;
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
  indicator: null,
  penaltyPoints: 0,
  finesJpy: 0,
  violations: 0,
  police: null,
  nav: null,
  slip: null,
  slippery: false,
  weather: 'clear',
  lights: 'off',
};

let noticeId = 1;
let promptId = 1;

export const useSimStore = create<SimUiState>((set) => ({
  prompts: [],
  // Same key replaces the older prompt (no stacking of repeated reminders).
  pushPrompt: (p) =>
    set((s) => ({
      prompts: [...s.prompts.filter((x) => x.key !== p.key), { durationMs: 4500, ...p, id: promptId++, shownAt: performance.now() }].slice(-3),
    })),
  dismissPrompt: (id) => set((s) => ({ prompts: s.prompts.filter((x) => x.id !== id) })),
  phase: 'briefing',
  cameraMode: 'chase',
  showDebug: false,
  hud: EMPTY_HUD,
  recentEvents: [],
  environment: { timeOfDay: 'day', weather: 'clear' },
  destinationId: null,
  notices: [],
  mapExpanded: false,
  mission: null,
  arrest: null,
  setArrest: (arrest) => set({ arrest }),
  showViolations: false,
  showHelp: false,
  showManual: false,
  setManual: (showManual) => set({ showManual }),
  setMission: (mission) => set({ mission }),
  toggleViolations: () => set((s) => ({ showViolations: !s.showViolations })),
  toggleHelp: () => set((s) => ({ showHelp: !s.showHelp })),
  setEnvironment: (environment) => set({ environment }),
  setDestinationId: (destinationId) => set({ destinationId }),
  pushNotice: (n) => set((s) => ({ notices: [...s.notices, { ...n, id: noticeId++, shownAt: performance.now() }].slice(-3) })),
  dismissNotice: (id) => set((s) => ({ notices: s.notices.filter((x) => x.id !== id) })),
  toggleMap: () => set((s) => ({ mapExpanded: !s.mapExpanded })),
  setPhase: (phase) => set({ phase }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  footEyes: false,
  setFootEyes: (footEyes) => set({ footEyes }),
  toggleDebug: () => set((s) => ({ showDebug: !s.showDebug })),
  setHud: (hud) => set({ hud }),
  pushEvent: (e) => set((s) => ({ recentEvents: [e, ...s.recentEvents].slice(0, 12) })),
  rearCam: false,
  touch: false,
  setTouch: (on) => set({ touch: on }),
  compact: false,
  setCompact: (on) => set({ compact: on }),
  setRearCam: (on) => set({ rearCam: on }),
  toggleRearCam: () => set((s) => ({ rearCam: !s.rearCam })),
  resetSession: () =>
    set({
      prompts: [],
      phase: 'briefing',
      hud: EMPTY_HUD,
      recentEvents: [],
      notices: [],
      destinationId: null,
      mission: null,
      arrest: null,
      showViolations: false,
    }),
}));
