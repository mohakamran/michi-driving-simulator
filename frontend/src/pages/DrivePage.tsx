import { useCallback, useEffect, useMemo, useState } from 'react';
import { SimulationEngine, SIMULATION_VERSION, PHYSICS_HZ } from '../simulation/engine/SimulationEngine';
import { FREE_DRIVE, type EnvironmentConfig, type ScenarioConfig } from '../simulation/scenarios/types';
import { KeyboardControls, type ControlAction } from '../simulation/controls/KeyboardControls';
import { CAMERA_MODES } from '../simulation/cameras/CameraRig';
import { samplesToCsv } from '../simulation/telemetry/TelemetryRecorder';
import { eventsToCsv, summarise, type SessionSummary } from '../simulation/telemetry/summary';
import { useSimStore } from '../stores/simStore';
import { SimulationCanvas } from '../features/simulation/SimulationCanvas';
import { DebugOverlay, Hud } from '../features/simulation/Hud';
import { Minimap } from '../features/simulation/Minimap';
import { BriefingOverlay, PauseOverlay, SummaryOverlay, type SessionSetup } from '../features/simulation/Overlays';
import { downloadText } from '../utils/download';

const DEFAULT_SETUP: SessionSetup = {
  traffic: FREE_DRIVE.traffic.density,
  pedestrians: FREE_DRIVE.pedestrians.density,
  environment: FREE_DRIVE.environment,
  penaltyFeedback: FREE_DRIVE.rules.feedback === 'notice',
};

function scenarioFrom(setup: SessionSetup): ScenarioConfig {
  return {
    ...FREE_DRIVE,
    traffic: { ...FREE_DRIVE.traffic, density: setup.traffic },
    pedestrians: { ...FREE_DRIVE.pedestrians, density: setup.pedestrians },
    environment: setup.environment,
    rules: { ...FREE_DRIVE.rules, feedback: setup.penaltyFeedback ? 'notice' : 'none' },
  };
}

export function DrivePage() {
  const [sessionKey, setSessionKey] = useState(0);
  const [setup, setSetup] = useState<SessionSetup>(DEFAULT_SETUP);
  const scenario = useMemo(() => scenarioFrom(setup), [setup]);
  // A new engine whenever the session restarts or its configuration changes (only possible in the briefing).
  const engine = useMemo(() => new SimulationEngine(scenario), [scenario, sessionKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const phase = useSimStore((s) => s.phase);
  const showDebug = useSimStore((s) => s.showDebug);
  const environment = useSimStore((s) => s.environment);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [sessionId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    const st = useSimStore.getState();
    if (st.phase !== 'briefing') st.resetSession();
    st.setDestinationId(null);
    st.setEnvironment(engine.environment);
    // Development-only handle for debugging in the browser console.
    if (import.meta.env.DEV) (window as unknown as { __michi?: SimulationEngine }).__michi = engine;
  }, [engine]);

  const cycleCamera = useCallback(() => {
    const s = useSimStore.getState();
    s.setCameraMode(CAMERA_MODES[(CAMERA_MODES.indexOf(s.cameraMode) + 1) % CAMERA_MODES.length]);
  }, []);

  const applyEnvironment = useCallback(
    (env: EnvironmentConfig) => {
      engine.setEnvironment(env);
      useSimStore.getState().setEnvironment({ ...engine.environment });
    },
    [engine],
  );

  const onAction = useCallback(
    (a: ControlAction) => {
      const s = useSimStore.getState();
      const driving = s.phase === 'driving';
      if (a === 'pause') {
        if (driving) s.setPhase('paused');
        else if (s.phase === 'paused') s.setPhase('driving');
      } else if (a === 'camera' && (driving || s.phase === 'paused')) cycleCamera();
      else if (a === 'reset' && driving) engine.resetVehicle();
      else if (a === 'debug') s.toggleDebug();
      else if (a === 'indicator_left' && driving) engine.toggleIndicator('left');
      else if (a === 'indicator_right' && driving) engine.toggleIndicator('right');
      else if (a === 'map') s.toggleMap();
    },
    [engine, cycleCamera],
  );

  const keyboard = useMemo(() => new KeyboardControls(onAction), [onAction]);
  useEffect(() => {
    keyboard.attach();
    engine.setControls(keyboard.state);
    return () => keyboard.detach();
  }, [keyboard, engine]);

  // Auto-pause when the tab is hidden so time does not jump and keys cannot stick.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && useSimStore.getState().phase === 'driving') useSimStore.getState().setPhase('paused');
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const endSession = () => {
    useSimStore.getState().setPhase('ended');
    setSummary(summarise(engine.telemetry.samples, engine.events.events));
  };

  const fileBase = `michi_${scenario.id}_${sessionId.slice(0, 8)}`;
  const metadata = () => ({
    session_id: sessionId,
    participant_id: null,
    scenario,
    final_environment: engine.environment,
    map_id: engine.map.id,
    vehicle: engine.params,
    simulation_version: SIMULATION_VERSION,
    physics_hz: PHYSICS_HZ,
    telemetry_hz: engine.telemetry.sampleHz,
    random_seed: scenario.seed,
    map_dressing_seed: engine.map.dressingSeed,
    ai_vehicles: engine.traffic.agents.map((a) => ({ id: a.id, style: a.style, profile: a.profile.name })),
    pedestrians: engine.pedestrians.peds.length,
    units: { length: 'm', speed: 'm/s (columns suffixed _kmh are km/h)', angle: 'rad (heading_deg in degrees)', time: 's (simulation time)', money: 'JPY' },
    coordinate_system: 'Y-up, right-handed; ground plane X/Z; north = -Z, east = +X; yaw 0 faces +Z, positive yaw = left turn',
    exported_at_utc: new Date().toISOString(),
    summary,
  });

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-900">
      <SimulationCanvas key={sessionKey} engine={engine} />
      {phase !== 'briefing' && phase !== 'ended' && (
        <>
          <Hud
            scenarioName={scenario.name}
            onPause={() => useSimStore.getState().setPhase('paused')}
            showPenalties={scenario.rules.penaltiesEnabled && scenario.rules.feedback === 'notice'}
          />
          <Minimap engine={engine} />
        </>
      )}
      {showDebug && <DebugOverlay />}
      {phase === 'briefing' && (
        <BriefingOverlay
          setup={setup}
          onSetup={(s) => {
            setSetup(s);
            useSimStore.getState().setEnvironment(s.environment);
          }}
          onStart={() => useSimStore.getState().setPhase('driving')}
        />
      )}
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
        />
      )}
      {phase === 'ended' && summary && (
        <SummaryOverlay
          summary={summary}
          onDownloadTelemetry={() => downloadText(`${fileBase}_telemetry.csv`, samplesToCsv(engine.telemetry.samples), 'text/csv')}
          onDownloadEvents={() => downloadText(`${fileBase}_events.csv`, eventsToCsv(engine.events.events), 'text/csv')}
          onDownloadMetadata={() => downloadText(`${fileBase}_metadata.json`, JSON.stringify(metadata(), null, 2), 'application/json')}
          onRestart={() => {
            setSummary(null);
            useSimStore.getState().resetSession();
            setSessionKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
