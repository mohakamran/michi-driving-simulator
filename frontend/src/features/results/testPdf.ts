import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import type { TestResult } from '../../simulation/skilltest/skillTest';
import type { TestAnalysis } from '../../simulation/skilltest/testAnalysis';
import { summarise } from '../../simulation/telemetry/summary';
import { buildReport } from '../../simulation/telemetry/report';
import type { T } from '../../i18n';
import { jpegPagesToPdf } from '../../utils/pdf';
import { drawRouteMap } from './routeMap';
import { FONT } from './TimeChart';
import { CW, M, PH, PW, Page } from './pdfReport';

const GRADE_FILL: Record<string, string> = { 'A+': '#10b981', A: '#22c55e', B: '#0ea5e9', C: '#f59e0b', D: '#f97316', E: '#ef4444', F: '#be123c' };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Draw `s` wrapped to `width`; returns the height used. Japanese text breaks between any characters. */
export function wrap(p: Page, s: string, x: number, y: number, width: number, size: number, opts: { color?: string; bold?: boolean } = {}): number {
  const g = p.g;
  g.font = `${opts.bold ? '600 ' : ''}${size}px ${FONT}`;
  const tokens = /[　-鿿]/.test(s) ? [...s] : s.split(/(?<= )/);
  const lines: string[] = [];
  let line = '';
  for (const tk of tokens) {
    if (line && g.measureText(line + tk).width > width) {
      lines.push(line.trimEnd());
      line = tk.trimStart();
    } else line += tk;
  }
  if (line) lines.push(line);
  const lh = Math.round(size * 1.4);
  lines.forEach((l, i) => p.text(l, x, y + i * lh, size, opts));
  return lines.length * lh;
}

export interface TestPdfInput {
  engine: SimulationEngine;
  result: TestResult;
  analysis: TestAnalysis;
  vehicleName: string;
  placeName: string;
  verdict: string;
  t: T;
}

