import { cornerArc, junctionBox } from '../../simulation/maps/RoadNetwork';
import { useT, type T } from '../../i18n';
import { placeName } from '../../i18n/placeNames';
import { useEffect, useRef, useState } from 'react';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { useSimStore } from '../../stores/simStore';

const PX_PER_M = 2;
const ASPECT_COLOUR: Record<string, string> = { green: '#14d39a', yellow: '#ffb300', red: '#ff3b2f' };

const bases = new WeakMap<SimulationEngine, HTMLCanvasElement>();
/** The static map (roads, blocks, buildings), drawn once per engine: also used by the car's navigation screen. */
export function mapBase(engine: SimulationEngine): HTMLCanvasElement {
  let c = bases.get(engine);
  if (!c) bases.set(engine, (c = renderBase(engine)));
  return c;
}
/** The navigation picture on the dashboard screen: the map ahead, heading up, with the route and your own arrow. */
export function drawNavMap(engine: SimulationEngine, g: CanvasRenderingContext2D, w: number, h: number): void {
  const base = mapBase(engine);
  const { min } = engine.map.bounds;
  const v = engine.vehicle;
  g.save();
  g.translate(w / 2, h * 0.7);
  g.rotate(-Math.atan2(Math.sin(v.yaw), -Math.cos(v.yaw)));
  g.scale(1.7, 1.7);
  g.translate(-v.pos.x, -v.pos.z);
  g.fillStyle = '#2f3a2f';
  g.fillRect(v.pos.x - 400, v.pos.z - 400, 800, 800);
  g.drawImage(base, min.x, min.z, base.width / PX_PER_M, base.height / PX_PER_M);
  const route = engine.route;
  if (route) {
    g.strokeStyle = '#ff3fa0';
    g.lineWidth = 4;
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    route.points.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
    g.stroke();
  }
  g.restore();
  g.save();
  g.translate(w / 2, h * 0.7);
  g.fillStyle = '#e5342b';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, -15);
  g.lineTo(11, 12);
  g.lineTo(0, 6);
  g.lineTo(-11, 12);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Draw the static map. */
