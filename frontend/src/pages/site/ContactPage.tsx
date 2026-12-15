import { CONTACT_EMAIL, GITHUB_URL, LINKEDIN_URL, REPO_URL, WEBSITE_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { SiteLayout } from './SiteLayout';

export function ContactPage() {
  const t = useT();
  const rows: [string, string, string][] = [
    ['✉️', t('Email', 'メール'), CONTACT_EMAIL],
    ['🌐', t('Website', 'ウェブサイト'), WEBSITE_URL],
    ['💼', 'LinkedIn', LINKEDIN_URL],
    ['🐙', 'GitHub', GITHUB_URL],
  ];
  return (
    <SiteLayout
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
            href={value.includes('@') ? `mailto:${value}?subject=${encodeURIComponent('MICHI driving simulator')}` : value}
            target={value.includes('@') ? undefined : '_blank'}
            rel="noreferrer"
            className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-blue-50"
          >
            <span className="text-2xl">{icon}</span>
            <span>
              <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</span>
              <span className="block text-sm font-medium break-all text-blue-800">{value}</span>
            </span>
          </a>
        ))}
      </div>
      <p className="mt-8 text-sm leading-6 text-slate-600">
        {t('Found a bug or have an idea for the simulator? You can also open an issue on GitHub: ', '不具合や改善のアイデアは GitHub の Issue でも受け付けています：')}
        <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className="text-blue-800 underline">
          {REPO_URL}/issues
        </a>
      </p>
    </SiteLayout>
  );
}
