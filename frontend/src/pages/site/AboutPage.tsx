import { Link } from 'react-router-dom';
import { AUTHOR, AUTHOR_JA, GITHUB_URL, LINKEDIN_URL, REPO_URL, WEBSITE_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { H2, SiteLayout } from './SiteLayout';

/** About the author (from his public website and GitHub profile). */
export function AboutPage() {
  const t = useT();
  const skills: [string, string][] = [
    [t('AI engineering', 'AI エンジニアリング'), 'LLM APIs (OpenAI, Claude, Gemini, Ollama), LangChain, RAG, FAISS, Pinecone, FastAPI, Streamlit'],
    [t('Full stack', 'フルスタック'), 'React, Next.js, TypeScript, Node.js, Laravel / PHP, Tailwind CSS, REST APIs'],
    [t('3-D & simulation', '3D・シミュレーション'), 'C++, Filament, three.js, CARLA (Unreal Engine), Python'],
    [t('Data & deploy', 'データ・デプロイ'), 'PostgreSQL, MySQL, MongoDB, Redis, Docker, GitHub Actions, Vercel, Linux / Nginx'],
  ];
  return (
    <SiteLayout
      image="/img/hero/day.jpg"
      title={t(`About ${AUTHOR}`, `${AUTHOR_JA}について`)}
      intro={t(
        'Full stack & AI engineer in Japan, and the designer and developer of MICHI 道.',
        '日本在住のフルスタック & AI エンジニア。MICHI 道 の企画・開発者です。',
      )}
    >
      <div className="mt-6 flex flex-col gap-5 rounded-2xl border border-line bg-panel p-6 sm:flex-row sm:items-center">
        <img
          src="/img/about/muhammad-kamran.webp"
          alt={t('Portrait of Muhammad Kamran', 'ムハンマド・カムランの写真')}
          width={128}
          height={128}
          className="h-32 w-32 shrink-0 rounded-full object-cover shadow-md ring-4 ring-white"
        />
        <div className="text-base leading-7 text-body">
          <div className="text-lg font-semibold text-ink">
            {AUTHOR} <span className="text-sm font-normal text-muted">（{AUTHOR_JA}）</span>
          </div>
          <div>{t('Full Stack & AI Engineer · Kitakyushu, Fukuoka, Japan', 'フルスタック & AI エンジニア · 福岡県北九州市')}</div>
          <div className="mt-2 flex flex-wrap gap-3">
            <a href={WEBSITE_URL} target="_blank" rel="noreferrer" className="text-accent underline">
              {t('Website', 'ウェブサイト')}
            </a>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="text-accent underline">
              GitHub
            </a>
            <a href={LINKEDIN_URL} target="_blank" rel="noreferrer" className="text-accent underline">
              LinkedIn
            </a>
            <Link to="/contact" className="text-accent underline">
              {t('Contact', 'お問い合わせ')}
            </Link>
          </div>
        </div>
      </div>

      <H2>{t('Who I am', '自己紹介')}</H2>
      <div className="mt-3 space-y-3 text-base leading-7 text-body">
        <p>
          {t(
            'I am a full stack engineer moving into AI engineering, building LLM apps, RAG systems and automation. I have more than five years of production experience: as a full stack engineer at Reblate Solutions in Pakistan (2021–2024), where I built over fifteen production web applications and a company CRM, and since 2024 as a freelance full stack & AI engineer for remote clients.',
            'フルスタックエンジニアとして経験を積み、現在は AI エンジニアリング（LLM アプリ、RAG、自動化）に取り組んでいます。実務経験は5年以上。パキスタンの Reblate Solutions でフルスタックエンジニアとして（2021〜2024年）15以上の本番 Web アプリと社内 CRM を開発し、2024年からはフリーランスのフルスタック & AI エンジニアとして活動しています。',
          )}
        </p>
        <p>
          {t(
            'I came to Japan as a MEXT scholar for an M.Sc. in Applied Information Systems at the University of Kitakyushu (2024–2026). My research is on traffic psychology — the behaviour of drivers and pedestrians — using Python and the CARLA driving simulator, and I have presented three first-author conference papers (ICCITX / IEEE Xplore, SICE FES and VTCA).',
            '文部科学省（MEXT）奨学生として来日し、北九州市立大学で応用情報システムの修士課程（2024〜2026年）に在籍。研究テーマは交通心理学（ドライバーと歩行者の行動）で、Python と運転シミュレーター CARLA を用いています。筆頭著者として国際会議で3本の論文を発表しました（ICCITX / IEEE Xplore、SICE FES、VTCA）。',
          )}
        </p>
      </div>

      <H2>{t('Why I made MICHI', 'MICHI を作った理由')}</H2>
      <div className="mt-3 space-y-3 text-base leading-7 text-body">
        <p>
          {t(
            'CARLA is a powerful simulator for self-driving research. It uses about 20 GB of disk space, a strong graphics card is recommended, and its towns drive on the right. MICHI has another purpose, learning to drive in Japan: it uses less than 1 GB, runs on ordinary Windows and Mac computers and is built around Japan — left-hand traffic, right-hand-drive cars, 止まれ signs, school zones, the demerit-point system — so learners can practise the rules before they meet them on the road.',
            'CARLA は自動運転の研究に使われる高性能なシミュレーターです。約20 GBの容量を使い、高性能なグラフィックカードが推奨され、街は右側通行です。MICHI の目的は日本での運転を学ぶことです。1 GB未満と軽く、ふつうのWindows・Macで動き、左側通行・右ハンドル・止まれ・スクールゾーン・違反点数制度など日本に合わせて作りました。実際の道路に出る前に、ルールを練習できます。',
          )}
        </p>
      </div>

      <H2>{t('Skills', 'スキル')}</H2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {skills.map(([k, v]) => (
          <div key={k} className="rounded-lg border border-line p-4">
            <dt className="text-sm font-semibold text-ink">{k}</dt>
            <dd className="mt-1 text-base leading-7 text-body">{v}</dd>
          </div>
        ))}
      </dl>

      <H2>{t('Education', '学歴')}</H2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-base leading-7 text-body">
        <li>{t('M.Sc. Applied Information Systems — University of Kitakyushu, Japan (MEXT scholarship), 2024–2026', '修士（応用情報システム）— 北九州市立大学（文部科学省奨学金）2024〜2026年')}</li>
        <li>{t('B.Sc. Information Technology — University of Gujrat, Pakistan, 2016–2020', '学士（情報技術）— グジュラート大学（パキスタン）2016〜2020年')}</li>
        <li>{t('Languages: English (business level), Japanese (JLPT N4, improving)', '言語：英語（ビジネスレベル）、日本語（JLPT N4・学習中）')}</li>
      </ul>

      <H2>{t('This project', 'このプロジェクト')}</H2>
      <p className="mt-3 text-base leading-7 text-body">
        {t('MICHI is open source: ', 'MICHI はオープンソースです：')}
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-accent underline">
          {REPO_URL}
        </a>
        {t('. I am open to full-time roles and freelance projects — see the contact page.', '。正社員・フリーランスのご依頼も受け付けています（お問い合わせページへ）。')}
      </p>
    </SiteLayout>
  );
}
