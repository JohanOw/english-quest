// GitHub-first sync. GitHub holds the master copy; the phone database is the working copy used offline.
// - launch, return to the front, back online: reconcile() (pull if GitHub changed, push if only the phone changed)
// - after each change: syncSoon() pushes
// - leaving the app: last push (keepalive)
// - both sides changed: a sheet asks which version to keep. Nothing is overwritten silently.
import { pushNow, pullPacks, reconcile, resolveConflict, type SyncResult } from '../data/sync';
import { forgetPacks } from './store';
import { currentPath, render } from '../router';
import { h, sheet, toast } from '../ui/dom';

let timer: number | undefined;
let asking = false;

async function askConflict(): Promise<void> {
  if (asking) return;
  asking = true;
  try {
    const keep = await sheet('Two versions of your progress',
      h('div', { class: 'stack' },
        h('p', {}, 'GitHub has changes from another device, and this phone has changes that are not on GitHub yet.'),
        h('p', { class: 'small muted' }, 'Choose the version to keep. GitHub keeps every older version in its history, and "Keep GitHub" can be undone once in Settings.')),
      [{ label: 'Keep GitHub version', value: 'github' }, { label: 'Keep this phone’s version', value: 'phone', kind: 'ghost' }]);
    if (!keep) return; // closed: stays in conflict, asked again next time
    await resolveConflict(keep);
    if (keep === 'github') { forgetPacks(); void render(); }
    toast(keep === 'github' ? 'Loaded the GitHub version' : 'GitHub updated with this phone’s version');
  } catch (e) { toast((e as Error).message, 4500); }
  finally { asking = false; }
}

async function handle(p: Promise<SyncResult | 'unchanged'>): Promise<void> {
  try {
    const r = await p;
    if (r === 'conflict') await askConflict();
    else if (r === 'pulled') { forgetPacks(); void render(); toast('Updated from GitHub'); }
  } catch { /* error saved in the sync config, shown in Settings */ }
}

export function syncSoon(delay = 1500): void {
  clearTimeout(timer);
  timer = window.setTimeout(() => { void handle(pushNow()); }, delay);
}

/** Pull-or-push now (launch, return to the app, back online). */
/** Not during a session or a practice round: replacing data mid-exercise would lose the answer in progress. */
export const syncNow = async (): Promise<void> => {
  if (currentPath() === '/session' || currentPath() === '/practice') return;
  await handle(reconcile());
  await getNewPacks(true);
};
export { askConflict };

/** Imports new question packs from GitHub's packs/ folder. Never throws; quiet when nothing changed unless asked. */
export async function getNewPacks(quiet: boolean): Promise<void> {
  try {
    const r = await pullPacks();
    if (r.added.length) {
      forgetPacks();
      if (currentPath() !== '/session' && currentPath() !== '/practice') void render();
      toast(`New questions: ${r.added.join(', ')}`, 4000);
    } else if (!quiet) toast(r.failed.length ? `Could not read: ${r.failed.join(', ')}` : 'No new questions on GitHub');
  } catch (e) { if (!quiet) toast((e as Error).message, 4500); }
}

export function installAutoSync(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') pushNow({ keepalive: true }).catch(() => undefined);
    else void syncNow();
  });
  window.addEventListener('online', () => void syncNow());
  void syncNow();
}
