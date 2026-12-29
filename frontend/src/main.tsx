import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './app/App';
import './app/index.css';
import { applyTheme } from './app/theme';

applyTheme();

const root = document.getElementById('root')!;
const site = (
  <StrictMode>
    <BrowserRouter basename={/^\/ja(\/|$)/.test(location.pathname) ? '/ja' : '/'}>
      <App />
    </BrowserRouter>
  </StrictMode>
);
// The finished page is already in the file (prerender.tsx); React takes it over. Not so while developing, or on the 404 page.
if (root.firstElementChild && !root.querySelector('[data-missing]')) hydrateRoot(root, site);
else createRoot(root).render(site);
