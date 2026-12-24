import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

/** Every file and package that `entry` loads at once (not `import type`, not lazy `import()`). */
function loadedWith(entry: string) {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of SOURCES[file].matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?'([^']+)'/gm)) {
      if (!m[1].startsWith('.')) {
        seen.add(m[1]);
        continue;
      }
      const base = new URL(m[1], `http://x${file}`).pathname;
      const found = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((f) => f in SOURCES);
      if (found) visit(found);
    }
  };
  visit(entry);
  return [...seen];
}

describe('first load of the website', () => {
  it('does not include the 3-D engine', () => {
    const files = loadedWith('/src/app/App.tsx');
    expect(files).toContain('/src/pages/LandingPage.tsx');
    expect(files.filter((f) => /^(three|@react-three)/.test(f))).toEqual([]);
  });
});
