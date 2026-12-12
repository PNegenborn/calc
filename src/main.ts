import { mount } from 'svelte';
import App from './App.svelte';
import './ui/theme.css';
import { getSettings } from './ui/settings';
import { applyTheme } from './ui/theme';

applyTheme(getSettings().theme); // before the first paint: no flash of the other theme

mount(App, { target: document.getElementById('app')! });

// Offline support for the installed app (only in the build; browsers only
// allow service workers on https and localhost).
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', async () => {
    try {
      // updateViaCache 'none': always ask the server for a new sw.js, never the browser cache
      const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      // An app that stays open in the background: look for a new version when it comes back
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    } catch (err) {
      console.warn('Service worker:', err);
    }
  });
}
