import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { VEHICLE_MODELS, VEHICLES_BY_ID } from '../../simulation/vehicles/catalog';
import { MISSIONS, type MissionDef } from '../../simulation/missions/missions';
import type { Density, EnvironmentConfig } from '../../simulation/scenarios/types';
import { useSettings, type Quality } from '../../stores/settingsStore';
import { CarPreview } from './CarPreview';
import { controls } from './Overlays';
import { useLang, useT, type T } from '../../i18n';
import { LanguageSwitch } from '../../i18n/LanguageSwitch';
import { WheelSetup } from './WheelSetup';
import { MAP_LIST } from '../../simulation/maps/registry';
import { LESSONS } from '../../simulation/lessons/lessons';
import { DRIVING_SCHOOL_MAP } from '../../simulation/maps/drivingSchool';
import { SoundPanel } from './SoundPanel';

export interface DriveSetup {
  mapId: string;
  /** 'free', 'mission:<id>' (town) or 'lesson:<id>' (driving school). */
  mode: string;
  vehicleId: string;
  color: string;
  traffic: Density;
  pedestrians: Density;
  environment: EnvironmentConfig;
  penaltyFeedback: boolean;
}

type Tab = 'mode' | 'car' | 'conditions' | 'sound' | 'controls';

const timeLabel = (t: T) => ({ day: t('Day', '昼'), dusk: t('Dusk', '夕方'), night: t('Night', '夜') }) as const;
const weatherLabel = (t: T) => ({ clear: t('Clear', '晴れ'), rain: t('Rain', '雨'), fog: t('Fog', '霧') }) as const;
const densityLabel = (t: T): Record<Density, string> => ({ none: t('None', 'なし'), low: t('Low', '少ない'), medium: t('Medium', 'ふつう'), high: t('High', '多い') });
const DRIVE_JA: Record<string, string> = { 'Front-wheel drive': '前輪駆動 (FF)', 'Rear-wheel drive': '後輪駆動 (FR)', 'All-wheel drive': '四輪駆動 (4WD)' };
const SPEC_LABEL = (t: T): Record<string, string> => ({ engine: t('Engine', 'エンジン'), power: t('Power', '出力'), drive: t('Drive', '駆動'), mass: t('Mass', '車両重量'), size: t('Size', 'サイズ') });

