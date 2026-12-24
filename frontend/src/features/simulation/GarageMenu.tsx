import { VoicePicker } from './VoicePicker';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { VEHICLE_MODELS, VEHICLES_BY_ID, type VehicleModel } from '../../simulation/vehicles/catalog';
import { silhouettePath } from '../../simulation/vehicles/carModel';
import type { SituationLevel } from '../../simulation/situations/SituationSystem';
import { missionsForMap, type MissionDef } from '../../simulation/missions/missions';
import { loadMissionRecords } from './missionRecords';
import { isDaylight, envDarkness, envIntensity, envStreetLights, type Density, type EnvironmentConfig } from '../../simulation/scenarios/types';
import { useSettings, type Quality } from '../../stores/settingsStore';
import { CarPreview } from './CarPreview';
import { kindOf } from '../../simulation/vehicles/catalog';

type VehicleCat = 'car' | 'motorbike' | 'bicycle';
const catOf = (m: VehicleModel): VehicleCat => (kindOf(m) === 'bicycle' ? 'bicycle' : kindOf(m) === 'car' ? 'car' : 'motorbike');
const VEHICLE_CATS: [VehicleCat, IconName, string, string][] = [
  ['car', 'car', 'Cars', '自動車'],
  ['motorbike', 'motorbike', 'Motorbikes', 'バイク'],
  ['bicycle', 'bicycle', 'Bicycles', '自転車'],
];
import { useCarThumbnail } from './carThumbnails';
import { useResearch } from '../../simulation/telemetry/research';
import { controls, levelLabel, lightsLabel } from './Overlays';
import { useLang, useT, type T } from '../../i18n';
import { fullscreenSupported, toggleFullscreen, useFullscreen } from '../../utils/fullscreen';
import { LanguageSwitch } from '../../i18n/LanguageSwitch';
import { Icon, type IconName } from '../../components/Icon';
import { Logo } from '../../components/SiteNav';
import { ThemeToggle } from '../../components/ThemeToggle';
import { WheelSetup } from './WheelSetup';
import { MAP_LIST } from '../../simulation/maps/registry';
import { LearnerReport } from './LearnerReport';
import { COURSE, isOpen, loadPassed } from './lessonProgress';
import { LESSONS, type LessonDef } from '../../simulation/lessons/lessons';
import { RANK_COLOUR, loadChallengeRecords } from './challengeRecords';
import { DRIVING_SCHOOL_MAP } from '../../simulation/maps/drivingSchool';
import { SoundPanel } from './SoundPanel';
import { Credit, SHOW_CREDIT } from '../../components/Credit';

export interface DriveSetup {
  mapId: string;
  /** 'free', 'random' (surprise mission), 'mission:<id>' (town) or 'lesson:<id>' (driving school). */
  mode: string;
  vehicleId: string;
  /** Gearbox: automatic (AT, default) or manual (MT). */
  transmission?: 'AT' | 'MT';
  color: string;
  traffic: Density;
  pedestrians: Density;
  environment: EnvironmentConfig;
  penaltyFeedback: boolean;
  /** Roadworks, animals, ambulances…: none, some (default) or many. */
  situations?: SituationLevel;
}

type Step = 'map' | 'mode' | 'car' | 'conditions' | 'ready';
const STEPS: Step[] = ['map', 'mode', 'car', 'conditions', 'ready'];
const SEEN_KEY = 'michi.garage.seen';

const timeLabel = (t: T) =>
  ({
    morning: t('Morning', '朝'),
    day: t('Day', '昼'),
    afternoon: t('Afternoon', '午後'),
    dusk: t('Dusk', '夕方'),
    night: t('Night', '夜'),
  }) as const;
const weatherLabel = (t: T) =>
  ({
    clear: t('Clear', '晴れ'),
    rain: t('Rain', '雨'),
    fog: t('Fog', '霧'),
    snow: t('Snow', '雪'),
  }) as const;

function Slider(props: { label: string; value: number; valueText: string; left: string; right: string; disabled?: boolean; onChange: (v: number) => void }) {
  return (
    <div className="-mt-3 mb-6 max-w-md">
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-muted">{props.label}</span>
        <span className="font-semibold text-accent">
          {props.valueText} · {Math.round(props.value * 100)}%
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(props.value * 100)}
        disabled={props.disabled}
        aria-label={props.label}
        onChange={(e) => props.onChange(Number(e.target.value) / 100)}
        className="w-full accent-accent disabled:opacity-40"
      />
      <div className="flex justify-between text-xs text-muted">
        <span>{props.left}</span>
        <span>{props.right}</span>
      </div>
    </div>
  );
}
const LEVELS = ['low', 'medium', 'high'] as const;

