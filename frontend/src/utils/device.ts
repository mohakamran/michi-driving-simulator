import { useSyncExternalStore } from 'react';

/** What the visitor is using. The game is for computers and tablets; phones are too small to drive on. */
export type Device = 'windows' | 'mac' | 'tablet' | 'phone' | 'other';

export interface Hints {
  ua: string;
  /** Fingers the screen can feel: an iPad calls itself a Mac, but no Mac has a touch screen. */
  touchPoints: number;
  /** Main pointer is a finger. */
  coarse: boolean;
  /** Short side of the screen, CSS px. */
  shortSide: number;
}

export function deviceOf({ ua, touchPoints, coarse, shortSide }: Hints): Device {
  if (/iPhone|iPod|Windows Phone/.test(ua) || (/Android/.test(ua) && /Mobile/.test(ua))) return 'phone';
  if (/iPad|Android/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return coarse && shortSide < 500 ? 'phone' : 'tablet';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
  return coarse && shortSide < 500 ? 'phone' : 'other';
}

export function thisDevice(): Device {
  if (typeof navigator === 'undefined') return 'other';
  return deviceOf({
    ua: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints ?? 0,
    coarse: window.matchMedia('(pointer: coarse)').matches,
    shortSide: Math.min(window.screen.width, window.screen.height),
  });
}

const never = () => () => undefined;
let known: Device | undefined;
/** The visitor's device; 'other' in the page as it is written for everybody. */
export const useDevice = (): Device => useSyncExternalStore(never, () => (known ??= thisDevice()), () => 'other' as const);
