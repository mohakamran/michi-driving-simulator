import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { DocsPage } from '../pages/DocsPage';
import { useT } from '../i18n';

// The 3-D simulator (Three.js) is loaded only when a drive starts.
const DrivePage = lazy(() => import('../pages/DrivePage').then((m) => ({ default: m.DrivePage })));

function Loading() {
  const t = useT();
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-slate-900 text-sm text-slate-300">
      {t('Loading simulator…', 'シミュレーターを読み込み中…')}
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/drive"
          element={
            <Suspense fallback={<Loading />}>
              <DrivePage />
            </Suspense>
          }
        />
        <Route path="/docs" element={<DocsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
