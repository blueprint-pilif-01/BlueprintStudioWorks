import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import 'lenis/dist/lenis.css'
import App from './App.tsx'
import { applyPerformanceTierClass } from './lib/device'
import { LanguageProvider } from './contexts/language-context'
import { AuthProvider } from './contexts/auth-context'
import { ThemeProvider } from './contexts/theme-context'

applyPerformanceTierClass()

const root = document.getElementById("root")!;
const application = (
  <StrictMode>
    <LanguageProvider>
      <AuthProvider>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </AuthProvider>
    </LanguageProvider>
  </StrictMode>
);
const path = window.location.pathname.replace(/\/index\.html$/, "").replace(/\/+$/, "") || "/";
if (root.dataset.renderedRoute === path) {
  // Directory-based hosts can add a slash to the route used for prerendering.
  if (window.location.pathname !== path) {
    const url = new URL(window.location.href);
    url.pathname = path;
    window.history.replaceState(window.history.state, "", url);
  }
  hydrateRoot(root, application);
} else {
  createRoot(root).render(application);
}
