import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import type { SessionSummary } from '../../simulation/telemetry/summary';
import type { SessionReport } from '../../simulation/telemetry/report';
import type { T } from '../../i18n';
import { jpegPagesToPdf, dataUrlToBytes, type PdfPage } from '../../utils/pdf';
import { drawRouteMap, SPEED_RAMP } from './routeMap';
import { FONT, STATUS, markerPath } from './TimeChart';
import { markerName } from './ResultsDashboard';

/** A4 at 150 dpi. */
export const PW = 1240;
export const PH = 1754;
export const M = 70;
export const CW = PW - 2 * M;

async function svgToImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const vb = svg.viewBox.baseVal;
  clone.setAttribute('width', String(vb.width));
  clone.setAttribute('height', String(vb.height));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.removeAttribute('class');
  clone.removeAttribute('style');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export class Page {
  readonly c = document.createElement('canvas');
  readonly g: CanvasRenderingContext2D;
  y = M;
  constructor() {
    this.c.width = PW;
    this.c.height = PH;
    this.g = this.c.getContext('2d')!;
    this.g.fillStyle = '#ffffff';
    this.g.fillRect(0, 0, PW, PH);
    this.g.textBaseline = 'alphabetic';
  }
  text(s: string, x: number, y: number, size: number, opts: { color?: string; bold?: boolean; align?: CanvasTextAlign; mono?: boolean } = {}) {
    const g = this.g;
    g.font = `${opts.bold ? '600 ' : ''}${size}px ${opts.mono ? 'ui-monospace, Menlo, monospace' : FONT}`;
    g.fillStyle = opts.color ?? '#191919';
    g.textAlign = opts.align ?? 'left';
    g.fillText(s, x, y);
  }
  rule(y: number) {
    this.g.fillStyle = '#e7e7e7';
    this.g.fillRect(M, y, CW, 2);
  }
  heading(s: string) {
    this.y += 20;
    this.text(s, M, this.y + 26, 26, { bold: true });
    this.y += 44;
  }
  footer(n: number, total: number, label: string) {
    this.rule(PH - 70);
    this.text(label, M, PH - 38, 18, { color: '#666666' });
    this.text(`${n} / ${total}`, PW - M, PH - 38, 18, { color: '#666666', align: 'right' });
  }
  jpeg(): PdfPage {
    return { jpeg: dataUrlToBytes(this.c.toDataURL('image/jpeg', 0.9)), width: PW, height: PH };
  }
}

export interface PdfInput {
  engine: SimulationEngine;
  summary: SessionSummary;
  report: SessionReport;
  /** The dashboard element: its charts (`svg[data-pdf-chart]`) and counts table are reused. */
  root: HTMLElement;
  title: string;
  outcome: string | null;
  t: T;
}

