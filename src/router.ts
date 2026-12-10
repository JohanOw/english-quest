// Hash router: #/, #/session, #/done, #/words, #/progress, #/settings, #/practice, #/home
type Screen = () => Promise<void> | void;
const routes = new Map<string, Screen>();
export const route = (path: string, screen: Screen) => routes.set(path, screen);
export const go = (hash: string) => { if (location.hash === hash) void render(); else location.hash = hash; };
export const currentPath = () => (location.hash.replace(/^#/, '') || '/').split('?')[0];

export async function render(): Promise<void> {
  const screen = routes.get(currentPath()) ?? routes.get('/')!;
  try { await screen(); }
  catch (e) {
    console.error(e);
    const app = document.getElementById('app')!;
    app.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'screen';
    p.textContent = `Something went wrong: ${(e as Error).message}. Your data is safe. Reload the app.`;
    app.append(p);
  }
}
export function startRouter(): void { window.addEventListener('hashchange', () => void render()); void render(); }
