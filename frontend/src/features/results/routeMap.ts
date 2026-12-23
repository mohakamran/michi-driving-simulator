import { junctionBox } from '../../simulation/maps/RoadNetwork';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import type { SessionReport } from '../../simulation/telemetry/report';
import { STATUS, markerPath } from './TimeChart';

/** Sequential blue ramp (slow → fast), light to dark. */
export const SPEED_RAMP = ['#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];

export interface MapView {
  minX: number;
  minZ: number;
  scale: number;
  ox: number;
  oy: number;
}

/** Fit the driven route (plus a margin) into a w×h box, keeping metres square. */
export function fitRoute(engine: SimulationEngine, report: SessionReport, w: number, h: number, extra: { x: number; z: number }[] = []): MapView {
  const x = [...report.series.x, ...extra.map((p) => p.x)];
  const z = [...report.series.z, ...extra.map((p) => p.z)];
  const b = engine.map.bounds;
  let minX = Math.min(...x, engine.spawn.position.x);
  let maxX = Math.max(...x, engine.spawn.position.x);
  let minZ = Math.min(...z, engine.spawn.position.z);
  let maxZ = Math.max(...z, engine.spawn.position.z);
  const pad = 30;
  const minSpan = 140;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  let sx = Math.max(maxX - minX + pad * 2, minSpan);
  let sz = Math.max(maxZ - minZ + pad * 2, minSpan);
  // Match the box's aspect so the base map fills it, then slide (not crop) inside the map bounds.
  if (sx / sz < w / h) sx = (sz * w) / h;
  else sz = (sx * h) / w;
  sx = Math.min(sx, b.max.x - b.min.x);
  sz = Math.min(sz, b.max.z - b.min.z);
  minX = Math.min(Math.max(b.min.x, cx - sx / 2), b.max.x - sx);
  maxX = minX + sx;
  minZ = Math.min(Math.max(b.min.z, cz - sz / 2), b.max.z - sz);
  maxZ = minZ + sz;
  const scale = Math.min(w / (maxX - minX), h / (maxZ - minZ));
  return { minX, minZ, scale, ox: (w - (maxX - minX) * scale) / 2, oy: (h - (maxZ - minZ) * scale) / 2 };
}

/**
 * Draws the session route on a light base map: the road layout, the path
 * coloured by speed, event markers and (optionally) the car at a hovered sample.
 */
export function drawRouteMap(g: CanvasRenderingContext2D, engine: SimulationEngine, report: SessionReport, w: number, h: number, hover: number | null = null, extra: { x: number; z: number }[] = []): MapView {
  const v = fitRoute(engine, report, w, h, extra);
  const X = (x: number) => v.ox + (x - v.minX) * v.scale;
  const Z = (z: number) => v.oy + (z - v.minZ) * v.scale;
  const S = (m: number) => m * v.scale;

  g.save();
  g.fillStyle = '#f8fafc';
  g.fillRect(0, 0, w, h);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.fillStyle = '#eef0ec';
  g.fillRect(v.ox, v.oy, w - 2 * v.ox, h - 2 * v.oy);
  for (const b of engine.network.blocks) {
    g.fillStyle = '#e2e4df';
    g.fillRect(X(b.min.x), Z(b.min.z), S(b.max.x - b.min.x), S(b.max.z - b.min.z));
  }
  g.fillStyle = '#d3d6d0';
  for (const b of engine.layout.buildings) g.fillRect(X(b.minX), Z(b.minZ), S(b.maxX - b.minX), S(b.maxZ - b.minZ));
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#c9ccc6';
  g.lineWidth = 1;
  for (const r of engine.network.roads) {
    const hw = r.halfWidth;
    const x0 = Math.min(r.start.x, r.end.x);
    const z0 = Math.min(r.start.z, r.end.z);
    const alongX = Math.abs(r.dir.x) > 0.5;
    const rx = X(x0) - (alongX ? 0 : S(hw));
    const rz = Z(z0) - (alongX ? S(hw) : 0);
    const rw = alongX ? S(r.length) : S(2 * hw);
    const rh = alongX ? S(2 * hw) : S(r.length);
    g.fillRect(rx, rz, rw, rh);
  }
  for (const ix of engine.network.intersections) {
    const q = junctionBox(ix);
    g.fillRect(X(q.minX), Z(q.minZ), S(q.maxX - q.minX), S(q.maxZ - q.minZ));
  }
  g.strokeStyle = '#ffffff';
  for (const c of engine.map.coursePieces ?? []) {
    g.lineWidth = S(c.width);
    g.beginPath();
    c.points.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))));
    g.stroke();
  }

  // Route, coloured by speed.
  const { x, z, speedKmh } = report.series;
  const vmax = Math.max(60, ...speedKmh);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(3, Math.min(6, S(1.6)));
  for (let i = 1; i < x.length; i++) {
    // A reset teleports the car: do not draw a line across the jump.
    if (Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) > 15) continue;
    const k = Math.min(SPEED_RAMP.length - 1, Math.floor((speedKmh[i] / vmax) * SPEED_RAMP.length));
    g.strokeStyle = SPEED_RAMP[k];
    g.beginPath();
    g.moveTo(X(x[i - 1]), Z(z[i - 1]));
    g.lineTo(X(x[i]), Z(z[i]));
    g.stroke();
  }

  // Start / finish.
  const flag = (px: number, pz: number, fill: string, label: string) => {
    g.fillStyle = fill;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(X(px), Z(pz), 7, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = 'bold 9px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, X(px), Z(pz) + 0.5);
  };
  if (x.length) {
    flag(x[0], z[0], '#191919', 'S');
    flag(x[x.length - 1], z[z.length - 1], '#191919', 'G');
  }

  // Event markers.
  for (const m of report.markers) {
    const p = new Path2D(markerPath(m.kind, X(m.x), Z(m.z), 6));
    if (m.kind === 'collision') {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 5;
      g.stroke(p);
      g.strokeStyle = STATUS[m.kind];
      g.lineWidth = 2.5;
      g.stroke(p);
    } else {
      g.fillStyle = STATUS[m.kind];
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.fill(p);
      g.stroke(p);
    }
  }

  // Hovered position.
  if (hover !== null && x[hover] !== undefined) {
    g.fillStyle = '#191919';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(X(x[hover]), Z(z[hover]), 6, 0, Math.PI * 2);
    g.stroke();
    g.fill();
  }

  // North arrow and scale bar.
  g.fillStyle = '#666666';
  g.font = '11px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText('N ↑', w - 22, 18);
  const bar = [10, 20, 50, 100, 200].find((m) => S(m) > 50) ?? 200;
  g.strokeStyle = '#666666';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(12, h - 12);
  g.lineTo(12 + S(bar), h - 12);
  g.stroke();
  g.textAlign = 'left';
  g.fillText(`${bar} m`, 12, h - 18);
  g.restore();
  return v;
}
