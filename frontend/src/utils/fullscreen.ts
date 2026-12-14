import { useSyncExternalStore } from 'react';

/**
 * Full-screen helpers (Fullscreen API). While full screen, Chrome and Edge let
 * the page keep the Esc key (Keyboard Lock API), so Esc opens the pause menu
 * instead of leaving full screen; holding Esc still exits. Other browsers
 * leave full screen on Esc, and the drive pauses when that happens.
 */
interface KeyboardLock {
  lock?: (keys?: string[]) => Promise<void>;
  unlock?: () => void;
}
const kb = (): KeyboardLock | undefined => (navigator as unknown as { keyboard?: KeyboardLock }).keyboard;

export const fullscreenSupported = (): boolean => typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
export const isFullscreen = (): boolean => typeof document !== 'undefined' && !!document.fullscreenElement;

export async function enterFullscreen(): Promise<void> {
  if (!fullscreenSupported() || isFullscreen()) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await kb()?.lock?.(['Escape']);
  } catch {
    /* refused (e.g. not from a user gesture) — stay windowed */
  }
}

export async function exitFullscreen(): Promise<void> {
  kb()?.unlock?.();
  if (isFullscreen()) await document.exitFullscreen().catch(() => {});
}

export const toggleFullscreen = (): Promise<void> => (isFullscreen() ? exitFullscreen() : enterFullscreen());

function subscribe(cb: () => void): () => void {
  document.addEventListener('fullscreenchange', cb);
  return () => document.removeEventListener('fullscreenchange', cb);
}

/** React hook: true while the page is full screen. */
export function useFullscreen(): boolean {
  return useSyncExternalStore(subscribe, isFullscreen, () => false);
}
