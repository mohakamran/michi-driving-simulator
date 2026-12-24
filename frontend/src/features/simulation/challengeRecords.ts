import type { Rank } from '../../simulation/lessons/lessons';

/** Best challenge results, kept in this browser only. */
export interface ChallengeRecord {
  rank: Rank;
  timeS: number;
  score: number;
}

const KEY = 'michi.challenges.best';
const ORDER: Rank[] = ['S', 'A', 'B', 'C'];

export function loadChallengeRecords(): Record<string, ChallengeRecord> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, ChallengeRecord>;
  } catch {
    return {};
  }
}

/** Store a result if it beats the previous best (better rank, then faster time). Returns true for a new best. */
export function saveChallengeRecord(id: string, rec: ChallengeRecord): boolean {
  const all = loadChallengeRecords();
  const old = all[id];
  const better = !old || ORDER.indexOf(rec.rank) < ORDER.indexOf(old.rank) || (rec.rank === old.rank && rec.timeS < old.timeS);
  if (!better) return false;
  all[id] = rec;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: keep playing */
  }
  return true;
}

export const RANK_COLOUR: Record<Rank, string> = { S: 'text-amber-300', A: 'text-emerald-300', B: 'text-brand-300', C: 'text-slate-300' };
