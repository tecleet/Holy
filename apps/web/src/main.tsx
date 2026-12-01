import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { initConditionalWebPolyfills } from './lib/polyfills';
import './styles/app.css';

initConditionalWebPolyfills();

// Ensure returning visitors immediately pick up updated JS + Service Worker bundles on controller change.
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadedForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloadedForUpdate) {
      reloadedForUpdate = true;
      window.location.reload();
    }
  });
}

registerSW({
  immediate: true
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
