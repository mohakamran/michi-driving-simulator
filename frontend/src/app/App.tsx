import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { NotFoundPage } from '../pages/site/NotFoundPage';
import { PageTitle } from '../seo/PageTitle';

// The home page comes first and alone; each other page is loaded when it is opened.
const DocsPage = lazy(() => import('../pages/DocsPage').then((m) => ({ default: m.DocsPage })));
const FeaturesPage = lazy(() => import('../pages/site/FeaturesPage').then((m) => ({ default: m.FeaturesPage })));
const TutorialsPage = lazy(() => import('../pages/site/TutorialsPage').then((m) => ({ default: m.TutorialsPage })));
const ControlsPage = lazy(() => import('../pages/site/ControlsPage').then((m) => ({ default: m.ControlsPage })));
const ReferencePage = lazy(() => import('../pages/site/ReferencePage').then((m) => ({ default: m.ReferencePage })));
const InstallPage = lazy(() => import('../pages/site/InstallPage').then((m) => ({ default: m.InstallPage })));
const DownloadsPage = lazy(() => import('../pages/site/DownloadsPage').then((m) => ({ default: m.DownloadsPage })));
const DevelopersPage = lazy(() => import('../pages/site/DevelopersPage').then((m) => ({ default: m.DevelopersPage })));
const AboutPage = lazy(() => import('../pages/site/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('../pages/site/ContactPage').then((m) => ({ default: m.ContactPage })));

/** A new page opens at its top, or at the section the link names. */
function ScrollToPlace() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const to = hash && document.getElementById(hash.slice(1));
    if (to) to.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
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
    <>
      <PageTitle />
      <Routes>
        <Route path="/" element={page(<LandingPage />)} />
        <Route path="/docs" element={page(<DocsPage />)} />
        <Route path="/features" element={page(<FeaturesPage />)} />
        <Route path="/tutorials" element={page(<TutorialsPage />)} />
        <Route path="/controls" element={page(<ControlsPage />)} />
        <Route path="/reference" element={page(<ReferencePage />)} />
        <Route path="/install" element={page(<InstallPage />)} />
        <Route path="/downloads" element={page(<DownloadsPage />)} />
        <Route path="/developers" element={page(<DevelopersPage />)} />
        <Route path="/about" element={page(<AboutPage />)} />
        <Route path="/contact" element={page(<ContactPage />)} />
        <Route path="/drive" element={<Navigate to="/downloads" replace />} />
        <Route path="/download" element={<Navigate to="/downloads" replace />} />
        <Route path="*" element={page(<NotFoundPage />)} />
      </Routes>
    </>
  );
}
