import { describe, expect, it } from 'vitest';
import { TELEMETRY_COLUMNS } from '../src/simulation/telemetry/TelemetryRecorder';
import { codebookCsv, fileSafe, rowsToCsv, sessionRow, TELEMETRY_CODEBOOK } from '../src/simulation/telemetry/research';
import { summarise } from '../src/simulation/telemetry/summary';

describe('research tools', () => {
  it('documents every telemetry column in the codebook', () => {
    for (const c of TELEMETRY_COLUMNS) {
      expect(TELEMETRY_CODEBOOK[c], c).toBeDefined();
      expect(TELEMETRY_CODEBOOK[c][1].length).toBeGreaterThan(3);
    }
    const csv = codebookCsv();
    expect(csv.split('\n')[0]).toBe('file,column,unit,description');
    expect(csv).toContain('road_illuminance_lx');
  });

  it('makes a flat session row and a CSV with all columns', () => {
    const sum = summarise([], []);
    const meta = {
      session_id: 's1',
      participant_id: 'P01',
      condition: 'night, low',
      notes: '',
      started_at_utc: 'a',
      ended_at_utc: 'b',
      map_id: 'm',
      mode: 'free',
      vehicle_id: 'v',
      time_of_day: 'night',
      darkness: 0.5,
      weather: 'clear',
      weather_intensity: 0.5,
      street_lights: 0.2,
      traffic: 'low',
      pedestrians: 'low',
      lesson_score: null,
      lesson_passed: null,
      mission_status: null,
      simulation_version: 'x',
    };
    const csv = rowsToCsv([sessionRow(meta, sum), sessionRow({ ...meta, session_id: 's2' }, sum)]);
    const [head, r1] = csv.split('\n');
    expect(head.startsWith('session_id,participant_id,condition')).toBe(true);
    expect(head).toContain('safety_checks_missed');
    expect(r1).toContain('"night, low"');
    expect(csv.trim().split('\n')).toHaveLength(3);
  });

  it('makes participant IDs safe for file names', () => {
    expect(fileSafe(' P 01/ä ')).toBe('P-01');
  });
});
