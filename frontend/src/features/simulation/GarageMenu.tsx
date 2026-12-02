import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { VEHICLE_MODELS, VEHICLES_BY_ID } from '../../simulation/vehicles/catalog';
import { MISSIONS, type MissionDef } from '../../simulation/missions/missions';
import type { Density, EnvironmentConfig } from '../../simulation/scenarios/types';
import { useSettings, type Quality } from '../../stores/settingsStore';
import { CarPreview } from './CarPreview';
import { CONTROLS } from './Overlays';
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

const TIME_LABEL = { day: 'Day 昼', dusk: 'Dusk 夕方', night: 'Night 夜' } as const;
const WEATHER_LABEL = { clear: 'Clear 晴れ', rain: 'Rain 雨', fog: 'Fog 霧' } as const;
const DENSITY_LABEL: Record<Density, string> = { none: 'None', low: 'Low', medium: 'Medium', high: 'High' };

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
  return (
    <button
      type="button"
      onClick={onPick}
      className={`w-full rounded-xl border p-4 text-left transition ${
        selected ? 'border-sky-400 bg-sky-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold text-white">{m.title}</span>
        <span className="text-sm text-slate-400">{m.titleJa}</span>
      </div>
      <p className="mt-1 text-sm leading-5 text-slate-300">{m.brief}</p>
      <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-400">
        <span className="rounded bg-white/5 px-2 py-0.5">⏱ timed from your start</span>
        <span className="rounded bg-white/5 px-2 py-0.5">{TIME_LABEL[m.environment.timeOfDay]}</span>
        <span className="rounded bg-white/5 px-2 py-0.5">{WEATHER_LABEL[m.environment.weather]}</span>
        <span className="rounded bg-white/5 px-2 py-0.5">Traffic {DENSITY_LABEL[m.traffic]}</span>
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

  return (
    <div className="fixed inset-0 z-30 flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,#16233d,#070b14_70%)] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 px-8 pt-6">
        <Link to="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/20 text-xl font-bold text-sky-200 ring-1 ring-sky-400/40">道</span>
          <div>
            <div className="text-sm font-semibold tracking-[0.25em]">MICHI</div>
            <div className="text-xs text-slate-400">Garage & drive setup</div>
          </div>
        </Link>
        <div className="flex items-center gap-2 rounded-full bg-white/5 p-1 ring-1 ring-white/10" role="radiogroup" aria-label="Map">
          {MAP_LIST.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={setup.mapId === m.id}
              onClick={() => setup.mapId !== m.id && set({ mapId: m.id, mode: 'free' })}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition ${setup.mapId === m.id ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'}`}
            >
              {m.id === DRIVING_SCHOOL_MAP.id ? '🏫 教習所 Driving school' : '🏙 市街地 Town'}
            </button>
          ))}
        </div>
        <button type="button" onClick={onManual} className="rounded-full px-4 py-1.5 text-sm whitespace-nowrap text-slate-200 ring-1 ring-white/15 hover:bg-white/10">
          📖 Rules manual
        </button>
        <nav className="flex gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
          {(
            [
              ['mode', 'Drive mode'],
              ['car', 'Car'],
              ['conditions', 'Conditions'],
              ['sound', 'Sound'],
              ['controls', 'Controls'],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-1.5 text-sm whitespace-nowrap transition ${tab === t ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'}`}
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
              <h2 className="mb-3 text-lg font-semibold">1 · Choose the map</h2>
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
                        <div className="font-semibold">{m.nameJa}</div>
                        <div className="text-xs text-slate-400">{m.name}</div>
                        <p className="mt-1 text-xs leading-4 text-slate-300">{isSchool ? 'Course with signals, 教習車 and optional pedestrians. Lessons, no police.' : 'Traffic, pedestrians, missions, police.'}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <h2 className="mb-3 text-lg font-semibold">2 · Choose what to do</h2>
              <button
                type="button"
                onClick={() => set({ mode: 'free' })}
                className={`mb-3 w-full rounded-xl border p-4 text-left transition ${
                  setup.mode === 'free' ? 'border-sky-400 bg-sky-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                }`}
              >
                <div className="font-semibold">{school ? '自由練習 Free practice' : '自由走行 Free drive'}</div>
                <p className="mt-1 text-sm text-slate-300">
                  {school
                    ? 'Practise anywhere on the course at your own pace. Switch pedestrians and other student cars on or off below.'
                    : 'Explore Sakuragaoka at your own pace. Pick any destination on the map and change time and weather with T / Y.'}
                </p>
              </button>
              {school ? (
                <>
                  <div className="mb-3 space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
                    {(
                      [
                        ['pedestrians', '🚶 Pedestrians on the course', '歩行者 — walk the pavements and use the crossings'],
                        ['traffic', '🚗 Other student cars (教習車)', 'Training cars with roof signs drive the course'],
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
                    <p className="text-xs text-slate-500">More or fewer: Conditions tab.</p>
                  </div>
                  <div className="mt-5 mb-2">
                    <div className="mb-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">教習 Lessons with instructor</div>
                    <span className="flex flex-wrap items-center gap-1 text-xs">
                      <span className="mr-1 text-slate-400">Instructor voice</span>
                      {(['ja', 'en', 'off'] as const).map((v) => (
                        <Chip key={v} value={v} current={voice} label={v === 'ja' ? '🔊 日本語' : v === 'en' ? '🔊 English' : '🔇 Off'} onPick={setVoice} />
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
                            {l.titleJa} <span className="font-normal text-slate-400">· {l.title}</span>
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">{l.stage}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-300">{l.summary}</p>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-5 mb-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">Missions ミッション</div>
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
              <h2 className="mb-4 text-lg font-semibold">Choose your car</h2>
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
                        {m.name} <span className="ml-1 text-sm font-normal text-slate-400">{m.nameJa}</span>
                      </div>
                      <div className="text-sm text-slate-400">{m.category}</div>
                    </div>
                    <div className="text-right text-xs text-slate-400">
                      {m.specs.power}
                      <br />
                      {m.specs.drive.replace(' drive', '')}
                    </div>
                  </button>
                ))}
              </div>
              <div className="mt-6 mb-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">Colour</div>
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
              <h2 className="mb-1 text-lg font-semibold">Conditions</h2>
              {mission && <p className="mb-4 text-sm text-amber-300">Set by the mission “{mission.title}”.</p>}
              {!mission && <p className="mb-4 text-sm text-slate-400">You can also change time (T) and weather (Y) while driving.</p>}
              <Row label="Time of day">
                {(['day', 'dusk', 'night'] as const).map((t) => (
                  <Chip key={t} value={t} current={mission?.environment.timeOfDay ?? setup.environment.timeOfDay} label={TIME_LABEL[t]} disabled={!!mission} onPick={(timeOfDay) => set({ environment: { ...setup.environment, timeOfDay } })} />
                ))}
              </Row>
              <Row label="Weather">
                {(['clear', 'rain', 'fog'] as const).map((w) => (
                  <Chip key={w} value={w} current={mission?.environment.weather ?? setup.environment.weather} label={WEATHER_LABEL[w]} disabled={!!mission} onPick={(weather) => set({ environment: { ...setup.environment, weather } })} />
                ))}
              </Row>
              <Row label="Traffic">
                {(['none', 'low', 'medium', 'high'] as const).map((d) => (
                  <Chip key={d} value={d} current={mission?.traffic ?? setup.traffic} label={DENSITY_LABEL[d]} disabled={!!mission} onPick={(traffic) => set({ traffic })} />
                ))}
              </Row>
              <Row label="Pedestrians">
                {(['none', 'low', 'medium', 'high'] as const).map((d) => (
                  <Chip key={d} value={d} current={mission?.pedestrians ?? setup.pedestrians} label={DENSITY_LABEL[d]} disabled={!!mission} onPick={(pedestrians) => set({ pedestrians })} />
                ))}
              </Row>
              <Row label="Penalty notices">
                <Chip value="on" current={setup.penaltyFeedback ? 'on' : 'off'} label="Show" onPick={() => set({ penaltyFeedback: true })} />
                <Chip value="off" current={setup.penaltyFeedback ? 'on' : 'off'} label="Hide" onPick={() => set({ penaltyFeedback: false })} />
              </Row>
              <Row label="Graphics quality">
                {(['low', 'medium', 'high'] as Quality[]).map((q) => (
                  <Chip key={q} value={q} current={quality} label={q[0].toUpperCase() + q.slice(1)} onPick={setQuality} />
                ))}
              </Row>
            </>
          )}
          {tab === 'sound' && (
            <>
              <h2 className="mb-3 text-lg font-semibold">Sound 音</h2>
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
            <div className="text-xs tracking-widest text-sky-300 uppercase">{model.category}</div>
            <div className="text-3xl font-semibold">
              {model.name} <span className="text-xl font-normal text-slate-400">{model.nameJa}</span>
            </div>
            <p className="mt-1 max-w-md text-sm text-slate-300">{model.description}</p>
          </div>
          <div className="pointer-events-none absolute right-6 bottom-24 left-6 hidden grid-cols-5 gap-3 text-center xl:grid">
            {Object.entries(model.specs).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-black/40 px-2 py-2 ring-1 ring-white/10 backdrop-blur">
                <div className="text-[10px] tracking-widest text-slate-400 uppercase">{k}</div>
                <div className="text-sm font-medium">{v}</div>
              </div>
            ))}
          </div>
          <div className="absolute right-6 bottom-6 left-6 flex items-center justify-between gap-4">
            <div className="text-sm text-slate-300">
              {lesson ? (
                <>
                  Lesson: <span className="font-semibold text-white">{lesson.titleJa} · {lesson.title}</span> · instructor beside you
                </>
              ) : mission ? (
                <>
                  Mission: <span className="font-semibold text-white">{mission.title}</span> · random start, deadline set from your route
                </>
              ) : (
                `${school ? 'Free practice on the course' : 'Free drive'} · you start somewhere new every time`
              )}
            </div>
            <button
              type="button"
              autoFocus
              onClick={onStart}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-3.5 text-base font-semibold shadow-lg shadow-sky-900/40 transition hover:brightness-110"
            >
              {lesson ? 'Start lesson ▶' : mission ? 'Start mission ▶' : 'Start driving ▶'}
            </button>
          </div>
        </section>
      </div>
      <p className="px-8 pb-4 text-xs text-slate-500">
        All cars are original designs. Driving data stays in this browser tab until you download it.
      </p>
    </div>
  );
}

export function KeyGrid() {
  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold">Keyboard</h2>
      <div className="grid grid-cols-1 gap-2">
        {CONTROLS.map(([k, v]) => (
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