/** On/off switch; when on, a Low / Medium / High slider for how many. */
function DensityControl(props: { t: T; value: Density; label: string; hint: string; icon: IconName; disabled?: boolean; onChange: (d: Density) => void }) {
  const { t, value } = props;
  const on = value !== 'none';
  const idx = Math.max(0, LEVELS.indexOf(value as (typeof LEVELS)[number]));
  const names = densityLabel(t);
  return (
    <div className="mb-4 max-w-md">
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={props.label}
          disabled={props.disabled}
          onClick={() => props.onChange(on ? 'none' : 'medium')}
          className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40 ${on ? 'bg-sign' : 'bg-muted/60'}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
        <Icon name={props.icon} className="h-6 w-6 text-accent" />
        <span className="flex-1">
          {props.label} <span className="block text-sm text-muted">{props.hint}</span>
        </span>
        <span className="text-xs font-semibold text-accent">{on ? names[value] : t('Off', 'なし')}</span>
      </div>
      {on && (
        <div className="mt-2 pl-14">
          <input
            type="range"
            min={0}
            max={2}
            step={1}
            value={idx}
            disabled={props.disabled}
            aria-label={`${props.label}: ${t('how many', '量')}`}
            aria-valuetext={names[value]}
            onChange={(e) => props.onChange(LEVELS[Number(e.target.value)])}
            className="w-full accent-accent disabled:opacity-40"
          />
          <div className="flex justify-between text-xs text-muted">
            {LEVELS.map((l) => (
              <button key={l} type="button" disabled={props.disabled} onClick={() => props.onChange(l)} className={l === value ? 'font-semibold text-accent' : 'hover:text-body'}>
                {names[l]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const densityLabel = (t: T): Record<Density, string> => ({
  none: t('None', 'なし'),
  low: t('Low', '少ない'),
  medium: t('Medium', 'ふつう'),
  high: t('High', '多い'),
});
const DRIVE_JA: Record<string, string> = {
  'Rear wheel, CVT': '後輪・CVT',
  'Chain, rear wheel': 'チェーン・後輪',
  'Rear wheel, 3 speeds': '後輪・3段変速',
  Pedals: 'ペダル',
  'Pedals + 250 W motor': 'ペダル＋250 W モーター',
  '~0.2 kW + assist': '約0.2 kW＋アシスト',
  'Rear wheel, hub motor': '後輪・ハブモーター',
  'Belt, rear wheel': 'ベルト・後輪',
  '1.0 L petrol (4 cyl)': '1.0 L ガソリン（4気筒）',
  '1.3 L petrol (V-twin)': '1.3 L ガソリン（Vツイン）',
  '~0.2 kW (rider)': '約0.2 kW（人力）',
  '0.05 L petrol (1 cyl)': '0.05 L ガソリン（単気筒）',
  '0.25 L petrol (2 cyl)': '0.25 L ガソリン（2気筒）',
  'Front-wheel drive': '前輪駆動 (FF)',
  'Rear-wheel drive': '後輪駆動 (FR)',
  'All-wheel drive': '四輪駆動 (4WD)',
};
const SPEC_LABEL = (t: T): Record<string, string> => ({
  engine: t('Engine', 'エンジン'),
  power: t('Power', '出力'),
  drive: t('Drive', '駆動'),
  mass: t('Mass', '車両重量'),
  size: t('Size', 'サイズ'),
});
const specJa = (v: string) => DRIVE_JA[v] ?? v.replace('petrol', 'ガソリン').replace('turbo', 'ターボ').replace('hybrid', 'ハイブリッド').replace('LPG', 'LPガス');
const isKei = (m: VehicleModel) => kindOf(m) === 'car' && m.params.length < 3.4 && m.params.width < 1.48;
const CHALLENGES = LESSONS.filter((l) => l.challenge && !l.parking);
const PARKING = LESSONS.filter((l) => l.parking).sort((a, b) => a.parking!.level - b.parking!.level);

const TOOL = 'flex items-center gap-2 rounded-full px-2 py-2 sm:px-3 text-[0.95rem] whitespace-nowrap text-body transition-colors hover:bg-panel hover:text-ink';
const card = (on: boolean) =>
  `rounded-xl text-left transition ${on ? 'bg-sign-soft ring-2 ring-accent' : 'bg-panel ring-1 ring-line hover:ring-muted'}`;

function Option<V extends string>(props: { value: V; current: V; icon?: IconName; label: string; onPick: (v: V) => void; disabled?: boolean }) {
  const on = props.value === props.current;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={props.disabled}
      onClick={() => props.onPick(props.value)}
      className={`flex min-w-[88px] flex-col items-center gap-1 rounded-xl border px-4 py-2.5 text-sm transition ${
        on ? 'border-sign bg-sign text-white' : 'border-line bg-raised text-body hover:border-muted hover:text-ink'
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {props.icon && <Icon name={props.icon} className="h-6 w-6" />}
      <span>{props.label}</span>
    </button>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-baseline gap-2">
        <span className="text-sm font-semibold text-ink">{label}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

/** Studio render of the actual 3D car; the side-view drawing stands in while it renders (or without WebGL). */
function CarPhoto({ model, color }: { model: VehicleModel; color: string }) {
  const url = useCarThumbnail(model, color);
  return (
    <div className="relative h-24 w-full overflow-hidden rounded-lg bg-raised">
      {url ? (
        <img src={url} alt="" className="h-full w-full object-contain" draggable={false} />
      ) : (
        <div className="flex h-full items-end px-2 pb-2 opacity-60">
          <Silhouette model={model} color={color} />
        </div>
      )}
    </div>
  );
}

/** Small side-view drawing of a car's body style, in its colour. */
function Silhouette({ model, color }: { model: VehicleModel; color: string }) {
  const s = silhouettePath(model.body);
  return (
    <svg viewBox="0 0 100 42" className="h-12 w-full" aria-hidden>
      <ellipse cx="50" cy="40.5" rx="46" ry="1.6" fill="rgba(0,0,0,0.45)" />
      <path d={s.d} fill={color} stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" strokeLinejoin="round" />
      {s.wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy={40 - s.r} r={s.r} fill="#121417" />
          <circle cx={x} cy={40 - s.r} r={s.r * 0.5} fill="#9aa1a8" />
        </g>
      ))}
      {model.body === 'taxi' && <rect x="44" y={40 - 1.43 * 19 - 3} width="8" height="3" rx="0.8" fill="#f4efe0" />}
    </svg>
  );
}

/** Timed missions for one map, with the reward rules and the player's bests. */
function MissionList({ mapId, current, onPick, bare }: { mapId: string; current: string; /** A mission's id, or null for the surprise mission. */ onPick: (id: string | null) => void; bare?: boolean }) {
  const t = useT();
  const rec = useMemo(() => loadMissionRecords(), []);
  return (
    <div className={bare ? '' : 'mt-5'}>
      {!bare && <div className="mb-2 text-sm font-semibold text-ink">{t('Missions', 'ミッション')}</div>}
      <p className="mb-2 text-xs text-muted">
        {t(
          'Reach the destination before the time runs out. On-time arrival earns points; a clean run (no violations, no collisions) earns a bonus, and each violation costs points.',
          '制限時間内に目的地へ。時間内に到着するとポイント獲得。無違反・無衝突ならボーナス、違反するたびに減点されます。',
        )}
        {rec.completed > 0 && <span className="ml-1 text-warn">{t(`Total earned: ${rec.total} pts.`, `累計: ${rec.total} pt`)}</span>}
      </p>
      <button type="button" onClick={() => onPick(null)} aria-pressed={current === 'random'} data-testid="surprise-card" className={`${card(current === 'random')} mb-3 w-full p-4`}>
        <div className="flex items-center gap-2 text-lg font-bold text-ink"><Icon name="flag" className="h-5 w-5 text-accent" /> {t('Surprise mission', 'おまかせミッション')}</div>
        <p className="mt-1 text-sm leading-5 text-body">
          {t(
            'A new job every time: the destination, start, time of day, weather, traffic and special rule are drawn at random, with plenty of road situations on the way.',
            '毎回ちがう仕事に挑戦。目的地・出発地・時間帯・天気・交通量・特別ルールをランダムに決定。途中でさまざまな状況が起こります。',
          )}
        </p>
        {rec.best.surprise !== undefined && <span className="mt-2 inline-block rounded bg-warn-soft px-2 py-0.5 text-xs text-warn">{t(`best ${rec.best.surprise} pts`, `ベスト ${rec.best.surprise} pt`)}</span>}
      </button>
      <div className="grid gap-3 sm:grid-cols-2">
        {missionsForMap(mapId).map((m) => (
          <MissionCard key={m.id} m={m} best={rec.best[m.id]} selected={current === `mission:${m.id}`} onPick={() => onPick(m.id)} />
        ))}
      </div>
    </div>
  );
}

function MissionCard({ m, selected, onPick, best }: { m: MissionDef; selected: boolean; onPick: () => void; best?: number }) {
  const t = useT();
  return (
    <button type="button" onClick={onPick} aria-pressed={selected} className={`${card(selected)} p-4`}>
      <div className="font-semibold text-ink">{t(m.title, m.titleJa)}</div>
      <p className="mt-1 text-sm leading-5 text-body">{t(m.brief, m.briefJa)}</p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-muted">
        <span className="rounded bg-panel px-2 py-0.5">{timeLabel(t)[m.environment.timeOfDay]}</span>
        <span className="rounded bg-panel px-2 py-0.5">{weatherLabel(t)[m.environment.weather]}</span>
        <span className="rounded bg-panel px-2 py-0.5">
          {t('Traffic', '交通量')} {densityLabel(t)[m.traffic]}
        </span>
        <span className="rounded bg-panel px-2 py-0.5">{t('timed', '時間制限あり')}</span>
        {best !== undefined && <span className="rounded bg-warn-soft px-2 py-0.5 text-warn">{t(`best ${best} pts`, `ベスト ${best} pt`)}</span>}
      </div>
    </button>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [tab, setTab] = useState<'sound' | 'controls' | 'graphics'>('sound');
  const quality = useSettings((s) => s.quality);
  const setQuality = useSettings((s) => s.setQuality);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal aria-label={t('Settings', '設定')} onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-raised text-ink shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <div className="flex gap-1 rounded-full bg-panel p-1">
            {(
              [
                ['sound', 'sound', t('Sound', '音')],
                ['controls', 'gamepad', t('Controls', '操作')],
                ['graphics', 'screen', t('Graphics', '画質')],
              ] as const
            ).map(([k, icon, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`flex items-center gap-2 rounded-full px-4 py-2 font-semibold ${tab === k ? 'bg-sign text-white' : 'text-body hover:text-ink'}`}>
                <Icon name={icon} />
                <span className="max-sm:sr-only">{label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-sm text-body ring-1 ring-line hover:bg-line">
            {t('Done', '閉じる')}
          </button>
        </div>
        <div className="overflow-y-auto p-6">
          {tab === 'sound' && (
            <>
              <SoundPanel />
              <VoicePicker />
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
          {tab === 'graphics' && (
            <Group label={t('Graphics quality', '画質')} hint={t('Lower it if the drive stutters.', 'カクつく場合は下げてください。')}>
              {(['low', 'medium', 'high'] as Quality[]).map((q) => (
                <Option key={q} value={q} current={quality} label={{ low: t('Low', '低'), medium: t('Medium', '中'), high: t('High', '高') }[q]} onPick={setQuality} />
              ))}
            </Group>
          )}
        </div>
      </div>
    </div>
  );
}

/** Back and Forward, at the top of every step (the C++ game's menu has the same pair). */
function Arrow({ forward, label, disabled, onClick }: { forward?: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 items-center justify-center rounded-full bg-sign text-white ring-1 ring-line transition-colors hover:bg-sign-bright disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
    >
      <Icon name={forward ? 'arrow' : 'back'} />
    </button>
  );
}

export function GarageMenu({ setup, onSetup, onStart, onManual }: { setup: DriveSetup; onSetup: (s: DriveSetup) => void; onStart: () => void; onManual: () => void }) {
  // Everyone walks through the steps in order: place → what to do → car → conditions → start.
  // The tracker can jump back to a step already visited, never ahead past the next one.
  const [step, setStepRaw] = useState<Step>('map');
  const [vcat, setVcat] = useState<VehicleCat>(() => catOf(VEHICLES_BY_ID[setup.vehicleId] ?? VEHICLE_MODELS[0]));
  const [furthest, setFurthest] = useState(0);
  const setStep = (k: Step) => {
    const i = STEPS.indexOf(k);
    if (i > furthest + 1) return;
    setFurthest((f) => Math.max(f, i));
    setStepRaw(k);
  };
  const [settings, setSettings] = useState(false);
  const fs = useFullscreen();
  const navigate = useNavigate();
  const model = VEHICLES_BY_ID[setup.vehicleId] ?? VEHICLE_MODELS[0];
  const school = setup.mapId === DRIVING_SCHOOL_MAP.id;
  const mapDef = MAP_LIST.find((m) => m.id === setup.mapId) ?? MAP_LIST[0];
  const mission = setup.mode.startsWith('mission:') ? (missionsForMap(setup.mapId).find((m) => `mission:${m.id}` === setup.mode) ?? null) : null;
  const lesson = setup.mode.startsWith('lesson:') ? (LESSONS.find((l) => `lesson:${l.id}` === setup.mode) ?? null) : null;
  // Category tab for the school list; opens on the category of the current choice.
  const [schoolTab, setSchoolTab] = useState<SchoolTab>(() =>
    setup.mode.startsWith('mission:') || setup.mode === 'random' ? 'missions' : lesson?.parking ? 'parking' : lesson?.challenge ? 'challenges' : 'lessons',
  );
  const voice = useSettings((s) => s.voice);
  const setVoice = useSettings((s) => s.setVoice);
  const set = (patch: Partial<DriveSetup>) => onSetup({ ...setup, ...patch });
  const t = useT();
  const lang = useLang();
  const TIME_LABEL = timeLabel(t);
  const WEATHER_LABEL = weatherLabel(t);
  const DENSITY_LABEL = densityLabel(t);
  const nameOf = (m: { name: string; nameJa: string }) => (lang === 'ja' ? m.nameJa : m.name);
  const idx = STEPS.indexOf(step);
  const stepName: Record<Step, string> = {
    map: t('Place', '場所'),
    mode: t('What to do', 'やること'),
    car: t('Vehicle', '乗り物'),
    conditions: t('Conditions', '条件'),
    ready: t('Start', 'スタート'),
  };
  const start = () => {
    localStorage.setItem(SEEN_KEY, '1');
    onStart();
  };
  const surprise = setup.mode === 'random';
  const situations = setup.situations ?? 'some';
  const situationsLabel = { none: t('none', 'なし'), some: t('some', '少し'), many: t('many', '多め') }[situations];
  const testMin = setup.mode.startsWith('test:') ? Number(setup.mode.slice(5)) : null;
  const hazard = setup.mode === 'hazard';
  const activity = surprise
    ? t('Surprise mission', 'おまかせミッション')
    : hazard
    ? t('Reaction test', '危険反応テスト')
    : testMin
    ? `${t('Test my driving', '運転技能チェック')} · ${t(`${testMin} min`, `${testMin}分`)}`
    : lesson
    ? `${t('Lesson', '教習')}: ${t(lesson.title, lesson.titleJa)}`
    : mission
      ? `${t('Mission', 'ミッション')}: ${t(mission.title, mission.titleJa)}`
      : school
        ? t('Free practice', '自由練習')
        : t('Free drive', '自由走行');
  const env = mission?.environment ?? setup.environment;
  const traffic = mission?.traffic ?? setup.traffic;
  const peds = mission?.pedestrians ?? setup.pedestrians;
  const conditionsText = surprise
    ? `${t('time, weather and traffic: a surprise', '時間帯・天気・交通量：おまかせ')} · ${t('road situations', '道路の状況')} ${situations === 'none' ? situationsLabel : t('many', '多め')}`
    : school
    ? `${TIME_LABEL[env.timeOfDay]} · ${WEATHER_LABEL[env.weather]} · ${t('pedestrians', '歩行者')} ${DENSITY_LABEL[setup.pedestrians]} · ${t('other cars', '他の車')} ${DENSITY_LABEL[setup.traffic]}`
    : `${TIME_LABEL[env.timeOfDay]} · ${WEATHER_LABEL[env.weather]} · ${t('traffic', '交通量')} ${DENSITY_LABEL[traffic]} · ${t('pedestrians', '歩行者')} ${DENSITY_LABEL[peds]}`;
  const startLabel = testMin || hazard ? t('Start the test', 'テスト開始') : lesson ? t('Start lesson', '教習を開始') : mission || surprise ? t('Start mission', 'ミッション開始') : t('Start driving', '運転をはじめる');

  return (
    <div className="fixed inset-0 z-30 flex flex-col overflow-hidden bg-page text-ink">
      {/* Header: brand, step tracker, help */}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3 lg:px-8">
        <div className="flex items-center gap-3">
          <Arrow label={idx ? `${t('Back', '戻る')}: ${stepName[STEPS[idx - 1]]}` : t('Back to the website', 'サイトへ戻る')} onClick={() => (idx ? setStep(STEPS[idx - 1]) : navigate('/'))} />
          <Arrow forward label={idx + 1 < STEPS.length ? `${t('Forward', '進む')}: ${stepName[STEPS[idx + 1]]}` : t('Forward', '進む')} disabled={idx + 1 >= STEPS.length} onClick={() => setStep(STEPS[idx + 1])} />
          <Link to="/" aria-label={t('MICHI, home', 'MICHI ホーム')} className="ml-1">
            <Logo />
          </Link>
        </div>
        <nav aria-label={t('Steps', 'ステップ')} className="order-last flex w-full items-center justify-center gap-1 xl:order-none xl:w-auto">
          {STEPS.map((k, i) => {
            const on = k === step;
            const done = i < idx;
            const locked = i > furthest + 1 || (i > idx + 1);
            return (
              <div key={k} className="flex items-center gap-1">
                {i > 0 && <span className={`h-px w-4 sm:w-5 ${done || on ? 'bg-accent' : 'bg-line'}`} />}
                <button
                  type="button"
                  onClick={() => setStep(k)}
                  disabled={locked}
                  aria-current={on ? 'step' : undefined}
                  className={`flex items-center gap-2 rounded-full px-2 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'font-semibold text-ink' : 'text-body enabled:hover:text-ink'}`}
                >
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${on ? 'bg-sign text-white' : done ? 'bg-sign-soft text-accent' : 'bg-line'}`}>
                    {done ? <Icon name="check" className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className="hidden sm:inline">{stepName[k]}</span>
                </button>
              </div>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={onManual} className={TOOL}>
            <Icon name="book" /> <span className="max-sm:sr-only">{t('Rules', 'ルール')}</span>
          </button>
          <button type="button" onClick={() => setSettings(true)} className={TOOL}>
            <Icon name="gear" /> <span className="max-sm:sr-only">{t('Settings', '設定')}</span>
          </button>
          {fullscreenSupported() && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title="F2"
              className={`${TOOL} max-sm:hidden`}
            >
              <Icon name={fs ? 'shrink' : 'expand'} />
              <span className="sr-only">{fs ? t('Exit full screen', '全画面を終了') : t('Full screen', '全画面')}</span>
            </button>
          )}
          <ThemeToggle className="max-sm:hidden" />
          <LanguageSwitch />
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-5 lg:px-8">
        {/* ── 1 · Place ───────────────────────────────────────────────── */}
        {step === 'map' && (
          <div className="mx-auto max-w-5xl">
            <h1 className="display text-3xl font-bold sm:text-4xl">{t('Where do you want to drive?', 'どこで運転しますか？')}</h1>
            <p className="mt-2 text-muted">{t('New to driving in Japan? Start at the driving school.', '日本での運転がはじめてなら、教習所からはじめましょう。')}</p>
            <div className="mt-5 grid gap-5 md:grid-cols-2" role="radiogroup" aria-label={t('Map', 'マップ')}>
              {MAP_LIST.map((m) => {
                const isSchool = m.id === DRIVING_SCHOOL_MAP.id;
                const on = setup.mapId === m.id;
                const info: Record<string, { en: string; ja: string; tagEn: string; tagJa: string; img: string; points: [string, string][] }> = {
                  'jp-country-01': {
                    en: 'Countryside', ja: '田舎', tagEn: 'Light traffic', tagJa: '交通量少なめ', img: '/img/maps/countryside.jpg',
                    points: [['Rice fields, rivers, hamlets and a mountain road with a tunnel', '田んぼ・川・集落・トンネルのある山道'], ['Real level crossings: always stop', '踏切では必ず一時停止'], ['Narrow lanes with no centre line: 30 km/h', '中央線のない生活道路は30 km/h']],
                  },
                  'jp-city-01': {
                    en: 'Mega city', ja: '大都市', tagEn: 'For confident drivers', tagJa: '慣れた人向け', img: '/img/maps/mega-city.jpg',
                    points: [['Skyscrapers, a station, a canal and a long bridge', '超高層ビル・駅・運河・大きな橋'], ['Avenues with up to three lanes each way and turn arrows', '片側最大3車線の大通りと右折矢印'], ['Heavy traffic: buses, taxis and crowds', 'バス・タクシー・人混みで交通量が多い']],
                  },
                };
                const mi = info[m.id];
                const points = mi ? mi.points.map(([a, b]) => t(a, b)) : isSchool
                  ? [t('Lessons with an instructor, scored out of 100', '教官による教習（100点満点で採点）'), t('S-curve, crank, hill start, level crossing, parking', 'S字・クランク・坂道発進・踏切・駐車'), t('A campus, and a small town to explore around it', '校舎や寮、まわりには走れる小さな町')]
                  : [t('Real-life traffic, pedestrians and signals', '実際に近い交通・歩行者・信号'), t('Two rivers, a hillside and rice fields', '2本の川、丘の住宅地、田んぼ'), t('Fines, demerit points and police', '反則金・違反点数・警察')];
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={mi ? t(mi.en, mi.ja) : isSchool ? t('Driving school', '教習所') : t('Town', '市街地')}
                    onClick={() => {
                      if (!on) set({ mapId: m.id, mode: 'free' });
                      setStep('mode');
                    }}
                    className={`${card(on)} overflow-hidden`}
                  >
                    <div className="relative aspect-[16/8] overflow-hidden text-white">
                      <img src={mi ? mi.img : isSchool ? '/img/maps/school.jpg' : '/img/maps/town.jpg'} alt="" className="h-full w-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-night/90 via-night/10 to-transparent" />
                      <div className="absolute bottom-3 left-4">
                        <div className="font-semibold text-brand-200">{mi ? t(mi.tagEn, mi.tagJa) : isSchool ? t('Beginner friendly', '初心者向け') : t('For practice on real roads', '路上練習向け')}</div>
                        <div className="text-2xl font-semibold">
                          {mi ? t(mi.en, mi.ja) : isSchool ? t('Driving school', '教習所') : t('Town', '市街地')}
                        </div>
                        <div className="text-[0.95rem] text-white/85">{nameOf(m)}</div>
                      </div>
                      {on && <span className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-sign px-3 py-1 text-sm font-semibold text-white"><Icon name="check" className="h-4 w-4" /> {t('Selected', '選択中')}</span>}
                    </div>
                    <ul className="space-y-1.5 p-4 text-sm text-body">
                      {points.map((p) => (
                        <li key={p} className="flex gap-2">
                          <Icon name="check" className="mt-0.5 h-4 w-4 text-accent" />
                          {p}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── 2 · What to do ──────────────────────────────────────────── */}
        {step === 'mode' && (
          <div className="mx-auto max-w-5xl">
            <h1 className="display text-3xl font-bold sm:text-4xl">{school ? t('Practise freely, or take a lesson?', '自由練習にしますか？教習を受けますか？') : t('Drive freely, or take on a mission?', '自由に走りますか？ミッションに挑戦しますか？')}</h1>
            <p className="mt-1 text-sm text-muted">
              {school ? t('Lessons go in order, like a real 教習所, scored by the instructor. Pick a category: lessons, timed challenges, parking or missions.', '本物の教習所のように順番に進み、教官が採点します。カテゴリー（教習・チャレンジ・駐車・ミッション）を選んでください。') : t('Missions have a destination and a deadline. Free drive has neither.', 'ミッションには目的地と制限時間があります。自由走行にはありません。')}
            </p>
            <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
              <div className="space-y-4">
                <button type="button" onClick={() => set({ mode: 'free' })} aria-pressed={setup.mode === 'free'} className={`${card(setup.mode === 'free')} w-full p-5`}>
                  <div className="flex items-center gap-2.5 text-xl font-bold"><Icon name="car" className="h-6 w-6 text-accent" /> {school ? t('Free practice', '自由練習') : t('Free drive', '自由走行')}</div>
                  <p className="mt-1 text-sm text-body">
                    {school
                      ? t('Drive anywhere on the course at your own pace. No score.', 'コースを自分のペースで自由に走ります。採点なし。')
                      : t(`Explore ${mapDef.name}. Pick any destination on the map; change time and weather with T / Y. Patrol cars may stop you for violations.`, `${mapDef.nameJa}を自由に走れます。地図で目的地を選べます。T / Y で時間帯と天気を変更。違反するとパトカーに止められることがあります。`)}
                  </p>
                </button>
                <div className={`${card(setup.mode.startsWith('test:'))} w-full p-5 text-left`} data-testid="test-card">
                  <div className="flex items-center gap-2.5 text-xl font-bold"><Icon name="target" className="h-6 w-6 text-accent" /> {t('Test my driving', '運転技能チェック')}</div>
                  <p className="mt-1 text-sm text-body">
                    {t(
                      `A new random route every time ${school ? 'on the course' : `in ${mapDef.name}`}: reach a place, or drive there and park (cars), within 2 or 5 minutes — 5 minutes means a longer trip with stops. Any car, motorbike or bicycle. Every mistake costs points: score out of 100, grade A+ to F, whether you could handle that vehicle in Japan, tips to improve and a PDF report.`,
                      `毎回ランダムなルートで${school ? 'コース' : mapDef.nameJa}を走ります。目的地に到着、または到着して駐車（車）。制限時間は2分または5分（5分は経由地のある長いルート）。車・バイク・自転車どれでもOK。ミスごとに減点され、100点満点のスコア、A+〜Fの評価、日本でその乗り物を運転できるかの判定、上達のアドバイスと PDF レポートが出ます。`,
                    )}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={t('Test length', 'テストの長さ')}>
                    {([2, 5] as const).map((m) => {
                      const on = setup.mode === `test:${m}`;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => set({ mode: `test:${m}` })}
                          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${on ? 'bg-sign text-white' : 'bg-raised text-ink ring-1 ring-line hover:ring-muted'}`}
                        >
                          {t(`${m} minutes`, `${m}分`)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {!school && (
                  <button type="button" onClick={() => set({ mode: 'hazard' })} aria-pressed={hazard} className={`${card(hazard)} w-full p-5 text-left`} data-testid="hazard-card">
                    <div className="flex items-center gap-2.5 text-xl font-bold"><Icon name="bolt" className="h-6 w-6 text-accent" /> {t('Reaction test', '危険反応テスト')}</div>
                    <p className="mt-1 text-sm text-body">
                      {t(
                        'Drive as usual. Six times, without warning, a child runs out or the vehicle ahead brakes hard. Measures your reaction time, closest distance and outcome, for learning and for research.',
                        'ふつうに運転中、予告なしに6回、子どもが飛び出したり前の車が急ブレーキをかけたりします。反応時間・最小距離・結果を測ります（学習・研究用）。',
                      )}
                    </p>
                  </button>
                )}
                {school && (
                  <div className="space-y-3 rounded-xl border border-line bg-panel p-4">
                    <div className="text-sm font-semibold text-ink">{t('On the course', 'コース内')}</div>
                    <DensityControl t={t} value={setup.pedestrians} icon="person" label={t('Pedestrians', '歩行者')} hint={t('Walk the pavements and use the crossings', '歩道を歩き、横断歩道を渡ります')} onChange={(d) => set({ pedestrians: d })} />
                    <DensityControl t={t} value={setup.traffic} icon="car" label={t('Other student cars', '他の教習車')} hint={t('Training cars with roof signs', '屋根に「教習車」の表示がある車')} onChange={(d) => set({ traffic: d })} />
                    <div className="border-t border-line pt-3">
                      <div className="mb-2 text-sm text-body">{t('Instructor voice', '教官の声')}</div>
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Instructor voice', '教官の声')}>
                        {(['auto', 'ja', 'en', 'off'] as const).map((v) => (
                          <Option
                            key={v}
                            value={v}
                            current={voice}
                            label={v === 'auto' ? t('Same as the game (English)', 'ゲームと同じ（日本語）') : v === 'ja' ? '日本語' : v === 'en' ? 'English' : t('Off', 'オフ')}
                            icon={v === 'off' ? 'mute' : 'sound'}
                            onPick={setVoice}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <div className="mb-2 text-sm font-semibold text-ink">{school ? t('Lessons, challenges and parking', '教習・チャレンジ・駐車') : t('Missions', 'ミッション')}</div>
                {school ? (
                  <>
                    <SchoolTabs tab={schoolTab} onTab={setSchoolTab} />
                    {schoolTab === 'lessons' && <LessonList current={setup.mode} onPick={(id) => set({ mode: `lesson:${id}` })} />}
                    {schoolTab === 'challenges' && <ChallengeList current={setup.mode} onPick={(id) => set({ mode: `lesson:${id}` })} />}
                    {schoolTab === 'parking' && <ChallengeList parking current={setup.mode} onPick={(id) => set({ mode: `lesson:${id}` })} />}
                    {schoolTab === 'missions' && <MissionList mapId={setup.mapId} current={setup.mode} onPick={(id) => set({ mode: id ? `mission:${id}` : 'random' })} bare />}
                  </>
                ) : (
                  <MissionList mapId={setup.mapId} current={setup.mode} onPick={(id) => set({ mode: id ? `mission:${id}` : 'random' })} bare />
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── 3 · Car ─────────────────────────────────────────────────── */}
        {step === 'car' && (
          <div className="grid h-full gap-5 lg:grid-cols-[minmax(380px,1fr)_1.2fr]">
            <div className="lg:min-h-0 lg:overflow-y-auto lg:pr-1">
              <h1 className="display text-3xl font-bold sm:text-4xl">{t('Choose your vehicle', '乗り物を選ぶ')}</h1>
              {/* Three kinds, each with its own rules: cars, motorbikes and bicycles. */}
              <div role="tablist" aria-label={t('Vehicle type', '乗り物の種類')} className="mt-3 mb-3 grid grid-cols-3 gap-2">
                {VEHICLE_CATS.map(([c, icon, en, ja]) => {
                  const on = vcat === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => {
                        setVcat(c);
                        if (catOf(model) !== c) {
                          const first = VEHICLE_MODELS.find((m) => catOf(m) === c)!;
                          set({ vehicleId: first.id, color: first.colors[0].hex });
                        }
                      }}
                      className={`flex items-center justify-center gap-2 rounded-full px-3 py-2.5 font-semibold transition-colors ${on ? 'bg-sign text-white' : 'bg-panel text-body hover:text-ink'}`}
                    >
                      <Icon name={icon} />
                      {t(en, ja)}
                    </button>
                  );
                })}
              </div>
              <p className="mb-4 text-sm text-muted">
                {vcat === 'car'
                  ? t('All right-hand drive; choose automatic or manual below. 軽 = kei car (small, yellow plates).', 'すべて右ハンドル。AT / MT は下で選べます。「軽」は軽自動車（黄色ナンバー）。')
                  : vcat === 'motorbike'
                    ? t('原付 (50 cc): 30 km/h maximum everywhere. 250 cc and the big 大型二輪 bikes (1000 cc sports, 1300 cc cruiser): same limits as cars. Helmets on; no riding on the pavement.', '原付（50cc）はどこでも最高 30 km/h。250cc と大型二輪（1000cc スポーツ・1300cc クルーザー）は自動車と同じ制限速度。ヘルメット着用、歩道は走行禁止。')
                    : t('Ride on the left of the road. The pavement only slowly, pedestrians first. Fines without points (blue ticket, since April 2026).', '車道の左側を走行。歩道は徐行・歩行者優先のときのみ。違反は青切符（反則金・点数なし、2026年4月から）。')}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {VEHICLE_MODELS.filter((m) => catOf(m) === vcat).map((m) => {
                  const on = setup.vehicleId === m.id;
                  return (
                    <button key={m.id} type="button" aria-pressed={on} onClick={() => set({ vehicleId: m.id, color: m.colors[0].hex })} className={`${card(on)} p-3`}>
                      <CarPhoto model={m} color={on ? setup.color || m.colors[0].hex : m.colors[0].hex} />
                      <div className="mt-2 flex items-center gap-1.5">
                        <span className="truncate font-semibold">{nameOf(m)}</span>
                        {isKei(m) && <span className="shrink-0 rounded bg-yellow-300 px-1 text-[10px] font-bold text-slate-900">軽</span>}
                      </div>
                      <div className="truncate text-xs text-muted">{t(m.category, m.categoryJa)}</div>
                      <div className="mt-1.5 flex gap-1.5 text-xs text-body">
                        <span className="rounded bg-panel px-1.5 py-0.5">{m.specs.power}</span>
                        <span className="rounded bg-panel px-1.5 py-0.5">{lang === 'ja' ? specJa(m.specs.drive) : m.specs.drive.replace(' drive', '')}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex min-h-[460px] flex-col overflow-hidden rounded-xl border border-line">
              {/* Name and description above the 3-D preview, so the model never covers the text. */}
              <div className="border-b border-line bg-raised px-5 pt-4 pb-3">
                <div className="text-[0.95rem] font-semibold text-accent">{t(model.category, model.categoryJa)}</div>
                <div className="text-2xl font-semibold">{nameOf(model)}</div>
                <p className="mt-1 text-sm text-body">{t(model.description, model.descriptionJa)}</p>
              </div>
              <div className="relative min-h-[150px] flex-1 overflow-hidden">
                <div className="absolute inset-0">
                  <CarPreview model={model} color={setup.color} />
                </div>
              </div>
              <div className="border-t border-line bg-raised p-4">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <span className="text-sm text-body">{t('Colour', 'ボディカラー')}</span>
                  {model.colors.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.name}
                      aria-label={c.name}
                      aria-pressed={setup.color === c.hex}
                      onClick={() => set({ color: c.hex })}
                      className={`h-8 w-8 rounded-full ring-2 transition ${setup.color === c.hex ? 'ring-accent ring-offset-2 ring-offset-raised' : 'ring-line'}`}
                      style={{ background: c.hex }}
                    />
                  ))}
                </div>
                {kindOf(model) !== 'bicycle' && kindOf(model) !== 'scooter' && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-sm text-body">{t('Gearbox', 'ミッション')}</span>
                  {(
                    [
                      ['AT', t('Automatic (AT)', 'オートマ（AT）'), t('P R N D — easiest', 'P R N D — かんたん')],
                      ['MT', t('Manual (MT)', 'マニュアル（MT）'), t('Gears 1–6, N, R — shift with , and .', '1〜6速・N・R — , と . で変速')],
                    ] as const
                  ).map(([v, label, hint]) => {
                    const on = (setup.transmission ?? 'AT') === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set({ transmission: v })}
                        className={`rounded-lg px-3 py-1.5 text-left text-xs ring-1 transition ${on ? 'bg-sign-soft ring-accent' : 'bg-panel ring-line hover:bg-line'}`}
                      >
                        <div className="font-semibold">{label}</div>
                        <div className="text-xs text-muted">{hint}</div>
                      </button>
                    );
                  })}
                </div>
                )}
                <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
                  {Object.entries(model.specs).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-panel px-2 py-1.5 ring-1 ring-line">
                      <div className="text-xs text-muted">{SPEC_LABEL(t)[k] ?? k}</div>
                      <div className="text-xs font-medium">{lang === 'ja' ? specJa(v) : v}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── 4 · Conditions ──────────────────────────────────────────── */}
        {step === 'conditions' && (
          <div className="mx-auto max-w-3xl">
            <h1 className="display text-3xl font-bold sm:text-4xl">{t('Set the conditions', '条件を設定')}</h1>
            <p className="mt-1 mb-5 text-sm text-muted">
              {mission
                ? t(`Fixed by the mission “${mission.title}”.`, `ミッション「${mission.titleJa}」で決まっています。`)
                : t('Beginners: daytime, clear weather and light traffic. You can also press T / Y while driving.', 'はじめは昼・晴れ・交通量少なめがおすすめ。運転中も T / Y で変更できます。')}
            </p>
            <div className="rounded-xl border border-line bg-panel p-6">
              <Group label={t('Time of day', '時間帯')}>
                {(['morning', 'day', 'afternoon', 'dusk', 'night'] as const).map((d) => (
                  <Option key={d} value={d} current={env.timeOfDay} icon={({ morning: 'sunrise', day: 'sun', afternoon: 'cloudsun', dusk: 'sunset', night: 'moon' } as const)[d]} label={TIME_LABEL[d]} disabled={!!mission || surprise} onPick={(timeOfDay) => set({ environment: { ...setup.environment, timeOfDay } })} />
                ))}
              </Group>
              {!isDaylight(env.timeOfDay) && (
                <Slider
                  label={t('How dark', '暗さ')}
                  value={envDarkness(env)}
                  valueText={levelLabel(t, envDarkness(env), 'dark')}
                  left={t('Lighter', '明るめ')}
                  right={t('Pitch dark', '真っ暗')}
                  disabled={!!mission || surprise}
                  onChange={(darkness) => set({ environment: { ...setup.environment, darkness } })}
                />
              )}
              {!isDaylight(env.timeOfDay) && (
                <Slider
                  label={t('Street lighting', '街路灯の明るさ')}
                  value={envStreetLights(env)}
                  valueText={lightsLabel(t, envStreetLights(env))}
                  left={t('Off', '消灯')}
                  right={t('Bright', '明るい')}
                  disabled={!!mission || surprise}
                  onChange={(streetLights) => set({ environment: { ...setup.environment, streetLights } })}
                />
              )}
              <Group label={t('Weather', '天気')} hint={t('Rain and snow lower grip; fog and snow lower visibility.', '雨と雪はグリップ、霧と雪は視界が低下します。')}>
                {(['clear', 'rain', 'snow', 'fog'] as const).map((w) => (
                  <Option
                    key={w}
                    value={w}
                    current={env.weather}
                    icon={({ clear: 'sun', rain: 'rain', snow: 'snow', fog: 'fog' } as const)[w]}
                    label={WEATHER_LABEL[w]}
                    disabled={!!mission || surprise}
                    onPick={(weather) => set({ environment: { ...setup.environment, weather } })}
                  />
                ))}
              </Group>
              {env.weather !== 'clear' && (
                <Slider
                  label={env.weather === 'rain' ? t('Rain strength', '雨の強さ') : env.weather === 'snow' ? t('Snowfall', '雪の強さ') : t('Fog density', '霧の濃さ')}
                  value={envIntensity(env)}
                  valueText={levelLabel(t, envIntensity(env), 'weather')}
                  left={env.weather === 'fog' ? t('Thin', '薄い') : t('Light', '小雨・小雪')}
                  right={env.weather === 'fog' ? t('Thick', '濃い') : t('Heavy', '大雨・大雪')}
                  disabled={!!mission || surprise}
                  onChange={(intensity) => set({ environment: { ...setup.environment, intensity } })}
                />
              )}
              {school ? (
                <div className="mb-6 space-y-3">
                  <DensityControl t={t} value={setup.pedestrians} icon="person" label={t('Pedestrians', '歩行者')} hint={t('On the course pavements and crossings', 'コースの歩道と横断歩道')} onChange={(d) => set({ pedestrians: d })} />
                  <DensityControl t={t} value={setup.traffic} icon="car" label={t('Other student cars', '他の教習車')} hint={t('Training cars driving the course', 'コースを走る教習車')} onChange={(d) => set({ traffic: d })} />
                </div>
              ) : (
                <>
                  <DensityControl t={t} value={traffic} icon="car" label={t('Traffic (other cars)', '交通量（他の車）')} hint={mission ? t('Set by the mission', 'ミッションで決まっています') : t('Cars, taxis, buses and trucks on the roads', '道路を走る乗用車・タクシー・バス・トラック')} disabled={!!mission || surprise} onChange={(d) => set({ traffic: d })} />
                  <DensityControl t={t} value={peds} icon="person" label={t('Pedestrians', '歩行者')} hint={mission ? t('Set by the mission', 'ミッションで決まっています') : t('People on the pavements and crossings', '歩道や横断歩道を歩く人')} disabled={!!mission || surprise} onChange={(d) => set({ pedestrians: d })} />
                </>
              )}
              {!lesson && !testMin && !hazard && (
                <Group label={t('Road situations', '道路の状況')} hint={t('Roadworks, broken-down cars, fallen cargo, slippery patches, children, animals, ambulances. Different every time.', '道路工事・故障車・落下物・すべる路面・子ども・動物・救急車など。毎回ちがいます。')}>
                  {(['none', 'some', 'many'] as const).map((v) => (
                    <Option key={v} value={v} current={situations} label={{ none: t('None', 'なし'), some: t('Some', '少し'), many: t('Many', '多め') }[v]} onPick={(x) => set({ situations: x })} />
                  ))}
                </Group>
              )}
              <Group label={t('Violation pop-ups', '違反の通知')} hint={t('Violations are always recorded.', '違反は常に記録されます。')}>
                <Option value="on" current={setup.penaltyFeedback ? 'on' : 'off'} label={t('Show', '表示')} onPick={() => set({ penaltyFeedback: true })} />
                <Option value="off" current={setup.penaltyFeedback ? 'on' : 'off'} label={t('Hide', '非表示')} onPick={() => set({ penaltyFeedback: false })} />
              </Group>
            </div>
          </div>
        )}

        {/* ── 5 · Ready ───────────────────────────────────────────────── */}
        {step === 'ready' && (
          <div className="grid h-full gap-5 lg:grid-cols-[minmax(360px,0.9fr)_1.2fr]">
            <div className="min-w-0 lg:min-h-0 lg:overflow-y-auto">
              <h1 className="display text-3xl font-bold sm:text-4xl">{t('Ready to drive', '準備OK')}</h1>
              <p className="mt-1 mb-4 text-sm text-muted">{t('Check your choices, then press Start.', '内容を確認して「スタート」を押してください。')}</p>
              <div className="divide-y divide-line rounded-xl border border-line bg-panel">
                {(
                  [
                    ['map', school ? 'school' : 'city', stepName.map, nameOf(mapDef)],
                    ['mode', testMin ? 'clock' : lesson ? 'book' : mission ? 'flag' : 'car', stepName.mode, activity],
                    ['car', kindOf(model) === 'car' ? 'car' : kindOf(model) === 'bicycle' ? 'bicycle' : 'motorbike', stepName.car, nameOf(model)],
                    ['conditions', 'cloudsun', stepName.conditions, conditionsText],
                  ] as [Step, IconName, string, string][]
                ).map(([k, icon, label, value]) => (
                  <div key={k} className="flex items-center gap-3 px-4 py-3">
                    <Icon name={icon} className="h-6 w-6 text-accent" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-muted">{label}</div>
                      <div className="font-medium sm:truncate">{value}</div>
                    </div>
                    <button type="button" onClick={() => setStep(k)} className="rounded-full px-3 py-1 text-xs text-accent ring-1 ring-accent/40 hover:bg-sign-soft">
                      {t('Change', '変更')}
                    </button>
                  </div>
                ))}
              </div>
              <ResearchBox />
              <div className="mt-4 rounded-xl border border-line bg-panel p-4 text-sm">
                <div className="mb-2 font-semibold text-ink">{t('Basic keys', '基本の操作')}</div>
                <div className="grid gap-x-4 gap-y-1.5 text-body sm:grid-cols-2">
                  {(
                    [
                      ['W / ↑', t('Accelerate', 'アクセル')],
                      ['S / ↓', t('Brake / reverse', 'ブレーキ / 後退')],
                      ['A D / ← →', t('Steer', 'ハンドル')],
                      ['Q / E', t('Indicators left / right', 'ウインカー 左 / 右')],
                      ['L / K', t('Headlights / high beam', 'ライト / ハイビーム')],
                      [', / .', t('Gear down / up (N = neutral)', 'シフトダウン / アップ（N＝ニュートラル）')],
                      ['↓ / S', t('Reverse: stop, then keep holding ↓ / S', '後退：停止後 ↓ / S を押し続ける')],
                      ['O', t('Rear camera on / off (shows in reverse)', 'バックモニター オン / オフ（後退時に表示）')],
                      ['C', t('Camera', '視点')],
                      ['Esc', t('Pause / end', '一時停止 / 終了')],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="flex items-center gap-2">
                      <kbd className="min-w-[64px] rounded border border-line bg-line px-1.5 text-center font-mono text-xs">{k}</kbd>
                      <span>{v}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">{t('Remember: in Japan you drive on the LEFT.', '日本は左側通行です。')}</p>
              </div>
            </div>
            <div className="relative flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-line">
              <div className="border-b border-line bg-raised px-5 pt-4 pb-3">
                <div className="text-[0.95rem] font-semibold text-accent">{t(model.category, model.categoryJa)}</div>
                <div className="text-2xl font-semibold">{nameOf(model)}</div>
              </div>
              <div className="relative min-h-[300px] flex-1">
                <CarPreview model={model} color={setup.color} />
              </div>
              {lesson && (
                <div className="absolute right-5 bottom-5 left-5 rounded-xl bg-raised p-3 text-sm backdrop-blur">
                  <span className="font-semibold">{t(lesson.title, lesson.titleJa)}</span> —{' '}
                  {t('the instructor sits beside you and scores the drive out of 100.', '教官が助手席に乗り、100点満点で採点します。')}
                </div>
              )}
              {mission && (
                <div className="absolute right-5 bottom-5 left-5 rounded-xl bg-raised p-3 text-sm backdrop-blur">
                  <span className="font-semibold">{t(mission.title, mission.titleJa)}</span> — {t(mission.brief, mission.briefJa)}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Footer: back / next / start */}
      <footer className="flex items-center justify-between gap-3 border-t border-line bg-raised px-6 py-3 lg:px-8">
        <button
          type="button"
          onClick={() => setStep(STEPS[Math.max(0, idx - 1)])}
          disabled={idx === 0}
          className="flex items-center gap-2 rounded-md px-4 py-3 font-semibold text-body ring-1 ring-line hover:text-ink hover:ring-muted disabled:invisible"
        >
          <Icon name="back" /> {t('Back', '戻る')}
        </button>
        <div className="hidden min-w-0 flex-1 truncate text-center text-xs text-muted md:block">
          {SHOW_CREDIT && (
            <>
              <Credit className="mr-2 text-warn" />·{' '}
            </>
          )}
          {nameOf(mapDef)} · {activity} · {nameOf(model)} · {surprise ? t('conditions: a surprise', '条件はおまかせ') : `${TIME_LABEL[env.timeOfDay]} · ${WEATHER_LABEL[env.weather]}`}
        </div>

        <div className="flex items-center gap-2">
          {step !== 'ready' && (
            <button type="button" onClick={() => setStep(STEPS[idx + 1])} className="flex items-center gap-2.5 rounded-md bg-sign px-6 py-3 font-semibold text-white hover:bg-sign-bright">
              {t('Next', '次へ')}: {stepName[STEPS[idx + 1]]} <Icon name="arrow" />
            </button>
          )}
          {step === 'ready' && (
            <button
              type="button"
              autoFocus
              onClick={start}
              className="flex items-center gap-2.5 rounded-md bg-sign px-8 py-3 text-lg font-bold text-white transition-colors hover:bg-sign-bright"
            >
              <Icon name="play" className="h-5 w-5 fill-current" /> {startLabel}
            </button>
          )}
        </div>
      </footer>
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
    </div>
  );
}

export function KeyGrid({ wide = false }: { wide?: boolean }) {
  const t = useT();
  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold">{t('Keyboard', 'キーボード')}</h2>
      <div className={`grid grid-cols-1 gap-2 ${wide ? 'md:grid-cols-2 md:gap-x-6 md:gap-y-1.5' : ''}`}>
        {controls(t).map(([k, v]) => (
          <div key={k} className="flex items-center gap-3">
            <div className="flex min-w-[118px] flex-wrap gap-1">
              {k.split(/\s*\/\s*|\s{2,}/).map((key) => (
                <kbd key={key} className="rounded-md border border-line bg-line px-2 py-0.5 font-mono text-xs ">
                  {key}
                </kbd>
              ))}
            </div>
            <span className="text-sm text-body">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Timed, ranked challenges with this browser's best rank for each. */
function ChallengeList({ current, onPick, parking }: { current: string; onPick: (id: string) => void; parking?: boolean }) {
  const t = useT();
  const best = useMemo(() => loadChallengeRecords(), []);
  return (
    <div className="mt-5">
      <div className="mb-2 text-sm font-semibold text-ink">{parking ? t('Parking challenges', '駐車チャレンジ') : t('Challenges', 'チャレンジ')}</div>
      <p className="mb-2 text-xs text-muted">
        {parking
          ? t('Six levels from easiest to hardest. Each is timed and ranked S / A / B / C; touching a pole or too many shuffles costs points.', '6段階、やさしい順。タイムと得点で S・A・B・C のランク。ポール接触や切り返し過多は減点。')
          : t('Timed runs ranked S / A / B / C on score and time.', '得点とタイムで S・A・B・C のランクがつきます。')}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {(parking ? PARKING : CHALLENGES).map((l) => {
          const on = current === `lesson:${l.id}`;
          const b = best[l.id];
          return (
            <li key={l.id}>
              <button type="button" onClick={() => onPick(l.id)} aria-pressed={on} className={`${card(on)} flex h-full w-full items-start gap-3 p-3`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-panel font-mono text-xl font-black ${b ? RANK_COLOUR[b.rank] : 'text-muted/50'}`} title={t('Best rank', 'ベストランク')}>
                  {b ? b.rank : '–'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(l.title, l.titleJa)}</span>
                  {l.parking && (
                    <span className="mt-0.5 block text-xs tracking-widest text-warn" aria-label={t(`Difficulty ${l.parking.level} of 6`, `難易度 ${l.parking.level} / 6`)}>
                      {'●'.repeat(l.parking.level)}
                      <span className="text-muted/50">{'●'.repeat(6 - l.parking.level)}</span>
                    </span>
                  )}
                  <span className="mt-0.5 block text-xs text-body">{t(l.summary, l.summaryJa)}</span>
                  <span className="mt-1 block text-xs text-muted">
                    {t('par', '目標')} {l.challenge!.parS} s{b ? ` · ${t('best', 'ベスト')} ${b.timeS.toFixed(1)} s` : ''}
                    {l.environment && l.environment.timeOfDay === 'night' ? ` · ${t('night', '夜')}` : ''}
                    {l.environment && l.environment.weather === 'rain' ? ` · ${t('rain', '雨')}` : ''}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Optional participant / condition labels written into every export and the session log. */
function ResearchBox() {
  const t = useT();
  const r = useResearch();
  const [open, setOpen] = useState(() => !!(r.participantId || r.condition));
  const input = 'mt-1 w-full rounded-md border border-line bg-raised px-2 py-1.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none';
  return (
    <div className="mt-4 rounded-xl border border-line bg-panel p-4 text-sm">
      <button type="button" className="flex w-full items-center justify-between font-semibold text-ink" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>
          {t('Research (optional)', '研究用（任意）')}
          {r.participantId && (
            <span className="ml-2 rounded bg-sign-soft px-1.5 py-0.5 text-xs font-normal text-accent">
              {t('Participant', '参加者')} {r.participantId}
            </span>
          )}
        </span>
        <span className="text-muted">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-body">
            {t('Participant ID', '参加者 ID')}
            <input className={input} value={r.participantId} placeholder="P01" maxLength={40} onChange={(e) => r.setInfo({ participantId: e.target.value })} />
          </label>
          <label className="text-xs text-body">
            {t('Condition / group', '条件 / 群')}
            <input
              className={input}
              value={r.condition}
              placeholder={t('e.g. night-low-light', '例：夜間・低照度')}
              maxLength={60}
              onChange={(e) => r.setInfo({ condition: e.target.value })}
            />
          </label>
          <label className="text-xs text-body sm:col-span-2">
            {t('Notes', 'メモ')}
            <input className={input} value={r.notes} maxLength={200} onChange={(e) => r.setInfo({ notes: e.target.value })} />
          </label>
          <p className="text-xs text-muted sm:col-span-2">
            {t(
              'Saved with every file you download and in the session log (one row per drive). Avoid names: use a code. Nothing leaves this browser.',
              'ダウンロードする全ファイルとセッションログ（1走行1行）に記録されます。氏名ではなくコードを使ってください。データはこのブラウザから外に出ません。',
            )}
          </p>
        </div>
      )}
    </div>
  );
}

type SchoolTab = 'lessons' | 'challenges' | 'parking' | 'missions';

/** The course: two stages, each ending in a test. A lesson opens once the one before it is passed. */
function LessonList({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  const t = useT();
  const passed = loadPassed();
  const half = COURSE.findIndex((l) => l.id === 'exam') + 1;
  const done = COURSE.filter((l) => passed[l.id] !== undefined).length;
  const sections: [string, LessonDef[]][] = [
    [t('Stage 1 · on the school course', '第1段階 · 場内コース'), COURSE.slice(0, half)],
    [t('Stage 2 · on public roads', '第2段階 · 路上教習'), COURSE.slice(half)],
  ];
  return (
    <>
      <LearnerReport />
      <div className="mb-3 flex items-center gap-3 text-sm text-body">
        <div className="h-2 flex-1 overflow-hidden rounded bg-line">
          <div className="h-full bg-accent" style={{ width: `${(done / COURSE.length) * 100}%` }} />
        </div>
        <span className="font-mono">{t(`${done} of ${COURSE.length} passed`, `${COURSE.length}課中 ${done}課 合格`)}</span>
      </div>
      {sections.map(([title, list]) => (
        <div key={title} className="mb-4">
          <div className="mb-1.5 text-xs font-semibold tracking-wide text-muted">{title}</div>
          <ol className="space-y-2">
            {list.map((l) => {
              const on = current === `lesson:${l.id}`;
              const open = isOpen(l, passed);
              const score = passed[l.id];
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    disabled={!open}
                    onClick={() => onPick(l.id)}
                    aria-pressed={on}
                    className={`${card(on)} flex w-full items-start gap-3 p-3 ${open ? '' : 'cursor-not-allowed opacity-50'}`}
                  >
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${score !== undefined ? 'bg-sign text-white' : on ? 'bg-sign text-white' : 'bg-line'}`}>
                      {score !== undefined ? <Icon name="check" className="h-4 w-4" /> : open ? COURSE.indexOf(l) + 1 : <Icon name="lock" className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold">{t(l.title, l.titleJa)}</span>
                        {score !== undefined ? (
                          <span className="shrink-0 font-mono text-xs text-accent">{score} / 100</span>
                        ) : l.stage === '検定' ? (
                          <span className="shrink-0 rounded bg-warn-soft px-1.5 py-0.5 text-[10px] text-warn">{t('Test', '検定')}</span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-sm text-body">{open ? t(l.summary, l.summaryJa) : t('Pass the lesson before this one to open it.', '前の教習に合格すると受けられます。')}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </>
  );
}

/** Category tabs for the driving-school list. */
function SchoolTabs({ tab, onTab }: { tab: SchoolTab; onTab: (t: SchoolTab) => void }) {
  const t = useT();
  const tabs: [SchoolTab, IconName, string, number][] = [
    ['lessons', 'book', t('Lessons', '教習'), COURSE.length],
    ['challenges', 'flag', t('Challenges', 'チャレンジ'), CHALLENGES.length],
    ['parking', 'parking', t('Parking', '駐車'), PARKING.length],
    ['missions', 'target', t('Missions', 'ミッション'), missionsForMap('jp-school-01').length],
  ];
  return (
    <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-panel p-1" role="tablist" aria-label={t('Category', 'カテゴリー')}>
      {tabs.map(([id, icon, label, n]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          onClick={() => onTab(id)}
          className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-sm font-semibold transition max-sm:flex-col max-sm:gap-1 ${tab === id ? 'bg-sign text-white shadow' : 'text-body hover:bg-line'}`}
        >
          <Icon name={icon} className="h-4.5 w-4.5" />
          <span className="max-sm:text-xs">{label}</span> <span className={`text-xs max-sm:hidden ${tab === id ? 'text-white/85' : 'text-muted'}`}>{n}</span>
        </button>
      ))}
    </div>
  );
}
