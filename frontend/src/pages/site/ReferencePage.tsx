import type { ReactNode } from 'react';
import { useT } from '../../i18n';
import { MAPS, RULES, VEHICLES } from '../../data';
import { ContentsLayout, Section, Table, type Contents } from './SiteLayout';

const yen = (v: number | null | undefined) => (v === undefined || v === -1 ? '–' : v === null ? '※' : `¥${v.toLocaleString('ja-JP')}`);
const mono = (s: ReactNode) => <code className="font-mono text-[0.85rem] text-ink">{s}</code>;

/** Every vehicle, map and rule. The tables are read from the code the game runs on. */
const ENGINE_JA: [string, string][] = [['Pedals + 250 W motor', 'ペダル＋250 Wモーター'], ['Pedals', 'ペダル'], ['petrol', 'ガソリン'], ['turbo', 'ターボ'], ['hybrid', 'ハイブリッド'], [' cyl)', '気筒)']];
const engineJa = (en: string) => ENGINE_JA.reduce((s, [a, b]) => s.replace(a, b), en);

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
  ];
  return (
    <ContentsLayout
      image="/img/hero/rain.jpg"
      title={t('Reference', 'リファレンス')}
      intro={t(
        'Every vehicle, map and rule. These tables are read from the files the game runs on.',
        '車両・マップ・ルールの一覧です。表はゲームのファイルから作られています。',
      )}
      contents={contents}
    >
      <Section id="vehicles" title={t('Vehicles', '車両')}>
        <p>{t('Mass and grip are the values the physics uses, driver included. Grip 1.00 means: on a dry road you can brake about as hard as gravity pulls.', '重さとグリップは物理計算の値（運転者を含む）です。グリップ1.00なら、乾いた路面で重力とほぼ同じ強さで止まれます。')}</p>
        <Table
          head={[t('Name', '名前'), t('Type', '種類'), t('Engine', 'エンジン'), t('Mass', '重さ'), t('Length × width × height', '長さ × 幅 × 高さ'), t('Power', '出力'), t('Tyre grip', 'タイヤのグリップ')]}
          rows={VEHICLES.map((m) => [t(m.name, m.nameJa), t(m.category, m.categoryJa), t(m.engine, engineJa(m.engine)), m.mass, m.size, m.power, m.grip.toFixed(2)])}
        />
      </Section>

      <Section id="maps" title={t('Maps', 'マップ')}>
        <Table
          head={[t('Name', '名前'), t('Roads', '道路'), t('Buildings', '建物'), t('Junctions with signals', '信号のある交差点'), t('Level crossings', '踏切')]}
          rows={MAPS.map((m) => [t(m.name, m.nameJa), m.roads, m.buildings, m.signals, m.crossings])}
        />
      </Section>

      <Section id="fines" title={t('Rules, points and fines', 'ルール・点数・反則金')}>
        <p>
          {t('※ means a criminal case instead of a fixed fine; – means that MICHI does not penalise it for that vehicle. Bicycles get no points. Checked on ', '※は反則金ではなく刑事手続き、–は MICHI ではその車両の違反として扱わないことを示します。自転車に点数はありません。確認日：')}
          29 December 2026{t(' against the ', '、')}
          <a href="https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/tetsuzuki/hansoku.html" target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">
            {t('Tokyo police table', '警視庁の一覧')}
          </a>
          {t('. A simplified reference for learning, not legal advice.', '。学習用の簡略版で、法的助言ではありません。')}
        </p>
        <Table
          head={[t('Offence', '違反'), t('Code', 'コード'), t('Points', '点数'), t('Car', '普通車'), t('Motorcycle', '二輪車'), t('50 cc', '原付'), t('Bicycle', '自転車')]}
          rows={RULES.map((r) => [
            <>
              {t(r.name, r.nameJa)}
              {t('en', 'ja') === 'en' && <span className="block font-normal">{r.nameJa}</span>}
            </>,
            mono(r.code),
            r.points,
            ...(r.code === 'cycle_sidewalk' ? ['–', '–', '–'] : r.fines.slice(0, 3).map(yen)),
            yen(r.fines[3]),
          ])}
        />
      </Section>
    </ContentsLayout>
  );
}
