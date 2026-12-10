/* Runs before the first paint: applies the saved Light/Dark choice so the page never flashes the other theme.
   The choice is mirrored in localStorage by src/ui/theme.ts (a display preference, not learning data). */
(function () {
  try {
    var t = localStorage.getItem('eq-theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    var dark = t === 'dark' || (t !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#252333' : '#f6f3fa');
  } catch (e) { /* storage blocked: fall back to the system theme */ }
})();
