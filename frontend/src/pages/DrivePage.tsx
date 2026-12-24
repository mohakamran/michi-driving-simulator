import { HazardPanel, HazardResult } from '../features/simulation/HazardTestUI';
import { TEST_DURATIONS, type TestMinutes } from '../simulation/skilltest/skillTest';
import { TestPanel, TestResultOverlay } from '../features/simulation/SkillTestUI';
import { tr, useLang } from '../i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SimulationEngine, SIMULATION_VERSION, PHYSICS_HZ } from '../simulation/engine/SimulationEngine';
import { FREE_DRIVE, envDarkness, envIntensity, envStreetLights, type EnvironmentConfig, type ScenarioConfig, type TimeOfDay, type Weather } from '../simulation/scenarios/types';
import { DEFAULT_POLICE, NO_POLICE } from '../simulation/police/PoliceSystem';
import { MISSIONS_BY_ID } from '../simulation/missions/missions';
import { randomMission } from '../simulation/missions/randomMission';
import { COURSE, currentLesson, isOpen } from '../features/simulation/lessonProgress';
import { LESSONS_BY_ID } from '../simulation/lessons/lessons';
import { DRIVING_SCHOOL_MAP } from '../simulation/maps/drivingSchool';
import { MAPS } from '../simulation/maps/registry';
import { InstructorPanel, LessonResult } from '../features/simulation/Instructor';
import { useSettings } from '../stores/settingsStore';
import { VEHICLES_BY_ID } from '../simulation/vehicles/catalog';
import { TouchControls, usePhoneLayout, useTouchDevice } from '../features/simulation/TouchControls';
import { OnFootPanel } from '../features/simulation/OnFootPanel';
import { setVoiceVolume } from '../features/simulation/recordedVoice';
import { WheelBanner } from '../features/simulation/WheelBanner';
import { KeyboardControls, type ControlAction } from '../simulation/controls/KeyboardControls';
import { nextCamera } from '../simulation/cameras/CameraRig';
import { samplesToCsv } from '../simulation/telemetry/TelemetryRecorder';
import { eventsToCsv, summarise, type SessionSummary } from '../simulation/telemetry/summary';
import { logDrive } from '../features/results/learnerLog';
import { summaryToCsv } from '../simulation/telemetry/report';
import { ResultsDashboard } from '../features/results/ResultsDashboard';
import { useSimStore } from '../stores/simStore';
import { SimulationCanvas } from '../features/simulation/SimulationCanvas';
import { DebugOverlay, Hud } from '../features/simulation/Hud';
import { Minimap } from '../features/simulation/Minimap';
import { PauseOverlay } from '../features/simulation/Overlays';
import { GarageMenu, type DriveSetup } from '../features/simulation/GarageMenu';
import { HelpPanel, MissionPanel, MissionResult, ArrestOverlay,
  WreckedOverlay, BatteryEmptyOverlay, PoliceBanner, TicketOverlay, ViolationsPanel } from '../features/simulation/DriveExtras';
import { downloadText } from '../utils/download';
import { RulesManual } from '../features/simulation/RulesManual';
import { useNavigate } from 'react-router-dom';
import { BackMonitorPanel } from '../features/simulation/BackMonitor';
import { exitFullscreen, toggleFullscreen } from '../utils/fullscreen';
import { codebookCsv, fileSafe, loadSessionLog, rowsToCsv, saveSessionRow, sessionRow, useResearch } from '../simulation/telemetry/research';

const SETUP_KEY = 'michi.setup';
const IN_DRIVE_KEY = 'michi.inDrive';
const IN_DRIVE_PHASES: string[] = ['driving', 'paused', 'wrecked', 'battery_empty', 'arrested', 'lesson_result', 'mission_result', 'test_result', 'hazard_result'];
const DEFAULT_SETUP: DriveSetup = {
  mapId: DRIVING_SCHOOL_MAP.id,
  mode: 'free',
  vehicleId: 'compact-rhd',
  color: VEHICLES_BY_ID['compact-rhd'].colors[0].hex,
  traffic: FREE_DRIVE.traffic.density,
  pedestrians: FREE_DRIVE.pedestrians.density,
  environment: FREE_DRIVE.environment,
  penaltyFeedback: FREE_DRIVE.rules.feedback === 'notice',
  situations: 'some',
};

