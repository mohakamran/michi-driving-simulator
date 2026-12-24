import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { PhonePage } from '../pages/PhonePage';
import { useT } from '../i18n';
import { thisDevice } from '../utils/device';

// The 3-D simulator (Three.js) is loaded only when a drive starts.
const DrivePage = lazy(() => import('../pages/DrivePage').then((m) => ({ default: m.DrivePage })));

// The home page comes first and alone; each other page is loaded when it is opened.
const DocsPage = lazy(() => import('../pages/DocsPage').then((m) => ({ default: m.DocsPage })));
const FeaturesPage = lazy(() => import('../pages/site/FeaturesPage').then((m) => ({ default: m.FeaturesPage })));
const ControlsPage = lazy(() => import('../pages/site/ControlsPage').then((m) => ({ default: m.ControlsPage })));
const InstallPage = lazy(() => import('../pages/site/InstallPage').then((m) => ({ default: m.InstallPage })));
const DownloadsPage = lazy(() => import('../pages/site/DownloadsPage').then((m) => ({ default: m.DownloadsPage })));
const DevelopersPage = lazy(() => import('../pages/site/DevelopersPage').then((m) => ({ default: m.DevelopersPage })));
const ReferencePage = lazy(() => import('../pages/site/ReferencePage').then((m) => ({ default: m.ReferencePage })));
const TutorialsPage = lazy(() => import('../pages/site/TutorialsPage').then((m) => ({ default: m.TutorialsPage })));
const AboutPage = lazy(() => import('../pages/site/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('../pages/site/ContactPage').then((m) => ({ default: m.ContactPage })));

function Loading() {
  const t = useT();
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-slate-900 text-sm text-slate-300">
      {t('Loading the game…', 'ゲームを読み込み中…')}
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

/** Inside the same Suspense as the page, so it scrolls once the page is really there. */
const page = (element: ReactNode) => (
  <Suspense fallback={<div className="min-h-screen bg-page" />}>
    {element}
    <ScrollToPlace />
  </Suspense>
);

export function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={page(<LandingPage />)} />
        <Route
          path="/drive"
          element={
            thisDevice() === 'phone' ? (
              <PhonePage />
            ) : (
              <Suspense fallback={<Loading />}>
                <DrivePage />
              </Suspense>
            )
          }
        />
        <Route path="/docs" element={page(<DocsPage />)} />
        <Route path="/features" element={page(<FeaturesPage />)} />
        <Route path="/controls" element={page(<ControlsPage />)} />
        <Route path="/downloads" element={page(<DownloadsPage />)} />
        <Route path="/download" element={<Navigate to="/downloads" replace />} />
        <Route path="/install" element={page(<InstallPage />)} />
        <Route path="/tutorials" element={page(<TutorialsPage />)} />
        <Route path="/reference" element={page(<ReferencePage />)} />
        <Route path="/developers" element={page(<DevelopersPage />)} />
        <Route path="/about" element={page(<AboutPage />)} />
        <Route path="/contact" element={page(<ContactPage />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}