export async function makeTestPdf(inp: TestPdfInput): Promise<Uint8Array> {
  const { engine, result: r, analysis: a, t } = inp;
  const stamp = new Date().toLocaleString();
  const footer = `MICHI 道 · ${t('Driving test report', '運転技能チェック レポート')} · ${stamp}`;
  const pages: Page[] = [];

  // ── Page 1: result, goal, skill areas ──
  const p1 = new Page();
  pages.push(p1);
  p1.g.fillStyle = '#86198f';
  p1.g.fillRect(0, 0, PW, 12);
  p1.text(t('DRIVING TEST REPORT', '運転技能チェック レポート'), M, M + 10, 18, { color: '#a21caf', bold: true });
  p1.text(`${inp.vehicleName}`, M, M + 54, 36, { bold: true });
  p1.text(`${inp.placeName} · ${t(`${r.durationS / 60}-minute test`, `${r.durationS / 60}分テスト`)} · ${stamp}`, M, M + 90, 20, { color: '#666666' });

  // Score and grade.
  const y0 = M + 130;
  p1.g.strokeStyle = '#e2e8f0';
  p1.g.lineWidth = 2;
  p1.g.strokeRect(M, y0, CW, 190);
  p1.text(String(r.score), M + 40, y0 + 120, 110, { bold: true });
  p1.g.font = `600 110px ${FONT}`;
  const sw = p1.g.measureText(String(r.score)).width;
  p1.text('/100', M + 48 + sw, y0 + 120, 36, { color: '#666666' });
  p1.text(t('Score', 'スコア'), M + 42, y0 + 160, 20, { color: '#666666' });
  const gx = M + 380;
  p1.g.fillStyle = GRADE_FILL[r.grade] ?? '#be123c';
  p1.g.beginPath();
  p1.g.roundRect(gx, y0 + 30, 130, 130, 20);
  p1.g.fill();
  p1.text(r.grade, gx + 65, y0 + 122, 68, { bold: true, align: 'center', color: '#ffffff' });
  wrap(p1, inp.verdict, gx + 160, y0 + 64, CW - (gx - M) - 190, 22, { bold: true, color: r.verdict === 'ready' ? '#047857' : r.verdict === 'almost' ? '#b45309' : '#b91c1c' });
  p1.y = y0 + 220;

  // Goal.
  if (r.goal) {
    const g = r.goal;
    p1.heading(g.kind === 'park' ? t('Goal: drive there and park', '課題：目的地まで走行して駐車') : t('Goal: drive to the place', '課題：目的地まで走行'));
    const stops = engine.testGoal?.legs.slice(0, -1) ?? [];
    const lines = [
      `${t('Goal', '目的地')}: ${t(g.en, g.ja)}${stops.length ? ` · ${t(`via ${stops.length} stop${stops.length > 1 ? 's' : ''}`, `経由地 ${stops.length} か所`)}` : ''}`,
      `${t('Route', 'ルート')}: ${Math.round(g.routeM)} m · ${
        g.reached ? t(`reached in ${clock(g.reachedAtS ?? 0)}`, `${clock(g.reachedAtS ?? 0)} で到着`) : t(`not reached (${Math.round(g.remainingM)} m left)`, `未到着（残り ${Math.round(g.remainingM)} m）`)
      }`,
    ];
    const pk = g.parking;
    if (pk?.parked)
      lines.push(
        t(
          `Parking: ${Math.round(pk.timeS ?? 0)} s, ${pk.shunts} direction changes, ${(pk.offsetM ?? 0).toFixed(2)} m off centre, ${(pk.angleDeg ?? 0).toFixed(0)}° to the lines${pk.reversedIn === null ? '' : pk.reversedIn ? ', reversed in' : ', drove in forwards'}`,
          `駐車：${Math.round(pk.timeS ?? 0)}秒・切り返し${pk.shunts}回・中心から${(pk.offsetM ?? 0).toFixed(2)} m・線に対して${(pk.angleDeg ?? 0).toFixed(0)}°${pk.reversedIn === null ? '' : pk.reversedIn ? '・後退で駐車' : '・前進で駐車'}`,
        ),
      );
    else if (g.kind === 'park') lines.push(pk?.reachedBay ? t('Parking: reached the bay but did not park inside the lines.', '駐車：枠まで来たが枠内に止められなかった。') : t('Parking: did not reach the car park.', '駐車：駐車場に到着できなかった。'));
    for (const l of lines) {
      p1.text(l, M, p1.y + 8, 20, { color: '#333333' });
      p1.y += 34;
    }
    p1.y += 6;
  }

  // Key figures.
  const kpis: [string, string][] = [
    [t('Distance', '走行距離'), r.distanceM >= 1000 ? `${(r.distanceM / 1000).toFixed(2)} km` : `${Math.round(r.distanceM)} m`],
    [t('Time driven', '走行時間'), clock(r.drivenS)],
    [t('Average / top speed', '平均／最高速度'), `${a.speed.averageKmh.toFixed(0)} / ${a.speed.topKmh.toFixed(0)} km/h`],
    [t('Within the limit', '制限速度内'), a.speed.withinLimit === null ? '—' : `${Math.round(a.speed.withinLimit * 100)}%`],
    [t('Violations', '違反'), String(r.violations)],
    [t('Collisions', '衝突'), String(r.collisions)],
  ];
  const bw = (CW - 40) / 3;
  kpis.forEach(([k, v], i) => {
    const x = M + (i % 3) * (bw + 20);
    const y = p1.y + Math.floor(i / 3) * 100;
    p1.g.strokeStyle = '#e2e8f0';
    p1.g.strokeRect(x, y, bw, 86);
    p1.text(k, x + 16, y + 30, 17, { color: '#666666' });
    p1.text(v, x + 16, y + 68, 28, { bold: true });
  });
  p1.y += 210;

  p1.heading(t('Skills', 'スキル別の評価'));
  for (const ar of a.areas) {
    const col = ar.score >= 80 ? '#10b981' : ar.score >= 60 ? '#f59e0b' : '#ef4444';
    p1.text(t(ar.en, ar.ja), M, p1.y + 18, 20, { bold: true });
    p1.text(`${ar.score}`, PW - M, p1.y + 18, 22, { bold: true, align: 'right', mono: true });
    p1.g.fillStyle = '#f1f5f9';
    p1.g.fillRect(M, p1.y + 28, CW, 10);
    p1.g.fillStyle = col;
    p1.g.fillRect(M, p1.y + 28, (CW * ar.score) / 100, 10);
    p1.text(t(ar.noteEn, ar.noteJa), M, p1.y + 62, 17, { color: '#666666' });
    p1.y += 82;
    if (p1.y > PH - 140) break;
  }

  // ── Page 2: route map and mistakes ──
  const p2 = new Page();
  pages.push(p2);
  p2.heading(t('Your route', '走行ルート'));
  const samples = engine.telemetry.samples;
  const summary = summarise(samples, engine.events.events);
  const report = buildReport(samples, engine.events.events, summary);
  const mapH = 640;
  const mc = document.createElement('canvas');
  mc.width = CW;
  mc.height = mapH;
  const mg = mc.getContext('2d')!;
  const legs = engine.testGoal?.legs ?? [];
  const marks = legs.map((leg, i) => (i === legs.length - 1 && engine.testGoal?.bay ? engine.testGoal.bay.center : leg.place.position));
  const view = drawRouteMap(mg, engine, report, CW, mapH, null, marks);
  // Stops and goal.
  legs.forEach((leg, i) => {
    const last = i === legs.length - 1;
    const pos = last && engine.testGoal?.bay ? engine.testGoal.bay.center : leg.place.position;
    const X = view.ox + (pos.x - view.minX) * view.scale;
    const Z = view.oy + (pos.z - view.minZ) * view.scale;
    mg.fillStyle = last ? '#a21caf' : '#7c3aed';
    mg.strokeStyle = '#ffffff';
    mg.lineWidth = 2;
    mg.beginPath();
    mg.arc(X, Z, 11, 0, Math.PI * 2);
    mg.fill();
    mg.stroke();
    mg.fillStyle = '#ffffff';
    mg.font = `bold 12px ${FONT}`;
    mg.textAlign = 'center';
    mg.textBaseline = 'middle';
    mg.fillText(last ? (engine.testGoal?.kind === 'park' ? 'P' : '★') : String(i + 1), X, Z + 0.5);
  });
  p2.g.drawImage(mc, M, p2.y);
  p2.g.strokeStyle = '#e2e8f0';
  p2.g.strokeRect(M, p2.y, CW, mapH);
  p2.y += mapH + 30;
  p2.text(t('S start · G where you finished · ★ / P goal · numbers: stops on the way · markers: mistakes', 'S 出発・G 終了地点・★／P 目的地・数字：経由地・記号：ミスの場所'), M, p2.y, 17, { color: '#666666' });
  p2.y += 20;

  p2.heading(`${t('Where you lost points', '減点の内訳')} (${100 - r.score})`);
  if (!r.mistakes.length) {
    p2.text(t('No mistakes. A clean drive!', 'ミスなし。完璧な運転です！'), M, p2.y + 10, 20, { color: '#047857' });
    p2.y += 30;
  }
  for (const m of r.mistakes) {
    if (p2.y > PH - 130) break;
    const when = m.times.length ? m.times.slice(0, 6).map((s) => clock(s)).join(', ') + (m.times.length > 6 ? ' …' : '') : '';
    p2.text(`−${m.lost}`, M, p2.y + 10, 19, { color: '#b91c1c', mono: true, bold: true });
    p2.text(`${t(m.en, m.ja)}${m.count > 1 ? ` ×${m.count}` : ''}`, M + 80, p2.y + 10, 19);
    if (when) p2.text(when, PW - M, p2.y + 10, 16, { color: '#666666', align: 'right', mono: true });
    p2.rule(p2.y + 22);
    p2.y += 36;
  }

  // ── Page 3: strengths and suggestions ──
  const p3 = new Page();
  pages.push(p3);
  p3.heading(t('What you did well', '良かった点'));
  if (!a.strengths.length) {
    p3.text(t('Keep practising: strengths will show here as your driving improves.', '練習を続けましょう。上達すると良かった点がここに表示されます。'), M, p3.y + 10, 19, { color: '#666666' });
    p3.y += 30;
  }
  for (const s of a.strengths) {
    p3.text('✓', M, p3.y + 10, 20, { color: '#047857', bold: true });
    p3.y += wrap(p3, t(s.en, s.ja), M + 34, p3.y + 10, CW - 34, 19) + 8;
  }
  p3.y += 10;
  p3.heading(t('How to improve', '上達のためのアドバイス'));
  a.tips.forEach((tip, i) => {
    if (p3.y > PH - 200) return;
    p3.g.fillStyle = '#a21caf';
    p3.g.beginPath();
    p3.g.arc(M + 14, p3.y + 3, 14, 0, Math.PI * 2);
    p3.g.fill();
    p3.text(String(i + 1), M + 14, p3.y + 10, 17, { bold: true, color: '#ffffff', align: 'center' });
    p3.y += wrap(p3, t(tip.en, tip.ja), M + 44, p3.y + 10, CW - 44, 19) + 14;
  });
  p3.y += 20;
  p3.rule(p3.y);
  p3.y += 30;
  const notes = [
    t('Grades: A+ 95–100 · A 90 · B 80 · C 70 · D 60 · E 40 · F below 40. 80 or more is a pass level.', '評価：A+ 95〜100・A 90・B 80・C 70・D 60・E 40・F 40未満。80点以上で合格レベル。'),
    t('Each test has a random start and goal. A practice tool, not an official licence test.', 'テストごとに出発地と目的地はランダムです。練習用のツールで、公式の運転免許試験ではありません。'),
  ];
  for (const n of notes) p3.y += wrap(p3, n, M, p3.y, CW, 16, { color: '#666666' }) + 6;

  pages.forEach((p, i) => p.footer(i + 1, pages.length, footer));
  return jpegPagesToPdf(
    pages.map((p) => p.jpeg()),
    { title: 'MICHI driving test report' },
  );
}
