import { useState, type ReactNode } from 'react';
import { RULES } from '../../simulation/rules/japaneseRules';
import { REVOCATION_POINTS, RULES_CHECKED, RULES_SOURCE_URL } from '../../simulation/rules/japaneseRules';
import { DEFAULT_POLICE } from '../../simulation/police/PoliceSystem';
import { useLang, useT } from '../../i18n';

type Section = 'town' | 'police' | 'school';

function H({ children }: { children: ReactNode }) {
  return <h3 className="mt-5 mb-2 text-sm font-semibold tracking-wide text-slate-900">{children}</h3>;
}

/** Items are [term (Japanese), English explanation, Japanese explanation, English term]. */
type Item = [string, string, string, string?];

function List({ items }: { items: Item[] }) {
  const lang = useLang();
  return (
    <ul className="space-y-1.5 text-sm">
      {items.map(([term, en, ja, termEn]) => (
        <li key={term} className="flex gap-2">
          <span className="text-slate-400">•</span>
          <span>
            <span className="font-medium">{lang === 'ja' ? term : termEn ? `${termEn} (${term})` : term}</span>{' '}
            <span className="text-slate-600">— {lang === 'ja' ? ja : en}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const TOWN_RULES: Item[] = [
  ['左側通行', 'Drive on the left. Keep to the left lane except to overtake or turn right.', '道路の左側を通行します。追い越しや右折以外は左側の車線を走ります。', 'Keep left'],
  ['速度制限', 'Obey the posted limit (shown on the HUD): main road 50, collector 40, residential 30 km/h.', '標識の制限速度を守ります（画面に表示）。幹線道路50、補助幹線40、生活道路30 km/h。', 'Speed limits'],
  ['スクールゾーン 20km/h', 'Around the elementary school the limit is 20 km/h with zero tolerance — even 1 km/h over is fined.', '小学校周辺は20 km/h。1 km/hでも超えると違反になります。', 'School zone 20 km/h'],
  ['信号', 'Red: stop before the stop line. Yellow: stop unless you cannot stop safely. Green: go, but yield to pedestrians when turning.', '赤：停止線の手前で止まる。黄：安全に止まれない場合を除き止まる。青：進めるが、右左折時は歩行者を優先。', 'Traffic signals'],
  ['止まれ（一時停止）', 'Come to a complete stop (0 km/h) at the stop line, then proceed when clear.', '停止線で完全に停止（0 km/h）し、安全を確認してから進みます。', 'Stop sign'],
  ['横断歩道', 'If a pedestrian is crossing or waiting at a crosswalk, you must stop and let them cross.', '横断歩道を渡っている、または渡ろうとしている歩行者がいるときは、停止して道を譲ります。', 'Pedestrian crossings'],
  ['踏切', 'Stop before every level crossing, look and listen, then cross.', '踏切の手前で必ず一時停止し、左右を見て音を聞いてから渡ります。', 'Level crossings'],
  ['合図', 'Indicate (Q / E) about 30 m before a turn and 3 s before a lane change.', '右左折の約30m手前、車線変更の3秒前にウインカー（Q / E）を出します。', 'Indicators'],
  ['車間距離', 'Keep at least a 2-second gap to the car in front.', '前の車との間は2秒以上あけます。', 'Following distance'],
  ['歩道・反対車線', 'Never drive on the sidewalk or on the opposite side of the road.', '歩道や反対車線を走ってはいけません。', 'Sidewalk / wrong side'],
];

const SCHOOL_RULES: Item[] = [
  ['持ち点100点', 'Each lesson starts at 100 points; the instructor deducts for mistakes. 70 points or more is a pass.', '各教習は100点から始まり、ミスごとに減点されます。70点以上で合格です。', '100 points'],
  ['脱輪 −20', 'A wheel left the course (S字, クランク, etc.).', 'タイヤがコースから落ちた（S字・クランクなど）。', 'Wheel off course −20'],
  ['接輪 −5 / ポール接触 −10', 'Touching a kerb or a pole.', '縁石やポールに接触した。', 'Kerb −5 / pole −10'],
  ['一時不停止 −20', 'Not stopping at 止まれ.', '止まれで停止しなかった。', 'No stop −20'],
  ['合図不履行 −5', 'Turning without the indicator (or indicating too late).', 'ウインカーを出さずに曲がった（または遅れた）。', 'No indicator −5'],
  ['速度超過 −10', 'Course limits: S字 15, クランク 10, outer course 30–40 km/h.', 'コースの制限速度：S字15、クランク10、外周30〜40 km/h。', 'Speeding −10'],
  ['通行区分違反 −20 / 歩行者妨害 −20', 'Wrong side of the road / not giving way.', '反対側を走った／歩行者に道を譲らなかった。', 'Wrong side / not yielding −20'],
  ['急ブレーキ −5', 'Harsh braking without need.', '必要のない急ブレーキ。', 'Harsh braking −5'],
  ['坂道発進', 'Stop on the slope and pull away without rolling back (−10 / −20).', '坂の途中で停止し、後退せずに発進する（後退は −10 / −20）。', 'Hill start'],
  ['検定中止', 'Running a red light, not stopping at the level crossing or a collision ends the lesson immediately.', '信号無視、踏切不停止、衝突をするとその場で教習終了です。', 'Test stopped'],
];

/** Readable traffic-rules handbook (town rules, fines, police, driving school). */
export function RulesManual({ onClose, initial = 'town' }: { onClose: () => void; initial?: Section }) {
  const [sec, setSec] = useState<Section>(initial);
  const p = DEFAULT_POLICE;
  const t = useT();
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white text-slate-800 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between bg-slate-900 px-6 py-3 text-white">
          <div>
            <div className="text-xs tracking-[0.3em] text-slate-400">MANUAL</div>
            <div className="text-xl font-bold">{t('Rules manual', '交通ルール手帳')}</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1 text-sm text-slate-300 hover:bg-white/10" autoFocus>
            {t('Close', '閉じる')} ✕
          </button>
        </div>
        <div className="flex gap-1 border-b border-slate-200 px-6 pt-3">
          {(
            [
              ['town', `🏙 ${t('Town rules & fines', '街のルールと反則金')}`],
              ['police', `🚓 ${t('When police come', '警察が来るとき')}`],
              ['school', `🏫 ${t('Driving school', '教習所')}`],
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
              <H>{t('Rules of the road (town, countryside and city)', '道路のルール（街・田舎・大都市）')}</H>
              <List items={TOWN_RULES} />
              <H>{t('Violations, points and fines', '違反点数と反則金')}</H>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-xs text-slate-500">
                    <th className="py-1">{t('Violation', '違反')}</th>
                    <th className="py-1 text-right">{t('Points', '点数')}</th>
                    <th className="py-1 text-right">{t('Fine', '反則金')}</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(RULES).map((r) => (
                    <tr key={r.code} className="border-b border-slate-100 last:border-0">
                      <td className="py-1">
                        {t(r.nameEn, r.nameJa)}
                      </td>
                      <td className="py-1 text-right font-mono">{r.points}</td>
                      <td className="py-1 text-right font-mono">{r.fineJpy === null ? t('court', '裁判') : `¥${r.fineJpy.toLocaleString('ja-JP')}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-slate-500">
                {t(
                  `Official amounts for ordinary cars on general roads, checked against the Tokyo police table on ${RULES_CHECKED}. Motorbikes, mopeds and bicycles have their own amounts in the game. Not legal advice. Press V while driving to see your own list.`,
                  `一般道路の普通車の公式の金額です（警視庁の一覧表で${RULES_CHECKED}に確認）。バイク・原付・自転車にはそれぞれの金額が適用されます。法的助言ではありません。運転中に V を押すと自分の違反一覧が見られます。`,
                )}{' '}
                <a href={RULES_SOURCE_URL} target="_blank" rel="noreferrer" className="text-blue-700 underline">
                  {t('Source: Metropolitan Police Department', '出典：警視庁')}
                </a>
              </p>
            </>
          )}
          {sec === 'police' && (
            <>
              <H>{t('Violations → fine and points, no police', '違反 → 反則金と点数（警察は来ません）')}</H>
              <p className="text-sm">
                {t(
                  `Every violation is shown at once with its real fine and points and added to your list (press V). Nobody comes for it, so you can keep practising. ${REVOCATION_POINTS} points or more would mean losing the licence.`,
                  `違反はその場で実際の反則金と点数が表示され、一覧に記録されます（V キー）。警察は来ないので、そのまま練習を続けられます。${REVOCATION_POINTS}点以上は免許取消しに相当します。`,
                )}
              </p>
              <H>{t('Killing a pedestrian → police pursuit', '歩行者の死亡事故 → パトカーが追跡')} 🚨</H>
              <List
                items={[
                  ['重大な人身事故', `You strike a pedestrian at ${p.fatalImpactKmh} km/h or more (likely fatal) — the police are called immediately. A slower contact is recorded and penalised, without a chase.`, `${p.fatalImpactKmh} km/h 以上で歩行者をはねた（死亡のおそれ）— すぐに警察が呼ばれます。それより遅い接触は記録・処分されますが、追跡はありません。`, 'Fatal accident'],
                  ...(p.incidentThreshold !== null
                    ? [[`違反・事故 ${p.incidentThreshold}件以上`, `${p.incidentThreshold} or more incidents in one drive.`, `1回の運転で違反と事故が${p.incidentThreshold}件以上。`, `${p.incidentThreshold}+ incidents`] as [string, string, string, string]]
                    : []),
                ]}
              />
              <H>{t('During the chase', '追跡中')}</H>
              <List
                items={[
                  ['サイレン', 'A patrol car comes up behind you with siren and lights; a red/blue banner is shown.', 'サイレンを鳴らしたパトカーが後ろから来ます。赤と青の表示が出ます。', 'Siren'],
                  ['逃げられません', 'You cannot escape — the patrol car is faster and follows your exact path.', 'パトカーの方が速く、同じ道を追ってくるので逃げられません。', 'No escape'],
                  ['逮捕 = ゲームオーバー', 'You are caught when you stop or crawl (< 10 km/h) with the patrol car close behind, touch the patrol car, or it stays right behind you for 20 s. The drive ends and you restart.', 'パトカーがすぐ後ろにいる状態で停止または10 km/h未満になる、パトカーに接触する、20秒間後ろにつかれると確保されます。運転は終了し、やり直しになります。', 'Arrest = game over'],
                ]}
              />
              <H>{t('Driving school', '教習所')}</H>
              <p className="text-sm">{t('There are no police on the driving-school course. Mistakes are scored by the instructor instead.', '教習所のコースに警察はいません。ミスは教官が採点します。')}</p>
            </>
          )}
          {sec === 'school' && (
            <>
              <H>{t('Course rules and lesson scoring', 'コースのルールと採点')}</H>
              <List items={SCHOOL_RULES} />
              <H>{t('On the course', 'コース内で')}</H>
              <List
                items={[
                  ['左側通行・速度', 'The same road rules as in town apply: keep left, signals, 止まれ, level crossing.', '街と同じルールです：左側通行、信号、止まれ、踏切。', 'Road rules'],
                  ['教官の指示', 'Follow the instructor’s directions; the beacon and the map show where to go next.', '教官の指示に従います。次に行く場所は目印と地図で示されます。', 'Instructor'],
                  ['警察なし', 'No police on the course — no fines are collected, only lesson points.', 'コースに警察はいません。反則金はなく、教習の点数だけです。', 'No police'],
                ]}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