function renderBase(engine: SimulationEngine): HTMLCanvasElement {
  const { min, max } = engine.map.bounds;
  const c = document.createElement('canvas');
  c.width = Math.ceil((max.x - min.x) * PX_PER_M);
  c.height = Math.ceil((max.z - min.z) * PX_PER_M);
  const g = c.getContext('2d')!;
  const X = (x: number) => (x - min.x) * PX_PER_M;
  const Z = (z: number) => (z - min.z) * PX_PER_M;
  g.fillStyle = '#2f3a2f';
  g.fillRect(0, 0, c.width, c.height);
  for (const b of engine.network.blocks) {
    g.fillStyle = '#5b5f5c';
    g.fillRect(X(b.min.x), Z(b.min.z), (b.max.x - b.min.x) * PX_PER_M, (b.max.z - b.min.z) * PX_PER_M);
    const s = b.sidewalk;
    g.fillStyle = '#4a4e4c';
    g.fillRect(X(b.min.x + s.minX), Z(b.min.z + s.minZ), (b.max.x - b.min.x - s.minX - s.maxX) * PX_PER_M, (b.max.z - b.min.z - s.minZ - s.maxZ) * PX_PER_M);
  }
  // Rivers run under the roads, which are drawn on top of them further down.
  g.fillStyle = '#3f7ea6';
  for (const v of engine.network.rivers) g.fillRect(X(Math.max(v.minX, min.x)), Z(Math.max(v.minZ, min.z)), (Math.min(v.maxX, max.x) - Math.max(v.minX, min.x)) * PX_PER_M, (Math.min(v.maxZ, max.z) - Math.max(v.minZ, min.z)) * PX_PER_M);
  for (const z of engine.map.zones ?? []) {
    g.fillStyle = 'rgba(245,196,0,0.12)';
    g.fillRect(X(z.min.x), Z(z.min.z), (z.max.x - z.min.x) * PX_PER_M, (z.max.z - z.min.z) * PX_PER_M);
  }
  for (const a of engine.layout.groundAreas) {
    g.fillStyle = a.kind === 'park_grass' ? '#3f6b3a' : a.kind === 'schoolyard' ? '#8a7356' : '#3b3d40';
    g.fillRect(X(a.minX), Z(a.minZ), (a.maxX - a.minX) * PX_PER_M, (a.maxZ - a.minZ) * PX_PER_M);
  }
  for (const b of engine.layout.buildings) {
    g.fillStyle = b.type === 'konbini' ? '#2a9d8f' : b.type === 'school' ? '#d6b25e' : b.type === 'koban' ? '#2a6bff' : b.type === 'shop' ? '#8a7a6a' : '#767c82';
    g.fillRect(X(b.minX), Z(b.minZ), (b.maxX - b.minX) * PX_PER_M, (b.maxZ - b.minZ) * PX_PER_M);
  }
  g.fillStyle = '#d9d9d6';
  for (const r of engine.network.roads) {
    const w = r.halfWidth * PX_PER_M;
    const x0 = Math.min(r.start.x, r.end.x);
    const z0 = Math.min(r.start.z, r.end.z);
    const alongX = Math.abs(r.dir.x) > 0.5;
    g.fillRect(X(x0) - (alongX ? 0 : w), Z(z0) - (alongX ? w : 0), alongX ? r.length * PX_PER_M : 2 * w, alongX ? 2 * w : r.length * PX_PER_M);
  }
  for (const ix of engine.network.intersections) {
    const q = junctionBox(ix);
    g.fillRect(X(q.minX), Z(q.minZ), (q.maxX - q.minX) * PX_PER_M, (q.maxZ - q.minZ) * PX_PER_M);
  }
  // Rounded corners: cut the square ones to shape.
  for (const c of engine.network.corners) {
    const arc = (r: number, rz = r) => cornerArc(c, r, rz).map((p) => [X(p.x), Z(p.z)] as const);
    const shape = (pts: (readonly [number, number])[], colour: string) => {
      g.fillStyle = colour;
      g.beginPath();
      pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
      g.fill();
    };
    if (c.outer) {
      shape([[X(c.centre.x - c.sx * c.outer.x), Z(c.centre.z - c.sz * c.outer.z)], ...arc(c.outer.x, c.outer.z)], '#4a4e4c');
      shape([[X(c.centre.x), Z(c.centre.z)], ...arc(c.r)], '#4a4e4c');
    } else shape([[X(c.centre.x - c.sx * c.r), Z(c.centre.z - c.sz * c.r)], ...arc(c.r)], '#d9d9d6');
  }
  // Driving-school course elements, parking bays and level crossings.
  g.strokeStyle = '#d9d9d6';
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  for (const c of engine.map.coursePieces ?? []) {
    g.lineWidth = c.width * PX_PER_M;
    g.beginPath();
    c.points.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))));
    g.stroke();
  }
  g.lineWidth = 1.5;
  g.strokeStyle = '#f5c400';
  for (const b of engine.map.parkingBays ?? []) {
    g.save();
    g.translate(X(b.center.x), Z(b.center.z));
    g.rotate(-b.yaw);
    g.strokeRect((-b.width / 2) * PX_PER_M, (-b.length / 2) * PX_PER_M, b.width * PX_PER_M, b.length * PX_PER_M);
    g.restore();
  }
  for (const rc of engine.map.railCrossings ?? []) {
    const r = engine.network.road(rc.roadId);
    const c = { x: r.fullStart.x + r.dir.x * rc.s, z: r.fullStart.z + r.dir.z * rc.s };
    g.strokeStyle = '#555';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(X(c.x - r.left.x * 30), Z(c.z - r.left.z * 30));
    g.lineTo(X(c.x + r.left.x * 30), Z(c.z + r.left.z * 30));
    g.stroke();
  }

  // Centre lines.
  g.strokeStyle = '#b9b9b4';
  g.lineWidth = 1;
  g.setLineDash([4, 4]);
  for (const r of engine.network.roads) {
    g.beginPath();
    g.moveTo(X(r.start.x), Z(r.start.z));
    g.lineTo(X(r.end.x), Z(r.end.z));
    g.stroke();
  }
  g.setLineDash([]);
  return c;
}

