import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@phosphor-icons/web/duotone';
import '@phosphor-icons/web/bold';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then(reg => {
        const checkUpdate = () => reg.update().catch(() => {});

        // Check immediately on launch
        checkUpdate();

        // Check whenever user switches back to the app
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        });

        // Background check every 60s while app stays open
        window.setInterval(checkUpdate, 60_000);
      })
      .catch(err => {
        console.error('[KRYO SW] Registration failed:', err);
      });
  });
}
