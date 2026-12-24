import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { DocsPage } from '../pages/DocsPage';
import { FeaturesPage } from '../pages/site/FeaturesPage';
import { ControlsPage } from '../pages/site/ControlsPage';
import { InstallPage } from '../pages/site/InstallPage';
import { DownloadsPage } from '../pages/site/DownloadsPage';
import { DevelopersPage } from '../pages/site/DevelopersPage';
import { ReferencePage } from '../pages/site/ReferencePage';
import { TutorialsPage } from '../pages/site/TutorialsPage';
import { AboutPage } from '../pages/site/AboutPage';
import { ContactPage } from '../pages/site/ContactPage';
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

// The downloaded offline copy runs from a file (file://), where only hash URLs work.
const Router = typeof location !== 'undefined' && location.protocol === 'file:' ? HashRouter : BrowserRouter;

/** A new page opens at its top, or at the section the link names. */
function ScrollToPlace() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const to = hash && document.getElementById(hash.slice(1));
    if (to) to.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  useEffect(() => {
    if (location.protocol !== 'file:') return;
    // In the offline copy the address after # names the page, so links within a page scroll by themselves.
    const click = (e: MouseEvent) => {
      const to = (e.target as Element).closest?.('a[href^="#"]')?.getAttribute('href') ?? '';
      const place = /^#[^/]/.test(to) && document.getElementById(to.slice(1));
      if (!place) return;
      e.preventDefault();
      place.scrollIntoView();
    };
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
  }, []);
  return null;
}

export function App() {
  return (
    <Router>
      <ScrollToPlace />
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
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/controls" element={<ControlsPage />} />
        <Route path="/downloads" element={<DownloadsPage />} />
        <Route path="/download" element={<Navigate to="/downloads" replace />} />
        <Route path="/install" element={<InstallPage />} />
        <Route path="/tutorials" element={<TutorialsPage />} />
        <Route path="/reference" element={<ReferencePage />} />
        <Route path="/developers" element={<DevelopersPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}
