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
  /** Instructor voice: 'auto' follows the selected UI language. */
  voice: 'auto' | 'ja' | 'en' | 'off';
  setVoice: (v: 'auto' | 'ja' | 'en' | 'off') => void;
  sound: SoundSettings;
  setSound: (patch: Partial<SoundSettings>) => void;
  /** Driver-view field of view (degrees). */
  driverFov: number;
  setDriverFov: (f: number) => void;
}

const clampFov = (f: number): number => (Number.isFinite(f) ? Math.min(95, Math.max(55, f)) : 70);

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

const initialVoice = ((): 'auto' | 'ja' | 'en' | 'off' => {
  try {
    // v2 key: older saves defaulted to Japanese for everyone; 'auto' now follows the UI language.
    const v = localStorage.getItem('michi.voice2');
    if (v === 'auto' || v === 'ja' || v === 'en' || v === 'off') return v;
    if (localStorage.getItem('michi.voice') === 'off') return 'off';
  } catch {
    /* ignore */
  }
  return 'auto';
})();

export const useSettings = create<SettingsState>((set, get) => ({
  sound: load('michi.sound', DEFAULT_SOUND),
  setSound: (patch) => {
    const sound = { ...get().sound, ...patch };
    save('michi.sound', sound);
    set({ sound });
  },
  // Clamped: an out-of-range saved value (e.g. 22°) zooms the view past the dashboard and mirrors.
  driverFov: clampFov(load('michi.view', { fov: 70 }).fov),
  setDriverFov: (raw) => {
    const fov = clampFov(raw);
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
      localStorage.setItem('michi.voice2', voice);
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
