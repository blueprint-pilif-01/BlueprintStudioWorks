import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import 'lenis/dist/lenis.css'
import App from './App.tsx'
import { applyPerformanceTierClass } from './lib/device'
import { LanguageProvider } from './contexts/language-context'
import { AuthProvider } from './contexts/auth-context'
import { ThemeProvider } from './contexts/theme-context'

applyPerformanceTierClass()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <AuthProvider>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </AuthProvider>
    </LanguageProvider>
  </StrictMode>,
)
