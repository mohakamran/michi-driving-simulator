import { useState, type ReactNode } from 'react';
import { RULES } from '../../simulation/rules/japaneseRules';
import { DEFAULT_POLICE } from '../../simulation/police/PoliceSystem';

type Section = 'town' | 'police' | 'school';

function H({ children }: { children: ReactNode }) {
  return <h3 className="mt-5 mb-2 text-sm font-semibold tracking-wide text-slate-900">{children}</h3>;
}

function List({ items }: { items: [string, string][] }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {items.map(([ja, en]) => (
        <li key={ja} className="flex gap-2">
          <span className="text-slate-400">•</span>
          <span>
            <span className="font-medium">{ja}</span> <span className="text-slate-600">— {en}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const TOWN_RULES: [string, string][] = [
  ['左側通行', 'Drive on the left. Keep to the left lane except to overtake or turn right.'],
  ['速度制限', 'Obey the posted limit (shown on the HUD): main road 50, collector 40, residential 30 km/h.'],
  ['スクールゾーン 20km/h', 'Around the elementary school the limit is 20 km/h with zero tolerance — even 1 km/h over is fined.'],
  ['信号', 'Red: stop before the stop line. Yellow: stop unless you cannot stop safely. Green: go, but yield to pedestrians when turning.'],
  ['止まれ（一時停止）', 'Come to a complete stop (0 km/h) at the stop line, then proceed when clear.'],
  ['横断歩道', 'If a pedestrian is crossing or waiting at a crosswalk, you must stop and let them cross.'],
  ['踏切', 'Stop before every level crossing, look and listen, then cross.'],
  ['合図', 'Indicate (Q / E) about 30 m before a turn and 3 s before a lane change.'],
  ['車間距離', 'Keep at least a 2-second gap to the car in front.'],
  ['歩道・反対車線', 'Never drive on the sidewalk or on the opposite side of the road.'],
];

const SCHOOL_RULES: [string, string][] = [
  ['持ち点100点', 'Each lesson starts at 100 points; the instructor deducts for mistakes. 70 points or more is a pass.'],
  ['脱輪 −20', 'A wheel left the course (S字, クランク, etc.).'],
  ['接輪 −5 / ポール接触 −10', 'Touching a kerb or a pole.'],
  ['一時不停止 −20', 'Not stopping at 止まれ.'],
  ['合図不履行 −5', 'Turning without the indicator (or indicating too late).'],
  ['速度超過 −10', 'Course limits: S字 15, クランク 10, outer course 30–40 km/h.'],
  ['通行区分違反 −20 / 歩行者妨害 −20', 'Wrong side of the road / not giving way.'],
  ['急ブレーキ −5', 'Harsh braking without need.'],
  ['坂道発進', 'Stop on the slope and pull away without rolling back (−10 / −20).'],
  ['検定中止', 'Running a red light, not stopping at the level crossing or a collision ends the lesson immediately.'],
];

/** Readable traffic-rules handbook (town rules, fines, police, driving school). */
export function RulesManual({ onClose, initial = 'town' }: { onClose: () => void; initial?: Section }) {
  const [sec, setSec] = useState<Section>(initial);
  const p = DEFAULT_POLICE;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white text-slate-800 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between bg-slate-900 px-6 py-3 text-white">
          <div>
            <div className="text-xs tracking-[0.3em] text-slate-400">MANUAL</div>
            <div className="text-xl font-bold">交通ルール手帳 · Rules manual</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1 text-sm text-slate-300 hover:bg-white/10" autoFocus>
            Close ✕
          </button>
        </div>
        <div className="flex gap-1 border-b border-slate-200 px-6 pt-3">
          {(
            [
              ['town', '🏙 Town rules & fines'],
              ['police', '🚓 When police come'],
              ['school', '🏫 Driving school'],
            ] as [Section, string][]
          ).map(([s, label]) => (
            <button
              key={s}
              type="button"
              onClick={() => setSec(s)}
              className={`rounded-t-md px-4 py-2 text-sm ${sec === s ? 'border border-b-white border-slate-200 bg-white font-semibold text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}
              style={{ marginBottom: -1 }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="overflow-y-auto px-6 pb-6">
          {sec === 'town' && (
            <>
              <H>Rules of the road (Sakuragaoka town map)</H>
              <List items={TOWN_RULES} />
              <H>Violations, points and fines 違反点数・反則金</H>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-xs text-slate-500">
                    <th className="py-1">Violation</th>
                    <th className="py-1 text-right">Points</th>
                    <th className="py-1 text-right">Fine</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(RULES).map((r) => (
                    <tr key={r.code} className="border-b border-slate-100 last:border-0">
                      <td className="py-1">
                        {r.nameJa} <span className="text-slate-500">· {r.nameEn}</span>
                      </td>
                      <td className="py-1 text-right font-mono">{r.points}</td>
                      <td className="py-1 text-right font-mono">{r.fineJpy === null ? 'court' : `¥${r.fineJpy.toLocaleString('ja-JP')}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-slate-500">
                Reference schedule for ordinary cars on general roads, for training feedback only. Check current law before relying on it. Press V while driving to see your own list.
              </p>
            </>
          )}
          {sec === 'police' && (
            <>
              <H>Minor violations → fine only</H>
              <p className="text-sm">
                Running a light, speeding, missing an indicator or a light bump is recorded and fined (see the V panel). The police do <b>not</b> come for these on their own.
              </p>
              <H>Serious conduct → police pursuit 🚨</H>
              <List
                items={[
                  ['人身事故', 'You hit a pedestrian — the police are called immediately.'],
                  [`反則金 ¥${p.finesThresholdJpy.toLocaleString('ja-JP')}以上`, `Your total fines reach ¥${p.finesThresholdJpy.toLocaleString('en-US')}.`],
                  [`違反・事故 ${p.incidentThreshold}件以上`, `${p.incidentThreshold} or more incidents in one drive (violations plus collisions above walking pace).`],
                ]}
              />
              <H>During the chase</H>
              <List
                items={[
                  ['サイレン', 'A patrol car comes up behind you with siren and lights; a red/blue banner is shown.'],
                  ['逃げられません', 'You cannot escape — the patrol car is faster and follows your exact path.'],
                  ['逮捕 = ゲームオーバー', 'You are caught when you stop or crawl (< 10 km/h) with the patrol car close behind, touch the patrol car, or it stays right behind you for 20 s. The drive ends and you restart.'],
                ]}
              />
              <H>Driving school</H>
              <p className="text-sm">There are no police on the 教習所 course. Mistakes are scored by the instructor instead.</p>
            </>
          )}
          {sec === 'school' && (
            <>
              <H>アイルモータースクール門司 course rules and lesson scoring</H>
              <List items={SCHOOL_RULES} />
              <H>On the course</H>
              <List
                items={[
                  ['左側通行・速度', 'The same road rules as in town apply: keep left, signals, 止まれ, level crossing.'],
                  ['教官の指示', 'Follow the instructor’s directions; the beacon and the map show where to go next.'],
                  ['警察なし', 'No police on the course — no fines are collected, only lesson points.'],
                ]}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
