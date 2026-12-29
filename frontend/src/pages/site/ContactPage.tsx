import { useEffect, useState } from 'react';
import { CONTACT_EMAIL, GITHUB_URL, LINKEDIN_URL, REPO_URL, WEBSITE_URL } from '../../components/Credit';
import { Icon, type IconName } from '../../components/Icon';
import { useT } from '../../i18n';
import { SiteLayout } from './SiteLayout';

export function ContactPage() {
  const t = useT();
  // Filled in by the browser, so that the address is not in the page file where spam robots look for it.
  const [mail, setMail] = useState('');
  useEffect(() => setMail(CONTACT_EMAIL), []);
  const rows: [IconName, string, string][] = [
    ['mail', t('Email', 'メール'), mail],
    ['globe', t('Website', 'ウェブサイト'), WEBSITE_URL],
    ['work', 'LinkedIn', LINKEDIN_URL],
    ['code', 'GitHub', GITHUB_URL],
  ];
  return (
    <SiteLayout
      image="/img/maps/school.jpg"
      title={t('Contact', 'お問い合わせ')}
      intro={t(
        'Questions about MICHI, research collaboration, a bug, or work? Write to me — English or Japanese is fine.',
        'MICHI についての質問、研究での共同利用、不具合の報告、お仕事のご依頼など、お気軽にご連絡ください（英語・日本語どちらでも可）。',
      )}
    >
      <div className="mt-8 grid gap-3">
        {rows.map(([icon, label, value]) => (
          <a
            key={label}
            href={value.includes('@') ? `mailto:${value}?subject=${encodeURIComponent('MICHI driving game')}` : value || undefined}
            target={value.includes('@') ? undefined : '_blank'}
            rel="noreferrer"
            className="flex items-center gap-4 rounded-xl border border-line p-5 transition hover:border-accent/30 hover:bg-sign-soft"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sign-soft text-accent"><Icon name={icon} /></span>
            <span>
              <span className="block text-[0.95rem] text-muted">{label}</span>
              <span className="block text-lg font-semibold break-all text-accent">{value}</span>
            </span>
          </a>
        ))}
      </div>
      <p className="mt-8 text-base leading-7 text-body">
        {t('Found a bug or have an idea for the game? You can also open an issue on GitHub: ', '不具合や改善のアイデアは GitHub の Issue でも受け付けています：')}
        <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className="text-accent underline">
          {REPO_URL}/issues
        </a>
      </p>
    </SiteLayout>
  );
}
