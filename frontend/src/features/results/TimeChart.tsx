import { useRef } from 'react';
import type { ReportMarker } from '../../simulation/telemetry/report';

/** Chart ink (light report surface). Colours are attributes, not CSS, so the SVG can be copied into the PDF. */
export const INK = { primary: '#191919', secondary: '#666666', grid: '#e7e7e7', surface: '#ffffff' };
export const SERIES = { s1: '#257de0', s2: '#f47230', ref: '#666666' };
export const STATUS: Record<ReportMarker['kind'], string> = { collision: '#dc3c3d', violation: '#f18a59', harsh: '#fbb315', near_miss: '#6a4ce2' };
export const FONT = 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';

export interface ChartSeries {
  name: string;
  values: (number | null)[];
  color: string;
  dash?: boolean;
  format: (v: number) => string;
}

const W = 760;
const PAD = { l: 44, r: 12, t: 24, b: 26 };

function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

/** Thin line marker shapes shared by the chart ticks, the map and the legend. */
export function markerPath(kind: ReportMarker['kind'], x: number, y: number, r: number): string {
  switch (kind) {
    case 'collision':
      return `M${x - r},${y - r}L${x + r},${y + r}M${x + r},${y - r}L${x - r},${y + r}`;
    case 'violation':
      return `M${x},${y - r}L${x + r},${y}L${x},${y + r}L${x - r},${y}Z`;
    case 'harsh':
      return `M${x},${y - r}L${x + r},${y + r * 0.8}L${x - r},${y + r * 0.8}Z`;
    default:
      return `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;
  }
}

/**
 * Time-series line chart with a shared crosshair: hovering (or arrow keys
 * when focused) sets the index for every chart and the route map.
 */
export function TimeChart(props: {
  title: string;
  t: number[];
  series: ChartSeries[];
  yMin: number;
  yMax: number;
  unit: string;
  height?: number;
  markers?: ReportMarker[];
  hover: number | null;
  onHover: (i: number | null) => void;
  /** Optional horizontal reference band (e.g. gentle-acceleration limits). */
  band?: [number, number];
  timeLabel: string;
}) {
  const { t, series, yMin, yMax, hover, onHover } = props;
  const H = props.height ?? 190;
  const svg = useRef<SVGSVGElement>(null);
  const t0 = t[0] ?? 0;
  const t1 = t[t.length - 1] ?? 1;
  const X = (v: number) => PAD.l + ((v - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r);
  const Y = (v: number) => PAD.t + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - PAD.t - PAD.b);
  const yt = niceTicks(yMin, yMax);
  const xt = niceTicks(t0, t1, 6).filter((v) => v >= t0 && v <= t1);

  const path = (vals: (number | null)[]) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${X(t[i]).toFixed(1)},${Y(Math.max(yMin, Math.min(yMax, v))).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const indexAt = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * W;
    const tv = t0 + ((vx - PAD.l) / (W - PAD.l - PAD.r)) * (t1 - t0);
    let lo = 0;
    let hi = t.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t[mid] < tv) lo = mid;
      else hi = mid;
    }
    return Math.abs(t[lo] - tv) < Math.abs(t[hi] - tv) ? lo : hi;
  };

  const hx = hover !== null && t[hover] !== undefined ? X(t[hover]) : null;
  const tipLeft = hx !== null && hx > W * 0.62;

  return (
    <figure className="relative">
      <figcaption className="mb-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold text-slate-900">{props.title}</span>
        {series.length > 1 &&
          series.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5 text-xs text-slate-600">
              <svg width="18" height="6" aria-hidden>
                <line x1="0" y1="3" x2="18" y2="3" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash ? '4 3' : undefined} />
              </svg>
              {s.name}
            </span>
          ))}
      </figcaption>
      <svg
        ref={svg}
        data-pdf-chart={props.title}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={props.title}
        tabIndex={0}
        className="block touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        style={{ background: INK.surface }}
        onPointerMove={(e) => t.length && onHover(indexAt(e.clientX))}
        onPointerLeave={() => onHover(null)}
        onKeyDown={(e) => {
          if (!t.length) return;
          const step = e.shiftKey ? 20 : 2;
          if (e.key === 'ArrowRight') onHover(Math.min(t.length - 1, (hover ?? -1) + step));
          else if (e.key === 'ArrowLeft') onHover(Math.max(0, (hover ?? t.length) - step));
          else if (e.key === 'Escape') onHover(null);
          else return;
          e.preventDefault();
        }}
        fontFamily={FONT}
      >
        {props.band && (
          <rect x={PAD.l} width={W - PAD.l - PAD.r} y={Y(props.band[1])} height={Math.max(0, Y(props.band[0]) - Y(props.band[1]))} fill="#f3f5f7" />
        )}
        {yt.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(v)} y2={Y(v)} stroke={v === 0 && yMin < 0 ? '#c9c9c9' : INK.grid} strokeWidth="1" />
            <text x={PAD.l - 6} y={Y(v) + 4} textAnchor="end" fontSize="11" fill={INK.secondary}>
              {v}
            </text>
          </g>
        ))}
        <text x={4} y={11} fontSize="10" fill={INK.secondary}>
          {props.unit}
        </text>
        {xt.map((v) => (
          <text key={v} x={X(v)} y={H - 8} textAnchor="middle" fontSize="11" fill={INK.secondary}>
            {Math.round(v)}
          </text>
        ))}
        <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize="10" fill={INK.secondary} dy="0">
          {props.timeLabel}
        </text>
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? '5 4' : undefined} />
        ))}
        {props.markers?.map((m, i) =>
          m.t >= t0 && m.t <= t1 ? (
            <path key={i} d={markerPath(m.kind, X(m.t), 11, 4.5)} fill={m.kind === 'collision' ? 'none' : STATUS[m.kind]} stroke={m.kind === 'collision' ? STATUS[m.kind] : INK.surface} strokeWidth={m.kind === 'collision' ? 2 : 1} />
          ) : null,
        )}
        {hx !== null && (
          <g pointerEvents="none">
            <line x1={hx} x2={hx} y1={PAD.t} y2={H - PAD.b} stroke={INK.secondary} strokeWidth="1" />
            {series.map((s) => {
              const v = s.values[hover!];
              return v === null || v === undefined ? null : <circle key={s.name} cx={hx} cy={Y(Math.max(yMin, Math.min(yMax, v)))} r="4" fill={s.color} stroke={INK.surface} strokeWidth="2" />;
            })}
          </g>
        )}
      </svg>
      {hx !== null && (
        <div
          className="pointer-events-none absolute top-8 z-10 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 shadow-md"
          style={tipLeft ? { right: `${100 - (hx / W) * 100 + 1.5}%` } : { left: `${(hx / W) * 100 + 1.5}%` }}
        >
          <div className="font-mono text-slate-500">{t[hover!].toFixed(1)} s</div>
          {series.map((s) => {
            const v = s.values[hover!];
            return (
              <div key={s.name} className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-0.5 w-3" style={{ background: s.color }} />
                <span className="text-slate-600">{s.name}</span>
                <span className="ml-auto pl-2 font-mono tabular-nums">{v === null || v === undefined ? '—' : s.format(v)}</span>
              </div>
            );
          })}
        </div>
      )}
    </figure>
  );
}