function loadSetup(): DriveSetup {
  try {
    const raw = localStorage.getItem(SETUP_KEY);
    if (raw) {
      const s = { ...DEFAULT_SETUP, ...JSON.parse(raw) } as DriveSetup;
      // Older saved setups stored a bare mission id.
      if (MISSIONS_BY_ID[s.mode]) s.mode = `mission:${s.mode}`;
      if (!MAPS[s.mapId]) s.mapId = DEFAULT_SETUP.mapId;
      const okMode =
        s.mode === 'free' ||
        s.mode === 'random' ||
        (s.mode.startsWith('mission:') && MISSIONS_BY_ID[s.mode.slice(8)]?.mapId === s.mapId) ||
        (s.mode.startsWith('lesson:') && LESSONS_BY_ID[s.mode.slice(7)] && s.mapId === DRIVING_SCHOOL_MAP.id) ||
        (s.mode === 'hazard' && s.mapId !== DRIVING_SCHOOL_MAP.id) ||
        testMinutes(s.mode) !== null;
      if (!okMode) s.mode = 'free';
      // A lesson that is still locked: go to the one the student has reached.
      const saved = s.mode.startsWith('lesson:') ? LESSONS_BY_ID[s.mode.slice(7)] : undefined;
      if (saved && !isOpen(saved)) s.mode = `lesson:${currentLesson().id}`;
      if (VEHICLES_BY_ID[s.vehicleId]) return s;
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_SETUP;
}

/** Minutes of a "Test my driving" mode ('test:2' / 'test:5'), else null. */
function testMinutes(mode: string): TestMinutes | null {
  const m = Number(mode.startsWith('test:') ? mode.slice(5) : NaN);
  return (TEST_DURATIONS as readonly number[]).includes(m) ? (m as TestMinutes) : null;
}

function scenarioFrom(setup: DriveSetup, spawnSeed: number): ScenarioConfig {
  const test = testMinutes(setup.mode);
  if (test) {
    // The test uses the same streets, traffic and conditions as practice, with no lesson or mission;
    // only the countdown and the scoring are added. Conditions stay fixed during the test.
    const practice = scenarioFrom({ ...setup, mode: 'free' }, spawnSeed);
    return {
      ...practice,
      id: `test-${test}min`,
      name: `${tr('Test my driving', '運転技能チェック')} · ${test} ${tr('min', '分')}`,
      skillTest: { durationS: test * 60 },
      // Everybody is tested on the same thing: driving, without surprises.
      situations: 'none',
      police: setup.mapId === DRIVING_SCHOOL_MAP.id ? NO_POLICE : DEFAULT_POLICE,
      allowEnvironmentChange: false,
    };
  }
  if (setup.mode === 'hazard') {
    // Ordinary driving with enough traffic and people around for hazards to come as a surprise.
    const practice = scenarioFrom({ ...setup, mode: 'free' }, spawnSeed);
    const some = (d: ScenarioConfig['traffic']['density']) => (d === 'none' || d === 'low' ? 'medium' : d);
    return {
      ...practice,
      id: 'hazard-reaction',
      name: tr('Reaction test', '危険反応テスト'),
      hazardTest: true,
      situations: 'none',
      traffic: { ...practice.traffic, density: some(practice.traffic.density) },
      pedestrians: { ...practice.pedestrians, density: some(practice.pedestrians.density) },
      police: NO_POLICE,
      allowEnvironmentChange: false,
    };
  }
  const mission = setup.mode === 'random' ? randomMission(setup.mapId, spawnSeed) : setup.mode.startsWith('mission:') ? MISSIONS_BY_ID[setup.mode.slice(8)] : undefined;
  // 'none' in the menu also switches them off in missions; otherwise a mission may ask for more.
  const situations = setup.situations === 'none' ? 'none' : (mission?.situations ?? setup.situations ?? 'some');
  const lesson = setup.mode.startsWith('lesson:') ? LESSONS_BY_ID[setup.mode.slice(7)] : undefined;
  const school = setup.mapId === DRIVING_SCHOOL_MAP.id;
  if (school) {
    const practice: ScenarioConfig = {
      ...FREE_DRIVE,
      id: lesson ? `lesson-${lesson.id}` : 'school-practice',
      name: lesson ? `${tr('Lesson', '教習')}: ${tr(lesson.title, lesson.titleJa)}` : tr('Free practice (driving school)', '自由練習（教習所）'),
      mapId: lesson?.mapId ?? setup.mapId,
      vehicleId: setup.vehicleId,
      transmission: setup.transmission ?? 'AT',
      vehicleColor: setup.color,
      // No police on the course. Pedestrians and other 教習車 follow the user's Conditions choices (capped at medium).
      traffic: { density: lesson ? (setup.traffic === 'none' ? 'none' : lesson.traffic) : setup.traffic === 'high' ? 'medium' : setup.traffic, profileMix: { conservative: 0.8, normal: 0.2, aggressive: 0 } },
      pedestrians: { ...FREE_DRIVE.pedestrians, density: lesson?.pedestrians ?? (setup.pedestrians === 'high' ? 'medium' : setup.pedestrians) },
      // Lessons run in clear daylight so scores are comparable between students.
      environment: lesson ? (lesson.environment ?? { timeOfDay: 'day', weather: 'clear' }) : setup.environment,
      rules: { ...FREE_DRIVE.rules, feedback: setup.penaltyFeedback ? 'notice' : 'none' },
      police: NO_POLICE,
      spawnMode: lesson ? 'fixed' : 'random',
      spawnSeed,
      // Lessons keep the same traffic every time; everything else is new in each drive.
      seed: lesson ? FREE_DRIVE.seed : spawnSeed,
      situations: lesson ? 'none' : situations,
      lessonId: lesson?.id,
      allowEnvironmentChange: !lesson,
    };
    if (!mission) return practice;
    return {
      ...practice,
      id: `mission-${mission.id}`,
      name: `${tr('Mission', 'ミッション')}: ${tr(mission.title, mission.titleJa)}`,
      environment: mission.environment,
      traffic: { ...practice.traffic, density: setup.traffic === 'none' ? 'none' : mission.traffic },
      pedestrians: { ...practice.pedestrians, density: setup.pedestrians === 'none' ? 'none' : mission.pedestrians },
      mission,
      allowEnvironmentChange: false,
    };
  }
  const base: ScenarioConfig = {
    ...FREE_DRIVE,
    mapId: setup.mapId,
    vehicleId: setup.vehicleId,
    transmission: setup.transmission ?? 'AT',
    vehicleColor: setup.color,
    traffic: { ...FREE_DRIVE.traffic, density: setup.traffic },
    pedestrians: { ...FREE_DRIVE.pedestrians, density: setup.pedestrians },
    environment: setup.environment,
    rules: { ...FREE_DRIVE.rules, feedback: setup.penaltyFeedback ? 'notice' : 'none' },
    // A different random start every session; the seed is logged so it can be replayed.
    spawnMode: 'random',
    spawnSeed,
    seed: spawnSeed,
    situations,
    name: tr('Free drive', '自由走行'),
  };
  if (!mission) return base;
  return {
    ...base,
    id: `mission-${mission.id}`,
    name: `${tr('Mission', 'ミッション')}: ${tr(mission.title, mission.titleJa)}`,
    environment: mission.environment,
    traffic: { ...base.traffic, density: mission.traffic },
    pedestrians: { ...base.pedestrians, density: mission.pedestrians },
    mission,
    police: DEFAULT_POLICE,
    allowEnvironmentChange: false,
  };
}

const TIMES: TimeOfDay[] = ['morning', 'day', 'afternoon', 'dusk', 'night'];
const WEATHERS: Weather[] = ['clear', 'rain', 'snow', 'fog'];

export function DrivePage() {
  const [sessionKey, setSessionKey] = useState(0);
  const [setup, setSetup] = useState<DriveSetup>(loadSetup);
  const [spawnSeed, setSpawnSeed] = useState(() => (Math.random() * 2 ** 31) >>> 0);
  const scenario = useMemo(() => scenarioFrom(setup, spawnSeed), [setup, spawnSeed]);
  // The title follows the UI language without rebuilding the engine.
  const lang = useLang();
  const scenarioName = useMemo(() => scenarioFrom(setup, spawnSeed).name, [setup, spawnSeed, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const phase = useSimStore((s) => s.phase);
  const showDebug = useSimStore((s) => s.showDebug);
  const showManual = useSimStore((s) => s.showManual);
  const school = setup.mapId === DRIVING_SCHOOL_MAP.id;
  const environment = useSimStore((s) => s.environment);
  const voice = useSettings((s) => s.voice);
  const sound = useSettings((s) => s.sound);
  useEffect(() => setVoiceVolume(sound.enabled ? sound.voiceVolume * Math.min(1, sound.volume * 1.25) : 0), [sound]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  // A fresh engine whenever the session restarts or its configuration changes (garage only).
  const engine = useMemo(() => new SimulationEngine(scenario), [scenario, sessionKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // A page refresh during a drive goes straight back into the drive (same setup) instead of the
  // menu. The flag lives in this tab's sessionStorage and is cleared when the driver goes to the
  // garage, ends the drive or leaves for the home page.
  const [resume] = useState(() => {
    try {
      return sessionStorage.getItem(IN_DRIVE_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (resume) useSimStore.getState().setPhase('driving');
  }, [resume]);
  useEffect(() => {
    try {
      if (IN_DRIVE_PHASES.includes(phase)) sessionStorage.setItem(IN_DRIVE_KEY, '1');
      else if (phase === 'briefing' || phase === 'ended') sessionStorage.removeItem(IN_DRIVE_KEY);
    } catch {
      /* ignore */
    }
  }, [phase]);

  useEffect(() => {
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
    } catch {
      /* ignore */
    }
  }, [setup]);

  useEffect(() => {
    const st = useSimStore.getState();
    st.setDestinationId(engine.destination?.id ?? null);
    st.setEnvironment(engine.environment);
    st.setMission(null);
    if (import.meta.env.DEV) (window as unknown as { __michi?: SimulationEngine }).__michi = engine;
  }, [engine]);

  const cycleCamera = useCallback(() => {
    const s = useSimStore.getState();
    // On foot the key switches the walker's view only: the vehicle keeps the view it was left with.
    if (engine.walker) return s.setFootEyes(!s.footEyes);
    s.setCameraMode(nextCamera(s.cameraMode, (engine.params.kind ?? 'car') === 'car'));
  }, [engine]);

  const applyEnvironment = useCallback(
    (env: EnvironmentConfig) => {
      engine.setEnvironment(env);
      useSimStore.getState().setEnvironment({ ...engine.environment });
    },
    [engine],
  );

  const onActionRef = useRef<(a: ControlAction) => void>(() => undefined);
  const onAction = useCallback(
    (a: ControlAction) => {
      const s = useSimStore.getState();
      const driving = s.phase === 'driving';
      const env = engine.environment;
      switch (a) {
        case 'pause':
          if (driving) s.setPhase('paused');
          else if (s.phase === 'paused') s.setPhase('driving');
          break;
        case 'camera':
          if (driving || s.phase === 'paused') cycleCamera();
          break;
        case 'reset':
          if (driving) engine.resetVehicle();
          break;
        case 'debug':
          s.toggleDebug();
          break;
        case 'indicator_left':
          if (driving) engine.toggleIndicator('left');
          break;
        case 'indicator_right':
          if (driving) engine.toggleIndicator('right');
          break;
        case 'map':
          s.toggleMap();
          break;
        case 'time_of_day':
          if (driving && scenario.allowEnvironmentChange)
            applyEnvironment({ ...env, timeOfDay: TIMES[(TIMES.indexOf(env.timeOfDay) + 1) % TIMES.length] });
          break;
        case 'weather':
          if (driving && scenario.allowEnvironmentChange)
            applyEnvironment({ ...env, weather: WEATHERS[(WEATHERS.indexOf(env.weather) + 1) % WEATHERS.length] });
          break;
        case 'violations':
          if (s.phase !== 'briefing') s.toggleViolations();
          break;
        case 'help':
          if (s.phase !== 'briefing') s.toggleHelp();
          break;
        case 'manual':
          if (s.showManual) s.setManual(false);
          else if (driving || s.phase === 'paused' || s.phase === 'briefing') {
            if (driving) s.setPhase('paused');
            s.setManual(true);
          }
          break;
        case 'mute': {
          const st = useSettings.getState();
          st.setSound({ enabled: !st.sound.enabled });
          break;
        }
        case 'interact':
          if (driving) {
            const why = engine.interact();
            if (why) s.pushPrompt({ key: 'stay', icon: '🚗', tone: 'info', ...why });
          }
          break;
        case 'seatbelt':
          // F fastens the belt during the start-up routine; otherwise it gets you out, in, and acts in a shop.
          if (engine.walker || !engine.startup || engine.startup.complete) onActionRef.current('interact');
          else if (driving) engine.startupAction(a);
          break;
        case 'ignition':
        case 'shift':
          if (driving) engine.startupAction(a);
          break;
        case 'headlights':
          if (driving) engine.toggleHeadlights();
          break;
        case 'high_beam':
          if (driving) engine.toggleHighBeam();
          break;
        case 'shift_up':
          if (driving) engine.shift(1);
          break;
        case 'shift_down':
          if (driving) engine.shift(-1);
          break;
        case 'reverse':
          if (driving) engine.toggleReverse();
          break;
        case 'recharge':
          if (driving) engine.rechargeBattery();
          break;
        case 'rear_camera':
          if (driving) useSimStore.getState().toggleRearCam();
          break;
        case 'fullscreen':
          void toggleFullscreen();
          break;
        case 'autostart':
          if (engine.walker) onActionRef.current('interact');
          else if (driving) engine.autoStart();
          break;
      }
    },
    [engine, cycleCamera, applyEnvironment, scenario.allowEnvironmentChange],
  );

  useEffect(() => {
    onActionRef.current = onAction;
  }, [onAction]);
  const keyboard = useMemo(() => new KeyboardControls(onAction), [onAction]);
  const touch = useTouchDevice();
  useEffect(() => useSimStore.getState().setTouch(touch), [touch]);
  const phone = usePhoneLayout(touch);
  useEffect(() => useSimStore.getState().setCompact(phone), [phone]);
  useEffect(() => {
    keyboard.attach();
    engine.setControls(keyboard.state);
    return () => keyboard.detach();
  }, [keyboard, engine]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden && useSimStore.getState().phase === 'driving') useSimStore.getState().setPhase('paused');
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Leaving full screen in the middle of a drive (Esc in browsers without keyboard lock) pauses it.
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement && useSimStore.getState().phase === 'driving') useSimStore.getState().setPhase('paused');
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const navigate = useNavigate();

  const restart = (toGarage: boolean) => {
    logDrive(engine, setup.vehicleId);
    setSummary(null);
    setSessionId(crypto.randomUUID());
    useSimStore.getState().resetSession();
    if (!toGarage) useSimStore.getState().setPhase('driving');
    setSpawnSeed((Math.random() * 2 ** 31) >>> 0);
    setSessionKey((k) => k + 1);
  };

  // Every finished lesson, test, mission or drive goes into the learner's record (progress report).
  useEffect(() => {
    if (['wrecked', 'arrested', 'lesson_result', 'mission_result', 'test_result'].includes(phase)) logDrive(engine, setup.vehicleId);
  }, [phase, engine, setup.vehicleId]);

  const research = useResearch();
  const endSession = () => {
    engine.endSkillTest('quit');
    logDrive(engine, setup.vehicleId);
    useSimStore.getState().setPhase('ended');
    const sum = summarise(engine.telemetry.samples, engine.events.events);
    setSummary(sum);
    // Every finished drive is kept in this browser's session log (Results → "All sessions CSV").
    const env = scenario.environment;
    const L = engine.lesson;
    const ended = new Date();
    saveSessionRow(
      sessionRow(
        {
          session_id: sessionId,
          participant_id: research.participantId,
          condition: research.condition,
          notes: research.notes,
          started_at_utc: new Date(ended.getTime() - sum.duration_s * 1000).toISOString(),
          ended_at_utc: ended.toISOString(),
          map_id: engine.map.id,
          mode: setup.mode,
          vehicle_id: setup.vehicleId,
          transmission: setup.transmission ?? 'AT',
          time_of_day: env.timeOfDay,
          darkness: envDarkness(env),
          weather: env.weather,
          weather_intensity: envIntensity(env),
          street_lights: envStreetLights(env),
          traffic: scenario.traffic.density,
          pedestrians: scenario.pedestrians.density,
          lesson_score: L ? L.score : null,
          lesson_passed: L ? (L.status === 'passed' ? 1 : 0) : null,
          reaction_median_s: engine.hazardTest?.medianReactionS ?? null,
          hazard_collisions: engine.hazardTest ? engine.hazardTest.records.filter((r) => r.outcome === 'collision').length : null,
          test_score: engine.skillTestResult()?.score ?? null,
          mission_status: engine.mission ? engine.mission.result(engine.penalties.points).status : null,
          simulation_version: SIMULATION_VERSION,
        },
        sum,
      ),
    );
  };

  const pid = fileSafe(research.participantId);
  const fileBase = `michi_${pid ? `${pid}_` : ''}${scenario.id}_${sessionId.slice(0, 8)}`;
  const metadata = () => ({
    session_id: sessionId,
    participant_id: research.participantId || null,
    condition: research.condition || null,
    notes: research.notes || null,
    scenario,
    final_environment: engine.environment,
    mission_result: engine.mission ? engine.mission.result(engine.penalties.points) : null,
    skill_test_result: engine.skillTestResult(),
    hazard_test: engine.hazardTest?.records ?? null,
    map_id: engine.map.id,
    vehicle: engine.params,
    simulation_version: SIMULATION_VERSION,
    physics_hz: PHYSICS_HZ,
    telemetry_hz: engine.telemetry.sampleHz,
    random_seed: scenario.seed,
    spawn: { mode: scenario.spawnMode, seed: scenario.spawnSeed, ...engine.spawn },
    map_dressing_seed: engine.map.dressingSeed,
    ai_vehicles: engine.traffic.agents.map((a) => ({ id: a.id, style: a.style, profile: a.profile.name })),
    pedestrians: engine.pedestrians.peds.map((p) => ({ id: p.id, kind: p.kind })),
    units: { length: 'm', speed: 'm/s (columns suffixed _kmh are km/h)', angle: 'rad (heading_deg in degrees)', time: 's (simulation time)', money: 'JPY' },
    coordinate_system: 'Y-up, right-handed; ground plane X/Z; north = -Z, east = +X; yaw 0 faces +Z, positive yaw = left turn',
    exported_at_utc: new Date().toISOString(),
    summary,
  });

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-950">
      <WheelBanner />
      {phase === 'briefing' ? (
        <GarageMenu setup={setup} onSetup={setSetup} onStart={() => useSimStore.getState().setPhase('driving')} onManual={() => useSimStore.getState().setManual(true)} />
      ) : (
        <SimulationCanvas key={sessionKey} engine={engine} onAction={(a) => onAction(a)} />
      )}
      {(phase === 'driving' || phase === 'paused') && (
        <>
          <Hud
            kind={engine.params.kind}
            scenarioName={scenarioName}
            onPause={() => useSimStore.getState().setPhase('paused')}
            showPenalties={scenario.rules.penaltiesEnabled && scenario.rules.feedback === 'notice'}
          />
          <MissionPanel />
          {engine.skillTest && <TestPanel engine={engine} />}
          {engine.hazardTest && <HazardPanel engine={engine} />}
          <BackMonitorPanel />
          {engine.lesson && <InstructorPanel engine={engine} voice={voice} />}
          <OnFootPanel engine={engine} voice={voice} onAct={() => onAction('interact')} />
          <PoliceBanner />
          <TicketOverlay engine={engine} />
          <Minimap engine={engine} />
          <ViolationsPanel engine={engine} />
          <HelpPanel />
          {touch && phase === 'driving' && <TouchControls raw={keyboard.state} engine={engine} onAction={onAction} />}
        </>
      )}
      {showDebug && phase !== 'briefing' && <DebugOverlay />}
      {phase === 'paused' && (
        <PauseOverlay
          onResume={() => useSimStore.getState().setPhase('driving')}
          onReset={() => {
            engine.resetVehicle();
            useSimStore.getState().setPhase('driving');
          }}
          onCamera={cycleCamera}
          onEnd={endSession}
          environment={environment}
          onEnvironment={scenario.allowEnvironmentChange ? applyEnvironment : null}
          onManual={() => useSimStore.getState().setManual(true)}
          onExitGarage={() => restart(true)}
          onExitHome={() => {
            void exitFullscreen();
            try {
              sessionStorage.removeItem(IN_DRIVE_KEY);
            } catch {
              /* ignore */
            }
            useSimStore.getState().resetSession();
            navigate('/');
          }}
        />
      )}
      {showManual && <RulesManual initial={school ? 'school' : 'town'} onClose={() => useSimStore.getState().setManual(false)} />}
      {phase === 'battery_empty' && (
        <BatteryEmptyOverlay
          onRecharge={() => {
            engine.refillBattery();
            useSimStore.getState().setPhase('driving');
          }}
          onContinue={() => useSimStore.getState().setPhase('driving')}
          onSummary={endSession}
        />
      )}
      {phase === 'wrecked' && <WreckedOverlay collisions={engine.collisionCount} kind={engine.params.kind} onRestart={() => restart(false)} onGarage={() => restart(true)} onSummary={endSession} />}
      {phase === 'arrested' && <ArrestOverlay onRestart={() => restart(false)} onGarage={() => restart(true)} />}
      {phase === 'lesson_result' && (
        <LessonResult
          engine={engine}
          onRetry={() => restart(false)}
          onMenu={() => restart(true)}
          onSummary={endSession}
          next={(() => {
            const i = COURSE.findIndex((l) => `lesson:${l.id}` === setup.mode);
            const next = i < 0 ? undefined : COURSE[i + 1];
            if (!next) return null;
            return () => {
              setSetup({ ...setup, mode: `lesson:${next.id}` });
              restart(false);
            };
          })()}
        />
      )}
      {phase === 'test_result' && (
        <TestResultOverlay
          engine={engine}
          minutes={testMinutes(setup.mode) ?? 2}
          mapName={school ? tr('driving school', '教習所') : tr(engine.map.style === 'city' ? 'city' : engine.map.style === 'country' ? 'countryside' : 'town', engine.map.style === 'city' ? '大都市' : engine.map.style === 'country' ? '田舎' : '街')}
          onRetry={() => restart(false)}
          onMenu={() => restart(true)}
          onSummary={endSession}
          onOther={(m) => {
            setSetup({ ...setup, mode: `test:${m}` });
            restart(false);
          }}
        />
      )}
      {phase === 'hazard_result' && engine.hazardTest && <HazardResult engine={engine} onRetry={() => restart(false)} onMenu={() => restart(true)} onSummary={endSession} />}
      {phase === 'mission_result' && <MissionResult engine={engine} onRetry={() => restart(false)} onMenu={() => restart(true)} onSummary={endSession} />}
      {phase === 'ended' && summary && (
        <ResultsDashboard
          engine={engine}
          summary={summary}
          title={scenarioName}
          onRestart={() => restart(true)}
          downloads={{
            telemetry: () => downloadText(`${fileBase}_telemetry.csv`, samplesToCsv(engine.telemetry.samples), 'text/csv'),
            events: () => downloadText(`${fileBase}_events.csv`, eventsToCsv(engine.events.events), 'text/csv'),
            metadata: () => downloadText(`${fileBase}_metadata.json`, JSON.stringify(metadata(), null, 2), 'application/json'),
            summaryCsv: (report) => downloadText(`${fileBase}_summary.csv`, summaryToCsv(summary, report), 'text/csv'),
            codebook: () => downloadText('michi_codebook.csv', codebookCsv(), 'text/csv'),
            allSessions: () => downloadText(`michi_sessions_${new Date().toISOString().slice(0, 10)}.csv`, rowsToCsv(loadSessionLog()), 'text/csv'),
            pdf: async (report, root, outcome) => {
              const { makePdfReport } = await import('../features/results/pdfReport');
              const bytes = await makePdfReport({ engine, summary, report, root, title: scenarioName, outcome, t: tr });
              downloadText(`${fileBase}_report.pdf`, bytes, 'application/pdf');
            },
          }}
        />
      )}
    </div>
  );
}
