import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ControlsTable } from '../features/simulation/Overlays';
import { useT } from '../i18n';
import { LanguageSwitch } from '../i18n/LanguageSwitch';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">{children}</div>
    </section>
  );
}

export function DocsPage() {
  const t = useT();
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="mx-auto max-w-3xl px-6 py-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-sm text-blue-800 hover:underline">
            ← {t('Home', 'ホーム')}
          </Link>
          <LanguageSwitch dark={false} />
        </div>
        <h1 className="mt-4 text-3xl font-semibold">{t('Guide', 'ガイド')}</h1>
        <p className="mt-2 text-sm text-slate-500">{t('How to play MICHI, and what it records.', 'MICHIの遊び方と、記録される内容。')}</p>

        <Section title={t('Getting started', 'はじめかた')}>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('Press “Start driving” and choose a map: the driving school or the town.', '「運転をはじめる」を押し、マップ（教習所 または 街）を選びます。')}</li>
            <li>{t('Choose what to do: free practice, a lesson with the instructor (school) or a mission (town).', '自由練習、教官と教習（教習所）、ミッション（街）から選びます。')}</li>
            <li>{t('Pick a car and colour, then the time of day, weather, traffic and pedestrians.', '車と色、時間帯・天気・交通量・歩行者を選びます。')}</li>
            <li>{t('Drive on the left, follow signals and signs, and indicate before turning.', '左側通行で、信号と標識に従い、曲がる前にウインカーを出しましょう。')}</li>
            <li>{t('End the drive from the pause menu (Esc) to see your results.', '一時停止メニュー（Esc）から運転を終了すると結果が表示されます。')}</li>
          </ol>
        </Section>

        <Section title={t('Controls', '操作方法')}>
          <ControlsTable />
          <p>{t('A USB steering wheel and pedals can be set up in the garage under Controls.', 'USBハンドルコントローラーとペダルは、ガレージの「操作」で設定できます。')}</p>
        </Section>

        <Section title={t('Driving school (教習所)', '教習所')}>
          <p>
            {t(
              'An original course laid out like a Japanese designated driving school: outer loop, signalised crossroads, 止まれ junctions, a level crossing, S-curve, crank, hill start, parallel parking and reversing bays. Lessons are scored like a 技能検定: you start with 100 points and must keep 70 or more.',
              '指定自動車教習所をモデルにしたオリジナルコースです。外周、信号交差点、止まれの交差点、踏切、S字、クランク、坂道発進、縦列駐車、方向変換があります。教習は技能検定と同じく100点からの減点方式で、70点以上で合格です。',
            )}
          </p>
        </Section>

        <Section title={t('Town and rules', '街と交通ルール')}>
          <p>
            {t(
              'Sakuragaoka is a fictional Japanese neighbourhood with AI traffic and pedestrians. Violations are scored with demerit points (違反点数) and fines (反則金). Hitting a pedestrian, ¥100,000 in fines or 10 incidents bring a police pursuit.',
              '桜ヶ丘は架空の日本の街で、他の車や歩行者がいます。違反には違反点数と反則金が科されます。歩行者との事故、反則金の累計10万円以上、または違反・事故10件以上でパトカーが追跡します。',
            )}
          </p>
        </Section>

        <Section title={t('What is recorded', '記録される内容')}>
          <p>
            {t(
              'Speed, position, pedals, steering, lane and posted limit (20 times a second), plus events such as signals, stops, collisions, speeding and yielding to pedestrians. Data stays in your browser until you download it; nothing is uploaded.',
              '速度、位置、ペダル、ハンドル、車線、制限速度（毎秒20回）と、信号・停止・衝突・速度超過・歩行者優先などのイベントを記録します。データはダウンロードするまでブラウザ内にあり、送信されません。',
            )}
          </p>
        </Section>

        <Section title={t('Limitations', '制限事項')}>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('Vehicle physics are simplified and not validated against real cars.', '車の物理挙動は簡略化されており、実車との検証はしていません。')}</li>
            <li>{t('Rules and fines are a simplified reference for education, not legal advice.', 'ルールと反則金は教育用の簡略化した参考情報で、法的助言ではありません。')}</li>
            <li>{t('Force feedback for steering wheels is not available in web browsers.', 'ブラウザではハンドルのフォースフィードバックは使えません。')}</li>
          </ul>
        </Section>
      </div>
    </div>
  );
}
