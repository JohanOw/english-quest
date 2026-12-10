/* Colour theme: 'system' follows the phone, 'light'/'dark' force it. The CSS reads html[data-theme]. */
const BAR = { light: '#F5EFE6', dark: '#1B1925' };
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let current: 'system' | 'light' | 'dark' = 'system';

function syncBar(): void {
  const dark = current === 'dark' || (current === 'system' && !!media?.matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? BAR.dark : BAR.light);
}

export function applyTheme(theme: 'system' | 'light' | 'dark' = 'system'): void {
  current = theme;
  try { localStorage.setItem('eq-theme', theme); } catch { /* private mode: theme still applies for this visit */ }
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  syncBar();
}
media?.addEventListener?.('change', syncBar);

/** True when the Evening (dark) look is active, from the saved choice or the phone setting. */
export function isDark(): boolean {
  const t = document.documentElement.dataset.theme;
  return t === 'dark' || (t !== 'light' && !!media?.matches);
}