export async function makePdfReport(inp: PdfInput): Promise<Uint8Array> {
  const { engine, summary: s, report, root, t } = inp;
  const charts = [...root.querySelectorAll<SVGSVGElement>('svg[data-pdf-chart]')];
  const images = await Promise.all(charts.map(svgToImage));
  const chartTitles = charts.map((c) => c.getAttribute('aria-label') ?? '');
  const stamp = new Date().toLocaleString();
  const footer = `MICHI 道 · ${t('Session report', '走行レポート')} · ${stamp}`;
  const pages: Page[] = [];

  // ── Page 1: headline, style, time charts ──
  const p1 = new Page();
  pages.push(p1);
  p1.g.fillStyle = '#1e3a8a';
  p1.g.fillRect(0, 0, PW, 12);
  p1.text(t('SESSION RESULTS', '走行結果'), M, M + 10, 18, { color: '#1e40af', bold: true });
  p1.text(inp.title, M, M + 56, 40, { bold: true });
  p1.text(`${engine.map.kind === 'school' ? t('Driving school', '教習所') : t('Town', '市街地')} · ${stamp}${inp.outcome ? ` · ${inp.outcome}` : ''}`, M, M + 94, 20, { color: '#666666' });
  p1.y = M + 120;

  const kpis: [string, string][] = [
    [t('Time', '走行時間'), `${Math.floor(s.duration_s / 60)}:${String(Math.floor(s.duration_s % 60)).padStart(2, '0')}`],
    [t('Distance', '走行距離'), s.distance_m >= 1000 ? `${(s.distance_m / 1000).toFixed(2)} km` : `${Math.round(s.distance_m)} m`],
    [t('Average speed', '平均速度'), `${s.mean_speed_kmh.toFixed(1)} km/h`],
    [t('Top speed', '最高速度'), `${s.max_speed_kmh.toFixed(1)} km/h`],
    [t('Violations', '違反'), `${s.penalties.length} · ${s.penalty_points} ${t('pts', '点')} · ¥${s.penalty_fines_jpy.toLocaleString('ja-JP')}`],
    [t('Collisions', '衝突'), String(s.collisions)],
  ];
  const bw = (CW - 2 * 20) / 3;
  kpis.forEach(([k, v], i) => {
    const x = M + (i % 3) * (bw + 20);
    const y = p1.y + Math.floor(i / 3) * 108;
    p1.g.strokeStyle = '#e2e8f0';
    p1.g.lineWidth = 2;
    p1.g.strokeRect(x, y, bw, 92);
    p1.text(k, x + 18, y + 32, 18, { color: '#666666' });
    p1.text(v, x + 18, y + 74, 30, { bold: true });
  });
  p1.y += 230;

  const meters: [string, number | null][] = [
    [t('Within the speed limit', '制限速度内'), report.withinLimitShare],
    [t('Smooth driving', 'なめらかな運転'), report.smoothShare],
    [t('Signalled turns & lane changes', '合図ありの右左折・車線変更'), report.signalShare],
    [t('Time stopped', '停止時間'), report.stoppedShare],
  ];
  const mw = (CW - 20) / 2;
  meters.forEach(([k, v], i) => {
    const x = M + (i % 2) * (mw + 20);
    const y = p1.y + Math.floor(i / 2) * 62;
    p1.text(k, x, y + 22, 19, { color: '#333333' });
    p1.text(v === null ? '—' : `${Math.round(v * 100)}%`, x + mw, y + 22, 22, { bold: true, align: 'right', mono: true });
    p1.g.fillStyle = '#f1f5f9';
    p1.g.fillRect(x, y + 34, mw, 10);
    if (v !== null) {
      p1.g.fillStyle = i === 3 ? '#9c9c9c' : '#257de0';
      p1.g.fillRect(x, y + 34, mw * v, 10);
    }
  });
  p1.y += 140;

  for (let i = 0; i < Math.min(3, images.length); i++) {
    const img = images[i];
    const h = (CW / img.width) * img.height;
    p1.text(chartTitles[i], M, p1.y + 22, 22, { bold: true });
    p1.g.drawImage(img, M, p1.y + 32, CW, h);
    p1.y += h + 48;
  }

  // ── Page 2: route map, speed bands, events ──
  const p2 = new Page();
  pages.push(p2);
  p2.heading(t('Route', '走行ルート'));
  const mapH = 700;
  const mc = document.createElement('canvas');
  mc.width = CW;
  mc.height = mapH;
  drawRouteMap(mc.getContext('2d')!, engine, report, CW, mapH, null);
  p2.g.drawImage(mc, M, p2.y);
  p2.g.strokeStyle = '#e2e8f0';
  p2.g.strokeRect(M, p2.y, CW, mapH);
  p2.y += mapH + 34;
  // Legend.
  let lx = M;
  p2.text(`${t('Speed', '速度')}: 0`, lx, p2.y, 18, { color: '#666666' });
  lx += 90;
  SPEED_RAMP.forEach((c, i) => {
    p2.g.fillStyle = c;
    p2.g.fillRect(lx + i * 30, p2.y - 14, 30, 12);
  });
  lx += SPEED_RAMP.length * 30 + 10;
  p2.text('60+ km/h', lx, p2.y, 18, { color: '#666666' });
  lx += 110;
  for (const k of ['violation', 'collision', 'harsh', 'near_miss'] as const) {
    const path = new Path2D(markerPath(k, lx + 8, p2.y - 6, 8));
    if (k === 'collision') {
      p2.g.strokeStyle = STATUS[k];
      p2.g.lineWidth = 3;
      p2.g.stroke(path);
    } else {
      p2.g.fillStyle = STATUS[k];
      p2.g.fill(path);
    }
    const name = markerName(t, k);
    p2.text(name, lx + 22, p2.y, 18, { color: '#333333' });
    p2.g.font = `18px ${FONT}`;
    lx += 40 + p2.g.measureText(name).width;
  }
  p2.y += 20;

  const bandsImg = images[3];
  if (bandsImg) {
    p2.heading(chartTitles[3]);
    const w = CW * 0.62;
    const h = (w / bandsImg.width) * bandsImg.height;
    p2.g.drawImage(bandsImg, M, p2.y, w, h);
    p2.y += h + 10;
  }

  p2.heading(`${t('Events on the route', 'ルート上の出来事')} (${report.markers.length})`);
  if (!report.markers.length) p2.text(t('No violations, collisions or harsh manoeuvres.', '違反・衝突・急操作はありませんでした。'), M, p2.y + 10, 20, { color: '#666666' });
  const room = Math.floor((PH - 120 - p2.y) / 32);
  report.markers.slice(0, room).forEach((m, i) => {
    const y = p2.y + 10 + i * 32;
    const path = new Path2D(markerPath(m.kind, M + 8, y - 7, 7));
    if (m.kind === 'collision') {
      p2.g.strokeStyle = STATUS[m.kind];
      p2.g.lineWidth = 3;
      p2.g.stroke(path);
    } else {
      p2.g.fillStyle = STATUS[m.kind];
      p2.g.fill(path);
    }
    p2.text(`${m.t.toFixed(1)} s`, M + 30, y, 18, { color: '#666666', mono: true });
    p2.text(t(m.labelEn, m.labelJa), M + 130, y, 19);
  });
  if (report.markers.length > room) p2.text(t(`… and ${report.markers.length - room} more (see Events CSV)`, `…ほか ${report.markers.length - room} 件（イベント CSV を参照）`), M, p2.y + 10 + room * 32, 18, { color: '#666666' });

  // ── Page 3: violations and all counts ──
  const p3 = new Page();
  pages.push(p3);
  p3.heading(`${t('Japanese rule violations', '交通違反')} — ${s.penalty_points} ${t('points', '点')}, ¥${s.penalty_fines_jpy.toLocaleString('ja-JP')}`);
  if (!s.penalties.length) {
    p3.text(t('No violations recorded.', '違反はありませんでした。'), M, p3.y + 10, 20, { color: '#666666' });
    p3.y += 30;
  }
  for (const p of s.penalties.slice(0, 18)) {
    p3.text(`${p.sim_time_s.toFixed(1)} s`, M, p3.y + 10, 18, { color: '#666666', mono: true });
    p3.text(t(p.rule_en, p.rule_ja), M + 110, p3.y + 10, 19);
    p3.text(`${p.points} ${t('pt', '点')} · ${p.fine_jpy === null ? t('court', '裁判') : `¥${p.fine_jpy.toLocaleString('ja-JP')}`}`, PW - M, p3.y + 10, 19, { align: 'right', mono: true });
    p3.y += 32;
  }
  p3.y += 10;
  p3.heading(t('All counts', 'すべての記録'));
  const rows = [...root.querySelectorAll('table[data-pdf-counts] tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent ?? ''));
  for (const [k, v] of rows) {
    p3.text(k, M, p3.y + 10, 19, { color: '#333333' });
    p3.text(v, PW - M, p3.y + 10, 19, { align: 'right', mono: true });
    p3.rule(p3.y + 20);
    p3.y += 36;
  }
  p3.y += 20;
  p3.text(t('Raw observations from this drive, not validated psychological scores.', 'この走行の記録です。心理学的に検証された評価ではありません。'), M, p3.y, 17, { color: '#666666' });
  p3.text(t('Points and fines follow the published schedule for ordinary cars and are for education only.', '点数と反則金は普通車の基準に基づく教育用の参考値です。'), M, p3.y + 26, 17, { color: '#666666' });

  pages.forEach((p, i) => p.footer(i + 1, pages.length, footer));
  return jpegPagesToPdf(
    pages.map((p) => p.jpeg()),
    { title: `MICHI session report` },
  );
}
