import { loadWheelConfig, saveWheelConfig, type WheelConfig } from '../simulation/controls/GamepadControls';
import { create } from 'zustand';
import { DEFAULT_SOUND, type SoundSettings } from '../features/simulation/sound';

export type Quality = 'low' | 'medium' | 'high';

export interface QualityProfile {
  shadows: boolean;
  shadowMapSize: number;
  maxDpr: number;
  antialias: boolean;
  drawDistance: number;
}

export const QUALITY_PROFILES: Record<Quality, QualityProfile> = {
  low: { shadows: false, shadowMapSize: 512, maxDpr: 1, antialias: false, drawDistance: 450 },
  medium: { shadows: true, shadowMapSize: 1024, maxDpr: 1.5, antialias: true, drawDistance: 800 },
  high: { shadows: true, shadowMapSize: 2048, maxDpr: 2, antialias: true, drawDistance: 1400 },
};

const KEY = 'michi.quality';
const initial = ((): Quality => {
  try {
    const q = localStorage.getItem(KEY);
    if (q === 'low' || q === 'medium' || q === 'high') return q;
  } catch {
    /* storage unavailable */
  }
  return 'medium';
})();

interface SettingsState {
  quality: Quality;
  setQuality: (q: Quality) => void;
  wheel: WheelConfig;
  setWheel: (w: WheelConfig) => void;
  voice: 'ja' | 'en' | 'off';
  setVoice: (v: 'ja' | 'en' | 'off') => void;
  sound: SoundSettings;
  setSound: (patch: Partial<SoundSettings>) => void;
  /** Driver-view field of view (degrees). */
  driverFov: number;
  setDriverFov: (f: number) => void;
}

const load = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    /* ignore */
  }
  return fallback;
};
const save = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
};

const initialVoice = ((): 'ja' | 'en' | 'off' => {
  try {
    const v = localStorage.getItem('michi.voice');
    if (v === 'ja' || v === 'en' || v === 'off') return v;
  } catch {
    /* ignore */
  }
  return 'ja';
})();

export const useSettings = create<SettingsState>((set, get) => ({
  sound: load('michi.sound', DEFAULT_SOUND),
  setSound: (patch) => {
    const sound = { ...get().sound, ...patch };
    save('michi.sound', sound);
    set({ sound });
  },
  driverFov: load('michi.view', { fov: 70 }).fov,
  setDriverFov: (fov) => {
    save('michi.view', { fov });
    set({ driverFov: fov });
  },
  wheel: loadWheelConfig(),
  setWheel: (wheel) => {
    saveWheelConfig(wheel);
    set({ wheel });
  },
  voice: initialVoice,
  setVoice: (voice) => {
    try {
      localStorage.setItem('michi.voice', voice);
    } catch {
      /* ignore */
    }
    set({ voice });
  },
  quality: initial,
  setQuality: (quality) => {
    try {
      localStorage.setItem(KEY, quality);
    } catch {
      /* ignore */
    }
    set({ quality });
  },
}));
