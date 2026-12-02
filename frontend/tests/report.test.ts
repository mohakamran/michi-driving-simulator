import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';
import { summarise } from '../src/simulation/telemetry/summary';
import { buildReport, summaryToCsv, thinIndices } from '../src/simulation/telemetry/report';
import { jpegPagesToPdf } from '../src/utils/pdf';

const NO = { up: false, down: false, left: false, right: false, handbrake: false };

describe('session report', () => {
  const e = new SimulationEngine({ ...FREE_DRIVE, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
  e.setControls({ ...NO, up: true });
  for (let i = 0; i < 8 * PHYSICS_HZ; i++) e.fixedStep();
  e.setControls({ ...NO, down: true });
  for (let i = 0; i < 4 * PHYSICS_HZ; i++) e.fixedStep();
  const s = summarise(e.telemetry.samples, e.events.events);
  const r = buildReport(e.telemetry.samples, e.events.events, s, 100);

  it('thins series but keeps the ends', () => {
    expect(thinIndices(10, 100)).toHaveLength(10);
    const idx = thinIndices(1000, 50);
    expect(idx).toHaveLength(50);
    expect(idx[0]).toBe(0);
    expect(idx[49]).toBe(999);
    expect(r.series.t.length).toBeLessThanOrEqual(100);
    expect(r.series.t.length).toBe(r.series.speedKmh.length);
  });

  it('speed bands add up to the session time', () => {
    const total = r.bands.reduce((a, b) => a + b.seconds, 0);
    expect(total).toBeCloseTo(s.duration_s, 0);
    expect(r.bands.some((b) => b.fromKmh >= 10 && b.seconds > 0)).toBe(true);
  });

  it('shares are fractions', () => {
    for (const v of [r.smoothShare, r.stoppedShare, r.withinLimitShare ?? 0]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(r.maxBrakeDecel).toBeGreaterThan(1);
  });

  it('summary CSV has a header and one row per metric', () => {
    const csv = summaryToCsv(s, r);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('metric,value');
    expect(lines.some((l) => l.startsWith('distance_m,'))).toBe(true);
    expect(lines.some((l) => l.startsWith('smooth_share,'))).toBe(true);
  });
});

describe('PDF writer', () => {
  it('writes a valid xref for JPEG pages', () => {
    const fake = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
    const pdf = jpegPagesToPdf([{ jpeg: fake, width: 10, height: 14 }, { jpeg: fake, width: 10, height: 14 }], { title: 'Test (1)' });
    const text = new TextDecoder('latin1').decode(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/Count 2');
    const startxref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    // Every xref offset points at its object header.
    const entries = text.slice(startxref).split('\n').slice(3).filter((l) => / n $/.test(l));
    entries.forEach((l, i) => {
      const off = Number(l.slice(0, 10));
      const head = `${i + 1} 0 obj`;
      expect(new TextDecoder('latin1').decode(pdf.slice(off, off + head.length))).toBe(head);
    });
    expect(text).toContain('/Title (Test \\(1\\))');
  });
});
