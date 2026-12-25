import './fx';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import App from './App';
import './index.css';

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration()],
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0.5,
  });
}

// Auto-reload once if a new deployment invalidated a lazy-loaded JS chunk hash
window.addEventListener('vite:preloadError', (event) => {
  const key = 'gg_chunk_reload';
  if (!sessionStorage.getItem(key)) {
    event.preventDefault();
    sessionStorage.setItem(key, '1');
    window.location.reload();
  }
});

// Clear reload guard after successful boot so future deploys can also recover
window.addEventListener('load', () => {
  sessionStorage.removeItem('gg_chunk_reload');
});

function ErrorFallback({ resetError }: { resetError: () => void }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background: 'var(--bg-page, #F6F7F1)',
        color: 'var(--text-primary, #1f2b1f)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 400,
          background: 'var(--bg-card, #ffffff)',
          border: '1px solid var(--border, #dbe3cf)',
          borderRadius: 16,
          padding: '1.75rem',
          textAlign: 'center',
          boxShadow: '0 8px 30px rgba(31, 77, 43, 0.08)',
        }}
      >
        <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.25rem' }}>Something went wrong</h2>
        <p style={{ margin: '0 0 1.25rem', fontSize: '0.875rem', color: 'var(--text-secondary, #526152)', lineHeight: 1.5 }}>
          The screen hit an unexpected error. Your saved business data is safe.
        </p>
        <div style={{ display: 'flex', gap: '0.625rem', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={resetError}
          >
            Try Again
          </button>
          <button
            type="button"
            className="btn btn-primary-owner"
            onClick={() => window.location.reload()}
          >
            Reload App
          </button>
        </div>
      </div>
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary fallback={({ resetError }) => <ErrorFallback resetError={resetError} />}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </Sentry.ErrorBoundary>
  </React.StrictMode>,
);