const MANOEUVRE_GLYPH: Record<string, string> = { left: '↰', right: '↱', straight: '↑', arrive: '◎', u_turn: '⤺' };
const manoeuvreText = (t: T): Record<string, string> => ({
  left: t('Turn left', '左折'),
  right: t('Turn right', '右折'),
  straight: t('Continue straight', '直進'),
  arrive: t('Destination ahead', 'まもなく目的地'),
  u_turn: t('Turn around at the junction', '交差点で転回'),
});

export function Minimap({ engine }: { engine: SimulationEngine }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const expanded = useSimStore((s) => s.mapExpanded);
  const cockpit = useSimStore((s) => s.cameraMode === 'driver');
  const touch = useSimStore((s) => s.touch);
  const compact = useSimStore((s) => s.compact);
  const toggleMap = useSimStore((s) => s.toggleMap);
  const nav = useSimStore((s) => s.hud.nav);
  const destinationId = useSimStore((s) => s.destinationId);
  const [headingUp, setHeadingUp] = useState(true);
  const t = useT();
  const MANOEUVRE_TEXT = manoeuvreText(t);
  const [zoom, setZoom] = useState(1);
  const size = expanded ? (compact ? 230 : touch ? 260 : 400) : touch ? 120 : 190;

  useEffect(() => {
    const base = mapBase(engine);
    let raf = 0;
    let last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 50) return; // ~20 Hz is plenty for a map
      last = t;
      const c = canvasRef.current;
      if (!c) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== size * dpr) {
        c.width = size * dpr;
        c.height = size * dpr;
      }
      const g = c.getContext('2d')!;
      const { min } = engine.map.bounds;
      const v = engine.vehicle;
      const scale = (expanded ? 1.6 : 1.3) * zoom * dpr;
      const heading = Math.atan2(Math.sin(v.yaw), -Math.cos(v.yaw)); // compass, radians
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.save();
      g.translate(c.width / 2, c.height * (headingUp ? 0.62 : 0.5));
      if (headingUp) g.rotate(-heading);
      g.scale(scale / PX_PER_M, scale / PX_PER_M);
      g.translate(-v.pos.x, -v.pos.z);
      g.drawImage(base, min.x, min.z, base.width / PX_PER_M, base.height / PX_PER_M);
      const px = 1 / scale; // one screen pixel in world metres (pre-dpr)

      // Route.
      const route = engine.route;
      if (route) {
        g.strokeStyle = 'rgba(37,140,255,0.9)';
        g.lineWidth = 5 * px * dpr;
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.beginPath();
        route.points.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
        g.stroke();
        const d = route.destination.position;
        g.fillStyle = '#ff4d6d';
        g.beginPath();
        g.arc(d.x, d.z, 6 * px * dpr, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#fff';
        g.lineWidth = 2 * px * dpr;
        g.stroke();
      }

      // Lesson target (instructor's next point).
      const lt = engine.lesson?.status === 'active' ? engine.lesson.target() : null;
      if (lt) {
        g.fillStyle = '#39b6ff';
        g.beginPath();
        g.arc(lt.x, lt.z, 6 * px * dpr, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#fff';
        g.lineWidth = 2 * px * dpr;
        g.stroke();
      }

      // Signals and stop control.
      for (const a of engine.network.controlApproaches) {
        const c0 = a.stopLineCenter;
        if (a.signalGroup) {
          const aspect = engine.signals.get(a.intersectionId)!.aspect(a.signalGroup, engine.simTime);
          g.fillStyle = ASPECT_COLOUR[aspect];
          g.beginPath();
          g.arc(c0.x, c0.z, 4.2 * px * dpr, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#111';
          g.lineWidth = 1.5 * px * dpr;
          g.stroke();
        } else {
          g.fillStyle = '#e53935';
          g.fillRect(c0.x - 2.5 * px * dpr, c0.z - 2.5 * px * dpr, 5 * px * dpr, 5 * px * dpr);
        }
      }

      // Pedestrians and AI traffic.
      g.fillStyle = '#ffd166';
      for (const p of engine.pedestrians.peds) {
        g.beginPath();
        g.arc(p.pose.x, p.pose.z, 1.6 * px * dpr, 0, Math.PI * 2);
        g.fill();
      }
      for (const a of engine.traffic.agents) {
        g.save();
        g.translate(a.pose.x, a.pose.z);
        g.rotate(-a.pose.yaw);
        g.fillStyle = a.braking ? '#ff8a80' : '#f5f5f5';
        g.fillRect(-a.width / 2, -a.length / 2, a.width, a.length);
        g.restore();
      }

      // What you have been told about: roadworks, a broken-down car, an ambulance…
      for (const q of engine.situations?.sites ?? []) {
        if (!q.told) continue;
        g.fillStyle = '#ff8a1f';
        g.beginPath();
        g.moveTo(q.pos.x, q.pos.z - 6 * px * dpr);
        g.lineTo(q.pos.x + 5.5 * px * dpr, q.pos.z + 4 * px * dpr);
        g.lineTo(q.pos.x - 5.5 * px * dpr, q.pos.z + 4 * px * dpr);
        g.fill();
      }
      const am = engine.situations?.ambulance;
      if (am) {
        g.fillStyle = Math.floor(t / 250) % 2 ? '#ff2a1a' : '#ffffff';
        g.beginPath();
        g.arc(am.pose.x, am.pose.z, 4.5 * px * dpr, 0, Math.PI * 2);
        g.fill();
      }

      // Patrol car (flashing red/blue).
      const pu = engine.police.unit;
      if (pu) {
        g.fillStyle = Math.floor(t / 250) % 2 ? '#ff2a1a' : '#2a6bff';
        g.beginPath();
        g.arc(pu.pose.x, pu.pose.z, 4.5 * px * dpr, 0, Math.PI * 2);
        g.fill();
      }

      // Participant arrow.
      g.save();
      g.translate(v.pos.x, v.pos.z);
      g.rotate(-v.yaw + Math.PI);
      const s = 7 * px * dpr;
      g.fillStyle = '#2b8cff';
      g.strokeStyle = '#fff';
      g.lineWidth = 2 * px * dpr;
      g.beginPath();
      g.moveTo(0, -1.3 * s);
      g.lineTo(0.85 * s, 1.0 * s);
      g.lineTo(0, 0.5 * s);
      g.lineTo(-0.85 * s, 1.0 * s);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
      g.restore();

      // North indicator.
      g.save();
      g.translate(c.width - 18 * dpr, 18 * dpr);
      if (headingUp) g.rotate(-heading);
      g.fillStyle = '#fff';
      g.font = `bold ${11 * dpr}px system-ui`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('N', 0, -6 * dpr);
      g.fillStyle = '#ff5252';
      g.beginPath();
      g.moveTo(0, -1 * dpr);
      g.lineTo(4 * dpr, 7 * dpr);
      g.lineTo(-4 * dpr, 7 * dpr);
      g.closePath();
      g.fill();
      g.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [engine, size, expanded, headingUp, zoom]);

  // Phones: the map folds away to a small button (tap to open), with just the next turn shown.
  if (compact && !expanded) {
    return (
      <div className="pointer-events-auto absolute top-12 right-2 flex flex-col items-end gap-1 select-none">
        <button type="button" onClick={toggleMap} className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/70 text-lg shadow" aria-label={t('Open map', '地図を開く')}>
          🗺
        </button>
        {nav && !engine.lesson && (
          <div className="flex items-center gap-1 rounded-md bg-blue-950/80 px-2 py-1 text-[11px] text-white">
            <span className="text-base leading-none">{MANOEUVRE_GLYPH[nav.manoeuvre]}</span>
            {Math.round(nav.distanceM)} m
          </div>
        )}
      </div>
    );
  }
  return (
    <div
      className={`pointer-events-auto absolute flex flex-col items-end gap-2 select-none ${compact ? 'top-12 right-2' : `right-4 ${cockpit || touch ? 'top-14' : ''}`}`}
      style={compact || cockpit || touch ? undefined : { bottom: 'calc(var(--hud-speed-h, 92px) + 32px)' }}
    >
      {nav && !engine.lesson && (
        <div className="flex items-center gap-3 rounded-md bg-blue-950/80 px-3 py-2 text-white backdrop-blur-sm" style={{ width: size }}>
          <span className="text-3xl leading-none">{MANOEUVRE_GLYPH[nav.manoeuvre]}</span>
          <div className="min-w-0 text-xs leading-4">
            <div className="text-sm font-semibold">
              {MANOEUVRE_TEXT[nav.manoeuvre]}
              {nav.manoeuvre !== 'arrive' ? t(` in ${Math.round(nav.distanceM / 10) * 10} m`, `（${Math.round(nav.distanceM / 10) * 10} m 先）`) : ` · ${Math.round(nav.distanceM)} m`}
            </div>
            <div className="truncate text-blue-200">{nav.manoeuvre === 'arrive' ? nav.destination : t(`onto ${placeName(nav.roadName, 'en')}`, `${placeName(nav.roadName, 'ja')} へ`)}</div>
            <div className="text-blue-300">{t(`${Math.round(nav.remainingM)} m to go`, `残り ${Math.round(nav.remainingM)} m`)}</div>
          </div>
        </div>
      )}
      <div className="relative overflow-hidden rounded-lg border border-white/20 bg-slate-900/70 shadow-lg" style={{ width: size, height: size }}>
        <canvas ref={canvasRef} style={{ width: size, height: size }} aria-label={t('Map showing your position, route, traffic and signals', '現在地・ルート・交通・信号の地図')} />
        <div className="absolute top-1.5 left-1.5 flex gap-1">
          <button type="button" className="rounded bg-slate-950/70 px-1.5 py-0.5 text-[11px] text-white hover:bg-slate-800" onClick={() => setHeadingUp((h) => !h)} title={t('Toggle heading-up / north-up', '進行方向上 / 北が上 の切替')}>
            {headingUp ? t('Hdg ↑', '進行↑') : t('N ↑', '北↑')}
          </button>
          <button type="button" className="rounded bg-slate-950/70 px-1.5 text-[11px] text-white hover:bg-slate-800" onClick={() => setZoom((z) => Math.min(z * 1.4, 4))} aria-label={t('Zoom in', '拡大')}>
            +
          </button>
          <button type="button" className="rounded bg-slate-950/70 px-1.5 text-[11px] text-white hover:bg-slate-800" onClick={() => setZoom((z) => Math.max(z / 1.4, 0.35))} aria-label={t('Zoom out', '縮小')}>
            −
          </button>
          <button type="button" className="rounded bg-slate-950/70 px-1.5 text-[11px] text-white hover:bg-slate-800" onClick={toggleMap} title={t('Enlarge / shrink map (M)', '地図の拡大 / 縮小 (M)')}>
            {expanded ? '⤡' : '⤢'}
          </button>
        </div>
      </div>
      {engine.testGoal && (
        <div className="truncate rounded-md border border-brand-300/40 bg-slate-950/75 px-2 py-1 text-xs text-brand-100" style={{ width: size }}>
          🎯 {t('Test goal', 'テストの目的地')}: {t(engine.testGoal.en, engine.testGoal.ja)}
        </div>
      )}
      {!engine.lesson && !engine.testGoal && (
      <select
        className="rounded-md border border-white/20 bg-slate-950/75 px-2 py-1 text-xs text-white"
        style={{ width: size }}
        value={destinationId ?? ''}
        onChange={(e) => {
          const id = e.target.value || null;
          engine.setDestination(id);
          useSimStore.getState().setDestinationId(id);
          e.currentTarget.blur(); // return keyboard focus to driving
        }}
        aria-label={t('Destination', '目的地')}
      >
        <option value="">{t('No destination — free drive', '目的地なし — 自由走行')}</option>
        {engine.map.places.map((p) => (
          <option key={p.id} value={p.id}>
            {t(p.name, p.nameJa)}
          </option>
        ))}
      </select>
      )}
    </div>
  );
}
