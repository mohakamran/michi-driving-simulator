import type { ReactNode } from 'react';
import { REPO_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { MAP_LIST, MAPS } from '../../simulation/maps/registry';
import { FINES_BY_CLASS, RULES, RULES_CHECKED, RULES_SOURCE_URL, type RuleCode } from '../../simulation/rules/japaneseRules';
import { DEFAULT_THRESHOLDS, FREE_DRIVE, PEDESTRIAN_COUNTS, TRAFFIC_COUNTS } from '../../simulation/scenarios/types';
import { TELEMETRY_COLUMNS } from '../../simulation/telemetry/TelemetryRecorder';
import { EVENT_CODEBOOK, SUMMARY_CODEBOOK, TELEMETRY_CODEBOOK } from '../../simulation/telemetry/research';
import { VEHICLE_MODELS } from '../../simulation/vehicles/catalog';
import { ContentsLayout, Section, Table, type Contents } from './SiteLayout';

const yen = (v: number | null | undefined) => (v === undefined ? '–' : v === null ? '※' : `¥${v.toLocaleString('ja-JP')}`);
const mono = (s: ReactNode) => <code className="font-mono text-[0.85rem] text-ink">{s}</code>;

/** Every vehicle, map, rule, setting and recorded value. The tables are read from the code the game runs on. */
export function ReferencePage() {
  const t = useT();
  const contents: Contents = [
    [
      t('In the world', '世界'),
      [
        ['vehicles', t('Vehicles', '車両')],
        ['maps', t('Maps', 'マップ')],
        ['fines', t('Rules, points and fines', 'ルール・点数・反則金')],
      ],
    ],
    [
      t('Settings', '設定'),
      [
        ['scenario', t('Scenario settings', 'シナリオの設定')],
        ['thresholds', t('Thresholds', 'しきい値')],
        ['units', t('Units and directions', '単位と向き')],
      ],
    ],
    [
      t('Recorded data', '記録データ'),
      [
        ['files', t('Files after a drive', '走行後のファイル')],
        ['telemetry', t('Telemetry columns', 'テレメトリの列')],
        ['events', t('Events', 'イベント')],
        ['summary', t('Summary values', '集計値')],
      ],
    ],
  ];
  const S = FREE_DRIVE;
  return (
    <ContentsLayout
      image="/img/hero/rain.jpg"
      title={t('Reference', 'リファレンス')}
      intro={t(
        'Every vehicle, map, rule, setting and recorded value. These tables are read from the code the game runs on, so they always match the version you are using.',
        '車両・マップ・ルール・設定・記録項目の一覧です。表はゲームのコードから直接作られるため、常にお使いの版と一致します。',
      )}
      contents={contents}
    >
      <Section id="vehicles" title={t('Vehicles', '車両')}>
        <p>{t('The id is what a scenario calls vehicleId. Mass and size are the values the physics uses, driver included.', 'id はシナリオの vehicleId に使います。重さと大きさは物理計算の値（運転者を含む）です。')}</p>
        <Table
          code
          head={['id', t('Name', '名前'), t('Type', '種類'), t('Mass', '重さ'), t('Length × width', '長さ × 幅'), t('Power', '出力')]}
          rows={VEHICLE_MODELS.map((m) => [m.id, t(m.name, m.nameJa), t(m.category, m.categoryJa), `${m.params.mass.toLocaleString('en')} kg`, `${m.params.length.toFixed(2)} × ${m.params.width.toFixed(2)} m`, m.specs.power])}
        />
      </Section>

      <Section id="maps" title={t('Maps', 'マップ')}>
        <Table
          code
          head={['id', t('Name', '名前'), t('Size', '広さ'), t('Roads', '道路'), t('Junctions', '交差点'), t('With signals', '信号あり'), t('Rivers', '川'), t('Speed limits', '制限速度')]}
          rows={MAP_LIST.map((m) => {
            const d = MAPS[m.id];
            const lim = [...new Set(d.roads.map((r) => r.speedLimitKmh))].sort((a, b) => a - b);
            return [m.id, t(m.name, m.nameJa), `${Math.round(d.bounds.max.x - d.bounds.min.x)} × ${Math.round(d.bounds.max.z - d.bounds.min.z)} m`, d.roads.length, d.intersections.length, t(`${d.intersections.filter((i) => i.control === 'signal').length} + ${d.intersections.filter((i) => i.control !== 'signal' && i.flashing).length} flashing`, `${d.intersections.filter((i) => i.control === 'signal').length} + 点滅 ${d.intersections.filter((i) => i.control !== 'signal' && i.flashing).length}`), d.rivers?.length ?? 0, `${lim.join(', ')} km/h`];
          })}
        />
      </Section>

      <Section id="fines" title={t('Rules, points and fines', 'ルール・点数・反則金')}>
        <p>
          {t('※ means a criminal case instead of a fixed fine; – means that MICHI does not penalise it for that vehicle. Bicycles get no points. Checked on ', '※は反則金ではなく刑事手続き、–は MICHI ではその車両の違反として扱わないことを示します。自転車に点数はありません。確認日：')}
          {RULES_CHECKED}{t(' against the ', '、')}
          <a href={RULES_SOURCE_URL} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">
            {t('Tokyo police table', '警視庁の一覧')}
          </a>
          {t('. A simplified reference for learning, not legal advice.', '。学習用の簡略版で、法的助言ではありません。')}
        </p>
        <Table
          head={[t('Offence', '違反'), t('Code', 'コード'), t('Points', '点数'), t('Car', '普通車'), t('Motorcycle', '二輪車'), t('50 cc', '原付'), t('Bicycle', '自転車')]}
          rows={(Object.keys(RULES) as RuleCode[]).map((c) => {
            const r = RULES[c];
            return [
              <>
                {t(r.nameEn, r.nameJa)}
                {t('en', 'ja') === 'en' && <span className="block font-normal">{r.nameJa}</span>}
              </>,
              mono(c),
              r.points,
              c === 'cycle_sidewalk' ? '–' : yen(r.fineJpy),
              yen(FINES_BY_CLASS.motorcycle[c]),
              yen(FINES_BY_CLASS.scooter[c]),
              yen(FINES_BY_CLASS.bicycle[c]),
            ];
          })}
        />
      </Section>

      <Section id="scenario" title={t('Scenario settings', 'シナリオの設定')}>
        <p>
          {t('One object of the type ScenarioConfig describes a whole drive. Copy FREE_DRIVE in ', 'ScenarioConfig 型の1つのオブジェクトが走行全体を表します。')}
          <a href={`${REPO_URL}/blob/main/frontend/src/simulation/scenarios/types.ts`} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">
            scenarios/types.ts
          </a>
          {t(' and change what you need.', ' の FREE_DRIVE をコピーして必要な所を変えます。')}
        </p>
        <Table
          code
          head={[t('Setting', '項目'), t('Default', '既定値'), t('Meaning and choices', '意味と選択肢')]}
          rows={[
            ['mapId', mono(S.mapId), t('One of the map ids above', '上のマップ id')],
            ['vehicleId', mono(S.vehicleId), t('One of the vehicle ids above', '上の車両 id')],
            ['transmission', mono('AT'), t('AT (automatic) or MT (manual)', 'AT（オートマ）/ MT（マニュアル）')],
            ['seed', mono(S.seed), t('Any whole number. The same seed gives the same traffic and pedestrians.', '整数。同じ値なら同じ交通と歩行者になります。')],
            ['durationS', mono(String(S.durationS)), t('Length in seconds; null = until the driver ends it', '秒数。null は運転者が終了するまで')],
            ['telemetryHz', mono(S.telemetryHz), t('Samples per second. 120 must be divisible by it: 10, 20, 30, 40, 60 or 120.', '1秒あたりの記録回数。120 を割り切れる値：10・20・30・40・60・120')],
            ['environment.timeOfDay', mono(S.environment.timeOfDay), 'morning, day, afternoon, dusk, night'],
            ['environment.weather', mono(S.environment.weather), 'clear, rain, fog, snow'],
            ['environment.darkness', mono(0.5), t('0 (moonlit) to 1 (pitch dark), at dusk and night', '0（月明かり）〜1（真っ暗）。夕方と夜')],
            ['environment.intensity', mono(0.5), t('0 (light) to 1 (heavy) rain, snow or fog', '雨・雪・霧の強さ 0（弱）〜1（強）')],
            ['environment.streetLights', mono(0.5), t('0 (off) to 1 (bright)', '街路灯 0（消灯）〜1（明るい）')],
            ['traffic.density', mono(S.traffic.density), Object.entries(TRAFFIC_COUNTS).map(([k, n]) => `${k} ${n}`).join(', ') + t(' vehicles', ' 台')],
            ['traffic.profileMix', mono(Object.values(S.traffic.profileMix).join(' / ')), t('Shares of conservative, normal and aggressive drivers', '慎重・普通・攻撃的な運転者の割合')],
            ['pedestrians.density', mono(S.pedestrians.density), Object.entries(PEDESTRIAN_COUNTS).map(([k, n]) => `${k} ${n}`).join(', ') + t(' people', ' 人')],
            ['pedestrians.crossingProbability', mono(S.pedestrians.crossingProbability), t('Chance that a person who reaches a crossing uses it, 0 to 1', '横断歩道に来た人が渡る確率 0〜1')],
            ['situations', mono('none'), t('Roadworks, broken-down cars, fallen cargo, slippery patches, children, animals, ambulances: none, some or many. Placed from spawnSeed, so the same seed gives the same ones.', '道路工事・故障車・落下物・すべる路面・子ども・動物・救急車：none・some・many。spawnSeed で決まり、同じ値なら同じ状況になります。')],
            ['spawnMode', mono('fixed'), t('fixed, or random with spawnSeed', 'fixed、または random（spawnSeed で指定）')],
            ['rules.penaltiesEnabled', mono(String(S.rules.penaltiesEnabled)), t('Count points and fines', '点数と反則金を数える')],
            ['rules.feedback', mono(S.rules.feedback), t('notice shows each violation to the driver; none hides it but still records it', 'notice は違反を画面に表示、none は表示せず記録のみ')],
            ['allowEnvironmentChange', mono(String(S.allowEnvironmentChange)), t('Whether T and Y may change time and weather during the drive', '走行中に T・Y で時間帯と天気を変えられるか')],
          ]}
        />
      </Section>

      <Section id="thresholds" title={t('Thresholds', 'しきい値')}>
        <p>{t('What counts as an event. Set them in the scenario under thresholds.', 'イベントと見なす基準。シナリオの thresholds で変えられます。')}</p>
        <Table
          code
          head={[t('Setting', '項目'), t('Default', '既定値'), t('Meaning', '意味')]}
          rows={[
            ['hardBrakingMps2', `${DEFAULT_THRESHOLDS.hardBrakingMps2} m/s²`, t('Braking harder than this is hard braking', 'これより強い減速を急ブレーキとする')],
            ['suddenAccelMps2', `${DEFAULT_THRESHOLDS.suddenAccelMps2} m/s²`, t('Accelerating harder than this is sudden', 'これより強い加速を急加速とする')],
            ['accelMinDurationS', `${DEFAULT_THRESHOLDS.accelMinDurationS} s`, t('How long either must last', '上の2つが続く最小時間')],
            ['speedingToleranceKmh', `${DEFAULT_THRESHOLDS.speedingToleranceKmh} km/h`, t('Allowed above the limit before speeding is recorded', '速度超過を記録するまでの許容幅')],
            ['speedingMinDurationS', `${DEFAULT_THRESHOLDS.speedingMinDurationS} s`, t('How long the driver must be over the limit', '速度超過が続く最小時間')],
            ['stopSpeedMps', `${DEFAULT_THRESHOLDS.stopSpeedMps} m/s`, t('At or below this speed the vehicle counts as stopped', 'これ以下を停止とみなす')],
            ['stopZoneM', `${DEFAULT_THRESHOLDS.stopZoneM} m`, t('Distance before the stop line in which a stop counts', '停止線の手前で停止が有効な距離')],
          ]}
        />
      </Section>

      <Section id="units" title={t('Units and directions', '単位と向き')}>
        <Table
          head={[t('Quantity', '量'), t('In MICHI', 'MICHI での扱い')]}
          rows={[
            [t('Distance, speed, mass', '距離・速度・質量'), t('Metres, metres per second, kilograms. Names that end in Kmh are km/h.', 'メートル・メートル毎秒・キログラム。Kmh で終わる名前は km/h。')],
            [t('Axes', '軸'), t('X points east, Z south, Y up', 'X は東、Z は南、Y は上')],
            [t('Heading (yaw)', '向き（yaw）'), t('Radians; 0 faces south, turning left is positive. heading_deg is a compass: 0 north, 90 east.', 'ラジアン。0 は南向き、左回りが正。heading_deg は方位で 0 が北、90 が東。')],
            [t('Steering', 'ハンドル'), t('−1 to 1, left is positive', '−1〜1、左が正')],
            [t('Pedals', 'ペダル'), t('0 (released) to 1 (floored)', '0（離す）〜1（いっぱい）')],
            [t('Time', '時間'), t('Simulated seconds; 120 steps per second; pauses do not count', 'シミュレーション秒。1秒120ステップ。一時停止は含まない')],
          ]}
        />
      </Section>

      <Section id="files" title={t('Files after a drive', '走行後のファイル')}>
        <Table
          head={[t('File', 'ファイル'), t('What is in it', '内容')]}
          rows={[
            [mono('…_telemetry.csv'), t(`One row per sample, ${S.telemetryHz} a second`, `1サンプル1行（毎秒${S.telemetryHz}行）`)],
            [mono('…_events.csv'), t('One row per event, with its time, place, speed and details in data_ columns', '1イベント1行。時刻・場所・速度と、data_ の列に詳細')],
            [mono('…_summary.csv'), t('Totals and averages of the drive', '走行の合計と平均')],
            [mono('…_metadata.json'), t('Participant code, condition, map, vehicle, seed and all settings', '参加者コード・条件・マップ・車両・シード・全設定')],
            [mono('…_report.pdf'), t('Charts, route map and findings to print', 'グラフ・ルート図・結果（印刷用）')],
            [mono('michi_sessions_….csv'), t('All drives in this browser, one row each', 'このブラウザの全走行、1走行1行')],
            [mono('michi_codebook.csv'), t('Explains every column, as below', '全項目の説明（下の表と同じ）')],
          ]}
        />
      </Section>

      <Section id="telemetry" title={t('Telemetry columns', 'テレメトリの列')}>
        <Table code head={[t('Column', '列'), t('Unit', '単位'), t('Description', '説明（英語）')]} rows={TELEMETRY_COLUMNS.map((c) => [c, ...TELEMETRY_CODEBOOK[c]])} />
      </Section>
      <Section id="events" title={t('Events', 'イベント')}>
        <Table code head={[t('Event', 'イベント'), t('When it is recorded', '記録される条件（英語）')]} rows={Object.entries(EVENT_CODEBOOK).map(([k, d]) => [k, d])} />
      </Section>
      <Section id="summary" title={t('Summary values', '集計値')}>
        <Table code head={[t('Value', '項目'), t('Unit', '単位'), t('Description', '説明（英語）')]} rows={Object.entries(SUMMARY_CODEBOOK).map(([k, d]) => [k, ...d])} />
      </Section>
    </ContentsLayout>
  );
}