function Chip<T extends string>(props: { value: T; current: T; label: string; onPick: (v: T) => void; disabled?: boolean }) {
  const on = props.value === props.current;
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={() => props.onPick(props.value)}
      className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
        on ? 'border-sky-400 bg-sky-400/15 text-sky-100' : 'border-white/15 text-slate-300 hover:border-white/35 hover:text-white'
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {props.label}
    </button>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-5">
      <div className="mb-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">{label}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function MissionCard({ m, selected, onPick }: { m: MissionDef; selected: boolean; onPick: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onPick}
      className={`w-full rounded-xl border p-4 text-left transition ${
        selected ? 'border-sky-400 bg-sky-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold text-white">{t(m.title, m.titleJa)}</span>
      </div>
      <p className="mt-1 text-sm leading-5 text-slate-300">{t(m.brief, m.briefJa)}</p>
      <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-400">
        <span className="rounded bg-white/5 px-2 py-0.5">⏱ {t('timed from your start', 'スタートから計測')}</span>
        <span className="rounded bg-white/5 px-2 py-0.5">{timeLabel(t)[m.environment.timeOfDay]}</span>
        <span className="rounded bg-white/5 px-2 py-0.5">{weatherLabel(t)[m.environment.weather]}</span>
        <span className="rounded bg-white/5 px-2 py-0.5">{t('Traffic', '交通量')} {densityLabel(t)[m.traffic]}</span>
      </div>
    </button>
  );
}

export function GarageMenu({ setup, onSetup, onStart, onManual }: { setup: DriveSetup; onSetup: (s: DriveSetup) => void; onStart: () => void; onManual: () => void }) {
  const [tab, setTab] = useState<Tab>('mode');
  const quality = useSettings((s) => s.quality);
  const setQuality = useSettings((s) => s.setQuality);
  const model = VEHICLES_BY_ID[setup.vehicleId];
  const school = setup.mapId === DRIVING_SCHOOL_MAP.id;
  const mission = setup.mode.startsWith('mission:') ? (MISSIONS.find((m) => `mission:${m.id}` === setup.mode) ?? null) : null;
  const lesson = setup.mode.startsWith('lesson:') ? (LESSONS.find((l) => `lesson:${l.id}` === setup.mode) ?? null) : null;
  const voice = useSettings((s) => s.voice);
  const setVoice = useSettings((s) => s.setVoice);
  const set = (patch: Partial<DriveSetup>) => onSetup({ ...setup, ...patch });
  const t = useT();
  const lang = useLang();
  const TIME_LABEL = timeLabel(t);
  const WEATHER_LABEL = weatherLabel(t);
  const DENSITY_LABEL = densityLabel(t);
  const mapName = (m: { name: string; nameJa: string }) => (lang === 'ja' ? m.nameJa : m.name);

  return (
    <div className="fixed inset-0 z-30 flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,#16233d,#070b14_70%)] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 px-8 pt-6">
        <Link to="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/20 text-xl font-bold text-sky-200 ring-1 ring-sky-400/40">道</span>
          <div>
            <div className="text-sm font-semibold tracking-[0.25em]">MICHI</div>
            <div className="text-xs text-slate-400">{t('Garage & drive setup', 'ガレージ・運転の準備')}</div>
          </div>
        </Link>
        <div className="flex items-center gap-2 rounded-full bg-white/5 p-1 ring-1 ring-white/10" role="radiogroup" aria-label={t('Map', 'マップ')}>
          {MAP_LIST.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={setup.mapId === m.id}
              onClick={() => setup.mapId !== m.id && set({ mapId: m.id, mode: 'free' })}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition ${setup.mapId === m.id ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'}`}
            >
              {m.id === DRIVING_SCHOOL_MAP.id ? `🏫 ${t('Driving school', '教習所')}` : `🏙 ${t('Town', '市街地')}`}
            </button>
          ))}
        </div>
        <button type="button" onClick={onManual} className="rounded-full px-4 py-1.5 text-sm whitespace-nowrap text-slate-200 ring-1 ring-white/15 hover:bg-white/10">
          📖 {t('Rules manual', '交通ルール手帳')}
        </button>
        <LanguageSwitch />
        <nav className="flex gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
          {(
            [
              ['mode', t('Drive mode', '走行モード')],
              ['car', t('Car', '車')],
              ['conditions', t('Conditions', '条件')],
              ['sound', t('Sound', '音')],
              ['controls', t('Controls', '操作')],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-full px-4 py-1.5 text-sm whitespace-nowrap transition ${tab === k ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto px-8 py-6 lg:grid-cols-[440px_1fr] lg:overflow-hidden">
        <section className="rounded-2xl lg:min-h-0 lg:overflow-y-auto border border-white/10 bg-white/[0.04] p-6 backdrop-blur">
          {tab === 'mode' && (
            <>
              <h2 className="mb-3 text-lg font-semibold">1 · {t('Choose the map', 'マップを選ぶ')}</h2>
              <div className="mb-6 grid grid-cols-2 gap-3">
                {MAP_LIST.map((m) => {
                  const isSchool = m.id === DRIVING_SCHOOL_MAP.id;
                  const on = setup.mapId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => !on && set({ mapId: m.id, mode: 'free' })}
                      aria-pressed={on}
                      className={`overflow-hidden rounded-xl border text-left transition ${on ? 'border-sky-400 ring-2 ring-sky-400/40' : 'border-white/10 hover:border-white/30'}`}
                    >
                      <div className={`flex h-20 items-center justify-center text-4xl ${isSchool ? 'bg-gradient-to-br from-emerald-700/60 to-sky-800/60' : 'bg-gradient-to-br from-indigo-800/60 to-rose-800/50'}`}>
                        {isSchool ? '🏫' : '🏙'}
                      </div>
                      <div className="p-3">
                        <div className="font-semibold">{mapName(m)}</div>
                        <p className="mt-1 text-xs leading-4 text-slate-300">
                          {isSchool
                            ? t('Course with signals, training cars and optional pedestrians. Lessons, no police.', '信号・教習車・歩行者（選択可）のあるコース。教習あり、警察なし。')
                            : t('Traffic, pedestrians, missions, police.', '交通・歩行者・ミッション・警察。')}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <h2 className="mb-3 text-lg font-semibold">2 · {t('Choose what to do', 'やることを選ぶ')}</h2>
              <button
                type="button"
                onClick={() => set({ mode: 'free' })}
                className={`mb-3 w-full rounded-xl border p-4 text-left transition ${
                  setup.mode === 'free' ? 'border-sky-400 bg-sky-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                }`}
              >
                <div className="font-semibold">{school ? t('Free practice', '自由練習') : t('Free drive', '自由走行')}</div>
                <p className="mt-1 text-sm text-slate-300">
                  {school
                    ? t('Practise anywhere on the course at your own pace. Switch pedestrians and other student cars on or off below.', 'コースを自分のペースで練習できます。歩行者と他の教習車は下でオン / オフできます。')
                    : t('Explore Sakuragaoka at your own pace. Pick any destination on the map and change time and weather with T / Y.', '桜ヶ丘を自由に走れます。地図で目的地を選べます。T / Y で時間帯と天気を変更。')}
                </p>
              </button>
              {school ? (
                <>
                  <div className="mb-3 space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
                    {(
                      [
                        ['pedestrians', `🚶 ${t('Pedestrians on the course', 'コース内の歩行者')}`, t('Walk the pavements and use the crossings', '歩道を歩き、横断歩道を渡ります')],
                        ['traffic', `🚗 ${t('Other student cars', '他の教習車')}`, t('Training cars with roof signs drive the course', '屋根に「教習車」の表示がある車が走ります')],
                      ] as const
                    ).map(([k, label, hint]) => {
                      const on = setup[k] !== 'none';
                      return (
                        <label key={k} className="flex cursor-pointer items-center gap-3">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={on}
                            aria-label={label}
                            onClick={() => set({ [k]: on ? 'none' : 'low' } as Partial<DriveSetup>)}
                            className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-sky-500' : 'bg-slate-400/60'}`}
                          >
                            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
                          </button>
                          <span>
                            {label} <span className="block text-xs text-slate-400">{hint}</span>
                          </span>
                        </label>
                      );
                    })}
                    <p className="text-xs text-slate-500">{t('More or fewer: Conditions tab.', '量の調整は「条件」タブで。')}</p>
                  </div>
                  <div className="mt-5 mb-2">
                    <div className="mb-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">{t('Lessons with instructor', '教官との教習')}</div>
                    <span className="flex flex-wrap items-center gap-1 text-xs">
                      <span className="mr-1 text-slate-400">{t('Instructor voice', '教官の声')}</span>
                      {(['ja', 'en', 'off'] as const).map((v) => (
                        <Chip key={v} value={v} current={voice} label={v === 'ja' ? '🔊 日本語' : v === 'en' ? '🔊 English' : `🔇 ${t('Off', 'オフ')}`} onPick={setVoice} />
                      ))}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {LESSONS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => set({ mode: `lesson:${l.id}` })}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          setup.mode === `lesson:${l.id}` ? 'border-sky-400 bg-sky-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold">
                            {t(l.title, l.titleJa)}
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">{lang === 'ja' ? l.stage : l.stage === '第1段階' ? 'Stage 1' : l.stage === '第2段階' ? 'Stage 2' : 'Test'}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-300">{t(l.summary, l.summaryJa)}</p>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-5 mb-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">{t('Missions', 'ミッション')}</div>
                  <div className="space-y-3">
                    {MISSIONS.map((m) => (
                      <MissionCard key={m.id} m={m} selected={setup.mode === `mission:${m.id}`} onPick={() => set({ mode: `mission:${m.id}` })} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {tab === 'car' && (
            <>
              <h2 className="mb-4 text-lg font-semibold">{t('Choose your car', '車を選ぶ')}</h2>
              <div className="space-y-2">
                {VEHICLE_MODELS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => set({ vehicleId: m.id, color: m.colors[0].hex })}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                      setup.vehicleId === m.id ? 'border-sky-400 bg-sky-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                    }`}
                  >
                    <div>
                      <div className="font-semibold">
                        {mapName(m)}
                      </div>
                      <div className="text-sm text-slate-400">{t(m.category, m.categoryJa)}</div>
                    </div>
                    <div className="text-right text-xs text-slate-400">
                      {m.specs.power}
                      <br />
                      {lang === 'ja' ? (DRIVE_JA[m.specs.drive] ?? m.specs.drive) : m.specs.drive.replace(' drive', '')}
                    </div>
                  </button>
                ))}
              </div>
              <div className="mt-6 mb-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">{t('Colour', 'ボディカラー')}</div>
              <div className="flex flex-wrap gap-3">
                {model.colors.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    onClick={() => set({ color: c.hex })}
                    className={`h-9 w-9 rounded-full ring-2 transition ${setup.color === c.hex ? 'ring-sky-400 ring-offset-2 ring-offset-slate-900' : 'ring-white/20'}`}
                    style={{ background: c.hex }}
                  />
                ))}
              </div>
            </>
          )}
          {tab === 'conditions' && (
            <>
              <h2 className="mb-1 text-lg font-semibold">{t('Conditions', '条件')}</h2>
              {mission && <p className="mb-4 text-sm text-amber-300">{t(`Set by the mission “${mission.title}”.`, `ミッション「${mission.titleJa}」で決まっています。`)}</p>}
              {!mission && <p className="mb-4 text-sm text-slate-400">{t('You can also change time (T) and weather (Y) while driving.', '運転中も T（時間帯）と Y（天気）で変更できます。')}</p>}
              <Row label={t('Time of day', '時間帯')}>
                {(['day', 'dusk', 'night'] as const).map((d) => (
                  <Chip key={d} value={d} current={mission?.environment.timeOfDay ?? setup.environment.timeOfDay} label={TIME_LABEL[d]} disabled={!!mission} onPick={(timeOfDay) => set({ environment: { ...setup.environment, timeOfDay } })} />
                ))}
              </Row>
              <Row label={t('Weather', '天気')}>
                {(['clear', 'rain', 'fog'] as const).map((w) => (
                  <Chip key={w} value={w} current={mission?.environment.weather ?? setup.environment.weather} label={WEATHER_LABEL[w]} disabled={!!mission} onPick={(weather) => set({ environment: { ...setup.environment, weather } })} />
                ))}
              </Row>
              <Row label={t('Traffic', '交通量')}>
                {(['none', 'low', 'medium', 'high'] as const).map((d) => (
                  <Chip key={d} value={d} current={mission?.traffic ?? setup.traffic} label={DENSITY_LABEL[d]} disabled={!!mission} onPick={(traffic) => set({ traffic })} />
                ))}
              </Row>
              <Row label={t('Pedestrians', '歩行者')}>
                {(['none', 'low', 'medium', 'high'] as const).map((d) => (
                  <Chip key={d} value={d} current={mission?.pedestrians ?? setup.pedestrians} label={DENSITY_LABEL[d]} disabled={!!mission} onPick={(pedestrians) => set({ pedestrians })} />
                ))}
              </Row>
              <Row label={t('Penalty notices', '違反の通知')}>
                <Chip value="on" current={setup.penaltyFeedback ? 'on' : 'off'} label={t('Show', '表示')} onPick={() => set({ penaltyFeedback: true })} />
                <Chip value="off" current={setup.penaltyFeedback ? 'on' : 'off'} label={t('Hide', '非表示')} onPick={() => set({ penaltyFeedback: false })} />
              </Row>
              <Row label={t('Graphics quality', '画質')}>
                {(['low', 'medium', 'high'] as Quality[]).map((q) => (
                  <Chip key={q} value={q} current={quality} label={{ low: t('Low', '低'), medium: t('Medium', '中'), high: t('High', '高') }[q]} onPick={setQuality} />
                ))}
              </Row>
            </>
          )}
          {tab === 'sound' && (
            <>
              <h2 className="mb-3 text-lg font-semibold">{t('Sound', '音')}</h2>
              <SoundPanel dark />
            </>
          )}
          {tab === 'controls' && (
            <>
              <WheelSetup />
              <div className="mt-6">
                <KeyGrid />
              </div>
            </>
          )}
        </section>

        <section className="relative min-h-[460px] overflow-hidden rounded-2xl border border-white/10">
          <CarPreview model={model} color={setup.color} />
          <div className="pointer-events-none absolute top-5 left-6">
            <div className="text-xs tracking-widest text-sky-300 uppercase">{t(model.category, model.categoryJa)}</div>
            <div className="text-3xl font-semibold">{mapName(model)}</div>
            <p className="mt-1 max-w-md text-sm text-slate-300">{t(model.description, model.descriptionJa)}</p>
          </div>
          <div className="pointer-events-none absolute right-6 bottom-24 left-6 hidden grid-cols-5 gap-3 text-center xl:grid">
            {Object.entries(model.specs).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-black/40 px-2 py-2 ring-1 ring-white/10 backdrop-blur">
                <div className="text-[10px] tracking-widest text-slate-400 uppercase">{SPEC_LABEL(t)[k] ?? k}</div>
                <div className="text-sm font-medium">{lang === 'ja' ? (DRIVE_JA[v] ?? v.replace('petrol', 'ガソリン').replace('turbo', 'ターボ').replace('hybrid', 'ハイブリッド')) : v}</div>
              </div>
            ))}
          </div>
          <div className="absolute right-6 bottom-6 left-6 flex items-center justify-between gap-4">
            <div className="text-sm text-slate-300">
              {lesson ? (
                <>
                  {t('Lesson', '教習')}: <span className="font-semibold text-white">{t(lesson.title, lesson.titleJa)}</span> · {t('instructor beside you', '教官が助手席に乗ります')}
                </>
              ) : mission ? (
                <>
                  {t('Mission', 'ミッション')}: <span className="font-semibold text-white">{t(mission.title, mission.titleJa)}</span> · {t('random start, deadline set from your route', 'スタート地点はランダム、制限時間はルートから決定')}
                </>
              ) : (
                `${school ? t('Free practice on the course', 'コースで自由練習') : t('Free drive', '自由走行')} · ${t('you start somewhere new every time', '毎回ちがう場所からスタート')}`
              )}
            </div>
            <button
              type="button"
              autoFocus
              onClick={onStart}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-3.5 text-base font-semibold shadow-lg shadow-sky-900/40 transition hover:brightness-110"
            >
              {lesson ? t('Start lesson ▶', '教習を開始 ▶') : mission ? t('Start mission ▶', 'ミッション開始 ▶') : t('Start driving ▶', '運転をはじめる ▶')}
            </button>
          </div>
        </section>
      </div>
      <p className="px-8 pb-4 text-xs text-slate-500">
        {t('All cars are original designs. Driving data stays in this browser tab until you download it.', '車はすべてオリジナルデザインです。走行データはダウンロードするまでこのタブ内にのみ保存されます。')}
      </p>
    </div>
  );
}

export function KeyGrid() {
  const t = useT();
  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold">{t('Keyboard', 'キーボード')}</h2>
      <div className="grid grid-cols-1 gap-2">
        {controls(t).map(([k, v]) => (
          <div key={k} className="flex items-center gap-3">
            <div className="flex min-w-[118px] flex-wrap gap-1">
              {k.split(/\s*\/\s*|\s{2,}/).map((key) => (
                <kbd key={key} className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-xs shadow-[0_2px_0_rgba(255,255,255,0.12)]">
                  {key}
                </kbd>
              ))}
            </div>
            <span className="text-sm text-slate-300">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
