// Runs the simulator without a screen, as fast as the computer allows, and writes the same files the website offers
// after a drive. An example to copy for batch experiments:
//   node scripts/headless-drive.mjs [seconds=60] [seed=1]
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const seconds = Number(process.argv[2] ?? 60);
const seed = Number(process.argv[3] ?? 1);

// Vite reads the TypeScript sources; nothing is built and no page is opened.
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const load = (file) => vite.ssrLoadModule(`/src/simulation/${file}`);
const { SimulationEngine, PHYSICS_HZ } = await load('engine/SimulationEngine.ts');
const { FREE_DRIVE } = await load('scenarios/types.ts');
const { samplesToCsv } = await load('telemetry/TelemetryRecorder.ts');
const { summarise, eventsToCsv } = await load('telemetry/summary.ts');

// 1. Describe the drive. Anything left out keeps the value of FREE_DRIVE.
const scenario = { ...FREE_DRIVE, id: 'headless-example', seed, environment: { timeOfDay: 'day', weather: 'rain' }, traffic: { ...FREE_DRIVE.traffic, density: 'high' } };
const engine = new SimulationEngine(scenario);

// 2. Drive it. This driver holds 30 km/h, keeps straight on and brakes for whatever is ahead.
const start = Date.now();
for (let i = 0; i < seconds * PHYSICS_HZ; i++) {
  const kmh = engine.vehicle.vx * 3.6;
  const gap = engine.telemetry.latest?.lead_gap_m ?? 100;
  const brake = gap < 12 ? 0.6 : 0;
  engine.setAnalog({ throttle: brake || kmh > 30 ? 0 : 0.35, brake, steer: 0, handbrake: false });
  engine.fixedStep();
}

// 3. Save the results.
const { samples } = engine.telemetry;
const events = engine.events.events;
mkdirSync('headless-results', { recursive: true });
writeFileSync(`headless-results/seed-${seed}_telemetry.csv`, samplesToCsv(samples));
writeFileSync(`headless-results/seed-${seed}_events.csv`, eventsToCsv(events));
const sum = summarise(samples, events);
console.log(`${seconds} s simulated in ${((Date.now() - start) / 1000).toFixed(1)} s · ${sum.distance_m.toFixed(0)} m · ${samples.length} samples · ${events.length} events → headless-results/`);
await vite.close();
