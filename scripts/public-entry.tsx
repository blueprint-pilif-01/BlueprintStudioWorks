import { MemoryRouter } from 'react-router-dom';
import type { PropsWithChildren } from 'react';
import App from '../src/App';
import { LanguageProvider } from '../src/contexts/language-context';
import { ThemeProvider } from '../src/contexts/theme-context';
import { AuthProvider } from '../src/contexts/auth-context';

export const pages = [
  {
    "path": "/"
  },
  {
    "path": "/contact",
    "title": "Contact | Blueprint Studio Works"
  },
  {
    "path": "/pricing",
    "title": "Pricing | Blueprint Studio Works"
  },
  {
    "path": "/process",
    "title": "Process | Blueprint Studio Works"
  },
  {
    "path": "/portfolio",
    "title": "Portfolio | Blueprint Studio Works"
  },
  {
    "path": "/portfolio/simple",
    "title": "Simple sites | Blueprint Studio Works"
  },
  {
    "path": "/portfolio/complex",
    "title": "Complex sites | Blueprint Studio Works"
  },
  {
    "path": "/portfolio/webapps",
    "title": "Web apps | Blueprint Studio Works"
  },
  {
    "path": "/terms",
    "title": "Terms | Blueprint Studio Works"
  },
  {
    "path": "/privacy",
    "title": "Privacy | Blueprint Studio Works"
  }
];

export function elementFor(path: string) {
  const Router = ({ children }: PropsWithChildren) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>;
  return <LanguageProvider><AuthProvider><ThemeProvider><App RouterComponent={Router} /></ThemeProvider></AuthProvider></LanguageProvider>;
}
