import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { initConditionalWebPolyfills } from './lib/polyfills';
import './styles/app.css';

initConditionalWebPolyfills();

registerSW({
  immediate: true
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
