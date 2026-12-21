import { Capacitor } from '@capacitor/core';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './hooks/useLanguage.tsx';
import './index.css';

try {
  if (typeof document !== 'undefined' && Capacitor.isNativePlatform()) {
    document.documentElement.classList.add('mtf-native-app');
  }
} catch {
  // ignore outside Capacitor runtime
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </ErrorBoundary>
);
