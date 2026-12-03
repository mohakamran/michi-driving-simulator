/** Mission reward points, kept in this browser only: best per mission and a running total. */
export interface MissionRecords {
  best: Record<string, number>;
  total: number;
  completed: number;
}

const KEY = 'michi.missions.rewards';

export function loadMissionRecords(): MissionRecords {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<MissionRecords>;
    return { best: r.best ?? {}, total: r.total ?? 0, completed: r.completed ?? 0 };
  } catch {
    return { best: {}, total: 0, completed: 0 };
  }
}

/** Add a completed run's reward to the total; returns whether it beat the mission's best. */
export function saveMissionReward(id: string, points: number): { newBest: boolean; records: MissionRecords } {
  const r = loadMissionRecords();
  const newBest = points > (r.best[id] ?? -1);
  if (newBest) r.best[id] = points;
  r.total += points;
  r.completed += 1;
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    /* storage full or blocked: keep playing */
  }
  return { newBest, records: r };
}
