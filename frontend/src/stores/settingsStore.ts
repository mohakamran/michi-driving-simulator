import { create } from 'zustand';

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
}

export const useSettings = create<SettingsState>((set) => ({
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
