import { useSyncExternalStore } from 'react';

/** Site colour theme, shared by every page: light, unless this visitor chose dark (remembered in this browser). */
export type Theme = 'dark' | 'light';

const KEY = 'michi.theme';
const subs = new Set<() => void>();
let current: Theme = 'light';
try {
  if (localStorage.getItem(KEY) === 'dark') current = 'dark';
} catch {
  // Storage unavailable (private mode): keep the default.
}

/** Put the theme on <html> (Tailwind's `dark:` variant and the shared page background use it). */
export function applyTheme(): void {
  document.documentElement.classList.toggle('dark', current === 'dark');
  document.documentElement.style.colorScheme = current;
}

export function setTheme(t: Theme): void {
  current = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    // ignore
  }
  applyTheme();
  subs.forEach((f) => f());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
  );
}
