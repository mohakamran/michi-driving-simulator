import { useCallback, useEffect, useMemo, useState } from 'react';
import { SimulationEngine, SIMULATION_VERSION, PHYSICS_HZ } from '../simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../simulation/scenarios/types';
import { KeyboardControls, type ControlAction } from '../simulation/controls/KeyboardControls';
import { CAMERA_MODES } from '../simulation/cameras/CameraRig';
import { samplesToCsv } from '../simulation/telemetry/TelemetryRecorder';
import { eventsToCsv, summarise, type SessionSummary } from '../simulation/telemetry/summary';
import { useSimStore } from '../stores/simStore';
import { SimulationCanvas } from '../features/simulation/SimulationCanvas';
import { DebugOverlay, Hud } from '../features/simulation/Hud';
import { BriefingOverlay, PauseOverlay, SummaryOverlay } from '../features/simulation/Overlays';
import { downloadText } from '../utils/download';

export function DrivePage() {
  const [sessionKey, setSessionKey] = useState(0);
  const engine = useMemo(() => new SimulationEngine(FREE_DRIVE), [sessionKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const phase = useSimStore((s) => s.phase);
  const showDebug = useSimStore((s) => s.showDebug);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [sessionId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    useSimStore.getState().resetSession();
    // Development-only handle for debugging in the browser console.
    if (import.meta.env.DEV) (window as unknown as { __michi?: SimulationEngine }).__michi = engine;
  }, [engine]);

  const cycleCamera = useCallback(() => {
    const s = useSimStore.getState();
    s.setCameraMode(CAMERA_MODES[(CAMERA_MODES.indexOf(s.cameraMode) + 1) % CAMERA_MODES.length]);
  }, []);

  const onAction = useCallback(
    (a: ControlAction) => {
      const s = useSimStore.getState();
      if (a === 'pause') {
        if (s.phase === 'driving') s.setPhase('paused');
        else if (s.phase === 'paused') s.setPhase('driving');
      } else if (a === 'camera' && (s.phase === 'driving' || s.phase === 'paused')) cycleCamera();
      else if (a === 'reset' && s.phase === 'driving') engine.resetVehicle();
      else if (a === 'debug') s.toggleDebug();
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

  const fileBase = `michi_${FREE_DRIVE.id}_${sessionId.slice(0, 8)}`;
  const metadata = () => ({
    session_id: sessionId,
    participant_id: null,
    scenario: FREE_DRIVE,
    map_id: engine.map.id,
    vehicle: engine.params,
    simulation_version: SIMULATION_VERSION,
    physics_hz: PHYSICS_HZ,
    telemetry_hz: engine.telemetry.sampleHz,
    random_seed: FREE_DRIVE.seed,
    map_dressing_seed: engine.map.dressingSeed,
    units: { length: 'm', speed: 'm/s (columns suffixed _kmh are km/h)', angle: 'rad (heading_deg in degrees)', time: 's (simulation time)' },
    coordinate_system: 'Y-up, right-handed; ground plane X/Z; north = -Z, east = +X; yaw 0 faces +Z, positive yaw = left turn',
    exported_at_utc: new Date().toISOString(),
    summary,
  });

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-900">
      <SimulationCanvas key={sessionKey} engine={engine} />
      {phase !== 'briefing' && phase !== 'ended' && (
        <Hud scenarioName={FREE_DRIVE.name} onPause={() => useSimStore.getState().setPhase('paused')} />
      )}
      {showDebug && <DebugOverlay />}
      {phase === 'briefing' && <BriefingOverlay onStart={() => useSimStore.getState().setPhase('driving')} />}
      {phase === 'paused' && (
        <PauseOverlay
          onResume={() => useSimStore.getState().setPhase('driving')}
          onReset={() => {
            engine.resetVehicle();
            useSimStore.getState().setPhase('driving');
          }}
          onCamera={cycleCamera}
          onEnd={endSession}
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
            setSessionKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
