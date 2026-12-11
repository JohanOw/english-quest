import { studioScreen } from './screens/studio';
import './styles/app.css';
import { route, startRouter } from './router';
import { todayScreen } from './screens/today';
import { sessionScreen } from './screens/session';
import { doneScreen } from './screens/done';
import { wordsScreen } from './screens/words';
import { practiceScreen } from './screens/practice';
import { progressScreen } from './screens/progress';
import { settingsScreen } from './screens/settings';
import { homeScreen } from './screens/home';
import { getSettings } from './app/store';
import { configureAudio } from './ui/audio';
import { installAutoSync } from './app/autosync';
import { applyTheme } from './ui/theme';

route('/', todayScreen);
route('/session', sessionScreen);
route('/done', doneScreen);
route('/words', wordsScreen);
route('/practice', practiceScreen);
route('/progress', progressScreen);
route('/settings', settingsScreen);
route('/home', homeScreen);
route('/studio', studioScreen);

(async () => {
  const s = await getSettings();
  configureAudio({ rate: s.speechRate, sound: s.sound });
  applyTheme(s.theme);
  installAutoSync();
  // Ask the browser not to clear our data under storage pressure (best effort).
  navigator.storage?.persist?.().catch(() => undefined);
  startRouter();
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    // When a new version takes over an already controlled page, reload once so the new files are used.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => undefined);
  }
})();
