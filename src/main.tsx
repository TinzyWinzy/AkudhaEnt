import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { AuthProvider } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import App from './App.tsx';
import './index.css';

// Recover automatically when a deployed lazy chunk was cached before a
// content hash changed. Clearing the app caches lets the reload receive the
// current index and matching assets instead of showing an error boundary.
let staleAssetRecoveryStarted = false;
async function recoverFromStaleAssets() {
  if (staleAssetRecoveryStarted) return;
  const reloadKey = 'akudha-stale-asset-reload';
  if (sessionStorage.getItem(reloadKey)) return;
  staleAssetRecoveryStarted = true;
  sessionStorage.setItem(reloadKey, '1');
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('akudha-')).map(key => caches.delete(key)));
  }
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
  }
  window.location.reload();
}

window.addEventListener('vite:preloadError', event => {
  event.preventDefault();
  void recoverFromStaleAssets().catch(() => window.location.reload());
});

window.addEventListener('unhandledrejection', event => {
  const message = event.reason instanceof Error ? event.reason.message : String(event.reason ?? '');
  if (/Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed/i.test(message)) {
    event.preventDefault();
    void recoverFromStaleAssets().catch(() => window.location.reload());
  }
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service Worker registration failed; the app still retains inventory in IndexedDB.
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
