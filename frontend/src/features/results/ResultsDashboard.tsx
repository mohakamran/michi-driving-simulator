import { loadSessionLog } from '../../simulation/telemetry/research';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import type { SessionSummary } from '../../simulation/telemetry/summary';
import { buildReport, SMOOTH_LAT, SMOOTH_LONG, type MarkerKind, type SessionReport } from '../../simulation/telemetry/report';
import { useT, type T } from '../../i18n';
import { TimeChart, SERIES, STATUS, FONT, markerPath } from './TimeChart';
import { SPEED_RAMP, drawRouteMap } from './routeMap';

export interface Downloads {
  telemetry: () => void;
  events: () => void;
  metadata: () => void;
  summaryCsv: (report: SessionReport) => void;
  codebook: () => void;
  allSessions: () => void;
  pdf: (report: SessionReport, root: HTMLElement, outcome: string | null) => Promise<void>;
}

const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);

export function markerName(t: T, k: MarkerKind): string {
  return k === 'collision' ? t('Collision', '衝突') : k === 'violation' ? t('Violation', '違反') : k === 'harsh' ? t('Harsh braking / acceleration', '急ブレーキ・急発進') : t('Pedestrian near miss', '歩行者ヒヤリ');
}

/**
 * End-of-session results: headline figures, synchronised time charts
 * (speed, pedals, acceleration), the route map with events, time per speed
 * band, the violation list and every raw count, plus CSV / JSON / PDF export.
 */
