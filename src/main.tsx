import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { RepositoryProvider } from './app/RepositoryContext';
import { AppErrorBoundary } from './shared/ui';
import { ThemeProvider } from './context/ThemeContext';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('ServiceWorker registration failed:', err);
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary scopeLabel="MoaBogo 애플리케이션" variant="root">
      <ThemeProvider>
        <RepositoryProvider>
          <App />
        </RepositoryProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  </React.StrictMode>
);
