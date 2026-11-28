import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { RepositoryProvider } from './app/RepositoryContext';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import './index.css';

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
