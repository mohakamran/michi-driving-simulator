import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { SiteLayout } from './SiteLayout';

export function NotFoundPage() {
  const t = useT();
  return (
    <SiteLayout title={t('Wrong turn', '道を間違えました')} intro={t('This page does not exist.', 'このページはありません。')}>
      <p className="mt-10 text-lg">
        <Link to="/" className="font-semibold text-accent underline">{t('Back to the home page', 'ホームに戻る')}</Link>
      </p>
    </SiteLayout>
  );
}