export function ResultsDashboard(props: { engine: SimulationEngine; summary: SessionSummary; title: string; downloads: Downloads; onRestart: () => void }) {
  const sessionCount = useMemo(() => loadSessionLog().length, []);
  const { engine, summary: s } = props;
  const t = useT();
  const report = useMemo(() => buildReport(engine.telemetry.samples, engine.events.events, s), [engine, s]);
  const [hover, setHover] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const R = report.series;
  const speedMax = Math.max(40, Math.ceil((Math.max(...R.speedKmh, ...R.limitKmh.map((v) => v ?? 0)) + 5) / 10) * 10);
  // Robust scale: collision impulses would otherwise flatten everything (they are clipped at the edge).
  const aMax = Math.min(10, Math.max(4, Math.ceil(percentile([...R.accelLong, ...R.accelLat].map(Math.abs), 0.99))));
  const lesson = engine.lesson;
  const mission = engine.mission ? engine.mission.result(engine.penalties.points) : null;

  const outcome: ReactNode = lesson ? (
    <Badge tone={lesson.status === 'passed' ? 'good' : 'bad'}>
      {lesson.status === 'passed' ? t('Passed', '合格') : lesson.status === 'failed' ? t('Not passed', '不合格') : t('Unfinished', '未完了')} · {lesson.score}/100
      {lesson.rank ? ` · ${t('rank', 'ランク')} ${lesson.rank}` : ''}
    </Badge>
  ) : mission ? (
    <Badge tone={mission.status === 'success' ? 'good' : 'bad'}>
      {mission.status === 'success' ? `${t('Mission complete', 'ミッション成功')} · ${'★'.repeat(mission.stars)}${'☆'.repeat(3 - mission.stars)} · 🏅 ${mission.reward.total} ${t('pts', 'pt')}` : t('Mission not completed', 'ミッション失敗')}
    </Badge>
  ) : null;

  const counts: [string, string][] = [
    [t('Collisions (vehicles / pedestrians)', '衝突（車両 / 歩行者）'), `${s.collisions} (${s.vehicle_collisions} / ${s.pedestrian_collisions})`],
    [t('Red-light violations', '信号無視'), String(s.red_light_violations)],
    [t('Entered on yellow', '黄信号で進入'), String(s.entered_on_yellow)],
    [t('Stop-sign violations', '一時不停止'), String(s.stop_sign_violations)],
    [t('Hard-braking events', '急ブレーキ'), String(s.hard_braking)],
    [t('Sudden-acceleration events', '急発進'), String(s.sudden_acceleration)],
    [t('Speeding episodes', '速度超過'), String(s.speeding_episodes)],
    [t('Off-road episodes', '路外逸脱'), String(s.off_road_episodes)],
    [t('Wrong-side episodes', '右側通行'), String(s.wrong_side_episodes)],
    [t('Lane changes (without indicator)', '車線変更（合図なし）'), `${s.lane_changes} (${s.lane_changes_without_signal})`],
    [t('Turns (without indicator)', '右左折（合図なし）'), `${s.turns} (${s.turns_without_signal})`],
    [t('Following-too-closely episodes', '車間距離不保持'), String(s.tailgating_episodes)],
    [t('Pedestrian encounters', '歩行者との遭遇'), String(s.pedestrian_encounters)],
    [t('Failures to yield to pedestrians', '歩行者妨害'), String(s.pedestrian_yield_violations)],
    [t('Pedestrian near misses', '歩行者ヒヤリ'), String(s.pedestrian_near_misses)],
    [t('Road situations handled well', '道路の状況への対応（良好 / 遭遇）'), `${s.situations_handled} / ${s.situations}`],
    [t('Destinations reached', '目的地到着'), String(s.destinations_reached)],
    [t('Vehicle resets', 'リセット回数'), String(s.vehicle_resets)],
    [t('Mean |longitudinal accel.|', '平均 前後加速度'), `${s.mean_abs_accel_long_mps2.toFixed(2)} m/s²`],
    [t('Strongest braking', '最大減速度'), `${report.maxBrakeDecel.toFixed(1)} m/s²`],
    [t('Strongest cornering', '最大横加速度'), `${report.maxLatAccel.toFixed(1)} m/s²`],
    [t('Telemetry samples / events', '記録サンプル / イベント'), `${s.samples} / ${s.events}`],
  ];

  const savePdf = async () => {
    if (!root.current) return;
    setBusy(true);
    setHover(null);
    try {
      await new Promise((r) => setTimeout(r, 50));
      const o = root.current.querySelector('[data-outcome]')?.textContent?.replace(/^[✓✕]\s*/, '') ?? null;
      await props.downloads.pdf(report, root.current, o);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={root} className="light absolute inset-0 z-30 overflow-y-auto bg-panel [color-scheme:light] text-ink">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">{t('Session results', '走行結果')}</p>
            <h1 className="mt-1 text-2xl font-semibold">{props.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-body">
              {outcome}
              <span>
                {engine.map.kind === 'school' ? t('Driving school', '教習所') : t('Town', '市街地')} ·{' '}
                {t(
                  { morning: 'Morning', day: 'Day', afternoon: 'Afternoon', dusk: 'Dusk', night: 'Night' }[engine.environment.timeOfDay],
                  { morning: '朝', day: '昼', afternoon: '午後', dusk: '夕方', night: '夜' }[engine.environment.timeOfDay],
                )}{' '}
                · {new Date().toLocaleString()}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/" className="rounded-md px-3 py-2 text-sm text-body hover:text-ink">
              {t('Home', 'ホーム')}
            </Link>
            <button type="button" onClick={props.onRestart} className="rounded-md bg-sign px-4 py-2 text-sm font-semibold text-white hover:bg-sign-bright">
              {t('Drive again', 'もう一度運転する')}
            </button>
          </div>
        </header>

        {/* Headline figures */}
        <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label={t('Headline figures', '主な数値')}>
          <Tile label={t('Time', '走行時間')} value={fmtDur(s.duration_s)} />
          <Tile label={t('Distance', '走行距離')} value={s.distance_m >= 1000 ? `${(s.distance_m / 1000).toFixed(2)} km` : `${Math.round(s.distance_m)} m`} />
          <Tile label={t('Average speed', '平均速度')} value={`${s.mean_speed_kmh.toFixed(1)}`} unit="km/h" />
          <Tile label={t('Top speed', '最高速度')} value={`${s.max_speed_kmh.toFixed(1)}`} unit="km/h" />
          <Tile label={t('Violations', '違反')} value={String(s.penalties.length)} sub={`${s.penalty_points} ${t('pts', '点')} · ¥${s.penalty_fines_jpy.toLocaleString('ja-JP')}`} warn={s.penalties.length > 0} />
          <Tile label={t('Collisions', '衝突')} value={String(s.collisions)} warn={s.collisions > 0} />
        </section>

        {/* Driving style */}
        <section className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label={t('Driving style', '運転の傾向')}>
          <Meter label={t('Within the speed limit', '制限速度内')} value={report.withinLimitShare} hint={t('share of moving time', '走行時間に占める割合')} />
          <Meter label={t('Smooth driving', 'なめらかな運転')} value={report.smoothShare} hint={t(`|accel.| below ${SMOOTH_LONG} / ${SMOOTH_LAT} m/s²`, `加速度 ${SMOOTH_LONG} / ${SMOOTH_LAT} m/s² 未満`)} />
          <Meter label={t('Signalled turns & lane changes', '合図ありの右左折・車線変更')} value={report.signalShare} hint={`${s.turns + s.lane_changes} ${t('manoeuvres', '回')}`} />
          <Meter label={t('Time stopped', '停止時間')} value={report.stoppedShare} hint={t('signals, stops, waiting', '信号・一時停止・待機')} neutral />
        </section>

        {/* Charts */}
        <section className="mt-4 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <Card>
            <TimeChart
              title={t('Speed', '速度')}
              unit="km/h"
              timeLabel={t('time (s)', '時間 (秒)')}
              t={R.t}
              yMin={0}
              yMax={speedMax}
              hover={hover}
              onHover={setHover}
              markers={report.markers}
              series={[
                { name: t('Speed', '速度'), values: R.speedKmh, color: SERIES.s1, format: (v) => `${v.toFixed(1)} km/h` },
                { name: t('Speed limit', '制限速度'), values: R.limitKmh, color: SERIES.ref, dash: true, format: (v) => `${v} km/h` },
              ]}
            />
            <div className="mt-3">
              <TimeChart
                title={t('Pedals', 'ペダル')}
                unit="%"
                height={150}
                timeLabel={t('time (s)', '時間 (秒)')}
                t={R.t}
                yMin={0}
                yMax={100}
                hover={hover}
                onHover={setHover}
                series={[
                  { name: t('Throttle', 'アクセル'), values: R.throttle.map((v) => v * 100), color: SERIES.s1, format: (v) => `${Math.round(v)}%` },
                  { name: t('Brake', 'ブレーキ'), values: R.brake.map((v) => v * 100), color: SERIES.s2, format: (v) => `${Math.round(v)}%` },
                ]}
              />
            </div>
            <div className="mt-3">
              <TimeChart
                title={t('Acceleration', '加速度')}
                unit="m/s²"
                height={150}
                timeLabel={t('time (s)', '時間 (秒)')}
                t={R.t}
                yMin={-aMax}
                yMax={aMax}
                band={[-SMOOTH_LONG, SMOOTH_LONG]}
                hover={hover}
                onHover={setHover}
                series={[
                  { name: t('Forward / braking', '前後'), values: R.accelLong, color: SERIES.s1, format: (v) => `${v.toFixed(2)} m/s²` },
                  { name: t('Sideways (cornering)', '左右（旋回）'), values: R.accelLat, color: SERIES.s2, format: (v) => `${v.toFixed(2)} m/s²` },
                ]}
              />
              <p className="mt-1 text-xs text-muted">{t(`Shaded band: gentle forward / braking (under ${SMOOTH_LONG} m/s²).`, `網掛け：おだやかな加減速（${SMOOTH_LONG} m/s² 未満）`)}</p>
            </div>
          </Card>

          <div className="flex flex-col gap-4">
            <Card>
              <div className="mb-1 text-sm font-semibold">{t('Route', '走行ルート')}</div>
              <RouteMapCanvas engine={engine} report={report} hover={hover} />
              <MapLegend t={t} />
            </Card>
            <Card>
              <SpeedBands report={report} t={t} />
            </Card>
          </div>
        </section>

        {/* Events and counts */}
        <section className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="text-sm font-semibold">
              {t('Events on the route', 'ルート上の出来事')} <span className="font-normal text-muted">({report.markers.length})</span>
            </h2>
            {report.markers.length === 0 ? (
              <p className="mt-2 text-sm text-muted">{t('No violations, collisions or harsh manoeuvres — excellent.', '違反・衝突・急操作はありませんでした。すばらしい運転です。')}</p>
            ) : (
              <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm">
                {report.markers.map((m, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 py-1.5 text-left hover:bg-panel"
                      onMouseEnter={() => setHover(nearestIndex(R.t, m.t))}
                      onFocus={() => setHover(nearestIndex(R.t, m.t))}
                      onMouseLeave={() => setHover(null)}
                    >
                      <MarkerIcon kind={m.kind} />
                      <span className="w-14 shrink-0 font-mono text-xs text-muted">{m.t.toFixed(1)} s</span>
                      <span className="flex-1">{t(m.labelEn, m.labelJa)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <h2 className="mt-5 text-sm font-semibold">
              {t('Japanese rule violations', '交通違反')} — {s.penalty_points} {t('points', '点')}, ¥{s.penalty_fines_jpy.toLocaleString('ja-JP')}
            </h2>
            {s.penalties.length === 0 ? (
              <p className="mt-1 text-sm text-muted">{t('No violations recorded.', '違反はありませんでした。')}</p>
            ) : (
              <table className="mt-1 w-full text-sm">
                <tbody>
                  {s.penalties.map((p, i) => (
                    <tr key={i} className="border-b border-line last:border-0">
                      <td className="py-1 pr-3 font-mono text-xs text-muted">{p.sim_time_s.toFixed(1)} s</td>
                      <td className="py-1">{t(p.rule_en, p.rule_ja)}</td>
                      <td className="py-1 text-right font-mono">
                        {p.points} {t('pt', '点')} · {p.fine_jpy === null ? t('court', '裁判') : `¥${p.fine_jpy.toLocaleString('ja-JP')}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-2 text-xs text-muted">
              {t('Points and fines follow the published schedule for ordinary cars and are for education only.', '点数と反則金は普通車の基準に基づく教育用の参考値です。')}
            </p>
          </Card>
          <Card>
            <h2 className="text-sm font-semibold">{t('All counts', 'すべての記録')}</h2>
            <table data-pdf-counts className="mt-1 w-full text-sm">
              <tbody>
                {counts.map(([k, v]) => (
                  <tr key={k} className="border-b border-line last:border-0">
                    <td className="py-1 text-body">{k}</td>
                    <td className="py-1 text-right font-mono tabular-nums">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">
              {t('Raw observations from this drive, not validated psychological scores.', 'この走行の記録です。心理学的に検証された評価ではありません。')}
            </p>
          </Card>
        </section>

        {/* Export */}
        <section className="mt-4">
          <Card>
            <h2 className="text-sm font-semibold">{t('Download', 'ダウンロード')}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={savePdf} className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
                {busy ? t('Making PDF…', 'PDF を作成中…') : `📄 ${t('PDF report', 'PDF レポート')}`}
              </button>
              <DlButton onClick={() => props.downloads.summaryCsv(report)}>{t('Summary CSV', '集計 CSV')}</DlButton>
              <DlButton onClick={props.downloads.telemetry}>{t('Telemetry CSV', '走行データ CSV')}</DlButton>
              <DlButton onClick={props.downloads.events}>{t('Events CSV', 'イベント CSV')}</DlButton>
              <DlButton onClick={props.downloads.metadata}>{t('Session metadata JSON', 'セッション情報 JSON')}</DlButton>
            </div>
            <h3 className="mt-4 text-sm font-semibold">{t('For research', '研究用')}</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <DlButton onClick={props.downloads.allSessions}>
                {t(`All sessions CSV (${sessionCount} in this browser)`, `全セッション CSV（このブラウザに ${sessionCount} 件）`)}
              </DlButton>
              <DlButton onClick={props.downloads.codebook}>{t('Codebook (column dictionary) CSV', 'コードブック（列の説明）CSV')}</DlButton>
            </div>
            <p className="mt-2 text-xs text-muted">
              {t(
                'Every finished drive adds one row (participant, condition, settings and all summary measures) to the session log, ready for R, SPSS, Excel or Python. Set the participant ID in the garage before each drive. Files are made in your browser; nothing is uploaded.',
                '走行を終えるたびに、セッションログに1行（参加者・条件・設定・全集計値）が追加され、R・SPSS・Excel・Python でそのまま分析できます。走行前にガレージで参加者 ID を設定してください。ファイルはブラウザ内で作成され、どこにも送信されません。',
              )}
            </p>
          </Card>
        </section>
      </div>
    </div>
  );
}

function percentile(v: number[], q: number): number {
  if (!v.length) return 0;
  const a = [...v].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
}

export function nearestIndex(ts: number[], v: number): number {
  let best = 0;
  for (let i = 1; i < ts.length; i++) if (Math.abs(ts[i] - v) < Math.abs(ts[best] - v)) best = i;
  return best;
}

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-line bg-raised p-4 shadow-sm">{children}</div>;
}

function Badge({ tone, children }: { tone: 'good' | 'bad'; children: ReactNode }) {
  return (
    <span data-outcome className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone === 'good' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
      {tone === 'good' ? '✓ ' : '✕ '}
      {children}
    </span>
  );
}

function Tile({ label, value, unit, sub, warn }: { label: string; value: string; unit?: string; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-raised px-4 py-3 shadow-sm">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span className={`font-mono text-2xl font-semibold tabular-nums ${warn ? 'text-red-700' : ''}`}>{value}</span>
        {unit && <span className="text-xs text-muted">{unit}</span>}
      </div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

function Meter({ label, value, hint, neutral }: { label: string; value: number | null; hint: string; neutral?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-raised px-4 py-3 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-body">{label}</span>
        <span className="font-mono text-lg font-semibold tabular-nums">{pct(value)}</span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : Math.round(value * 100)}
      >
        {value !== null && (
          <div
            className="h-full rounded-full"
            style={{
              width: `${value * 100}%`,
              background: neutral ? '#9c9c9c' : 'var(--c-accent)',
            }}
          />
        )}
      </div>
      <div className="mt-1 text-xs text-muted">{hint}</div>
    </div>
  );
}

function DlButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded-md border border-line px-3 py-2 text-sm hover:bg-panel">
      {children}
    </button>
  );
}

function MarkerIcon({ kind }: { kind: MarkerKind }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="shrink-0">
      <path d={markerPath(kind, 7, 7, 5)} fill={kind === 'collision' ? 'none' : STATUS[kind]} stroke={STATUS[kind]} strokeWidth={kind === 'collision' ? 2 : 1} />
    </svg>
  );
}

function MapLegend({ t }: { t: T }) {
  return (
    <div className="mt-2 space-y-1.5 text-xs text-body">
      <div className="flex items-center gap-2">
        <span>{t('Speed', '速度')}:</span>
        <span>0</span>
        <span className="flex">
          {SPEED_RAMP.map((c) => (
            <span key={c} className="h-2 w-5" style={{ background: c }} />
          ))}
        </span>
        <span>60+ km/h</span>
        <span className="ml-2">● S {t('start', 'スタート')} · ● G {t('finish', 'ゴール')}</span>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {(['violation', 'collision', 'harsh', 'near_miss'] as const).map((k) => (
          <span key={k} className="flex items-center gap-1">
            <MarkerIcon kind={k} /> {markerName(t, k)}
          </span>
        ))}
      </div>
    </div>
  );
}

function RouteMapCanvas({ engine, report, hover }: { engine: SimulationEngine; report: SessionReport; hover: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 400, h: 300 });
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      setSize({ w, h: Math.round(Math.min(420, Math.max(240, w * 0.72))) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = size.w * dpr;
    c.height = size.h * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawRouteMap(g, engine, report, size.w, size.h, hover);
  }, [engine, report, hover, size]);
  return (
    <div>
      <canvas ref={ref} style={{ width: size.w, height: size.h }} className="block rounded-md" role="img" aria-label="Route map" />
    </div>
  );
}

function SpeedBands({ report, t }: { report: SessionReport; t: T }) {
  const total = report.bands.reduce((a, b) => a + b.seconds, 0) || 1;
  const max = Math.max(...report.bands.map((b) => b.seconds), 1);
  const [hi, setHi] = useState<number | null>(null);
  return (
    <figure>
      <figcaption className="text-sm font-semibold">{t('Time at each speed', '速度帯ごとの時間')}</figcaption>
      <svg data-pdf-chart="bands" viewBox={`0 0 560 ${report.bands.length * 26 + 6}`} width="100%" className="mt-2 block" role="img" aria-label={t('Time at each speed', '速度帯ごとの時間')} fontFamily={FONT}>
        {report.bands.map((b, i) => {
          const y = i * 26 + 3;
          const w = (b.seconds / max) * 330;
          return (
            <g key={b.label} onPointerEnter={() => setHi(i)} onPointerLeave={() => setHi(null)}>
              <rect x="0" y={y - 2} width="560" height="24" fill={hi === i ? '#f3f5f7' : 'transparent'} />
              <text x="92" y={y + 14} textAnchor="end" fontSize="12" fill="#666666">
                {b.label} km/h
              </text>
              {b.seconds > 0 && <rect x="100" y={y + 3} width={Math.max(3, w)} height="14" rx="3" fill={SERIES.s1} />}
              <text x={100 + Math.max(3, w) + 6} y={y + 14} fontSize="12" fill="#191919">
                {b.seconds >= 60 ? fmtDur(b.seconds) : `${b.seconds.toFixed(0)} s`} · {Math.round((b.seconds / total) * 100)}%
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
