import { h, mount } from '../ui/dom';
import { getProfile, getSession } from '../app/store';
import { levelFromXp, weekDays } from '../core/progress';
import { go } from '../router';
import { getSyncConfig, pushNow } from '../data/sync';
import { exportToFile } from '../data/backup';
import { askConflict } from '../app/autosync';
import { PIP } from '../art/pip';

export interface ScoreData {
  title: string;
  correct: number;
  total: number;
  xp: number;
  coins: number;
  /** Own words answered in this run. */
  words: number;
  note?: string;
  extra?: string;
}

const stat = (value: string, label: string, color?: string) =>
  h('div', { class: 'card grow stat' }, h('div', { class: 'big-number', style: color ? `color:${color}` : '' }, value), h('p', { class: 'muted small' }, label));

/** The compact end-of-run page: score, accuracy, rewards, words, then sync (if set up) or export, and Done. */
export async function scorePage(d: ScoreData, onDone: () => void, extraButtons: HTMLElement[] = []): Promise<HTMLElement> {
  const rate = d.total ? Math.round((d.correct / d.total) * 100) : 0;
  const synced = !!(await getSyncConfig())?.token;
  const status = h('p', { class: 'small muted', 'aria-live': 'polite' });
  const action = synced
    ? h('button', { class: 'btn ghost', onclick: async (e: Event) => {
        const b = e.currentTarget as HTMLButtonElement; b.disabled = true; status.textContent = 'Syncing…';
        try {
          const r = await pushNow();
          if (r === 'conflict') { status.textContent = 'Two versions found. Choose which to keep.'; await askConflict(); }
          else status.textContent = r === 'pushed' ? 'Synced to GitHub.' : 'Already up to date on GitHub.';
        } catch (err) { status.textContent = `Sync failed: ${(err as Error).message}`; }
        b.disabled = false;
      } }, 'Sync to GitHub')
    : h('button', { class: 'btn ghost', onclick: async () => {
        const r = await exportToFile();
        status.textContent = r === 'cancelled' ? 'Backup cancelled.' : 'Backup file ready.';
      } }, 'Export backup');
  const pip = h('div', { class: 'qpip score-pip', 'aria-hidden': 'true' });
  pip.innerHTML = `<svg viewBox="-27 -50 54 62">${PIP[rate >= 60 ? 'cheer' : 'sit']}</svg>`;
  return h('div', { class: 'intro stack score-page' },
    h('div', { class: 'row', style: 'align-items:center;gap:12px' }, h('div', { class: 'grow stack', style: 'gap:6px' }, h('h1', {}, d.title), h('p', { class: 'muted' }, d.note ?? '')), pip),
    h('div', { class: 'row' }, stat(`${d.correct}/${d.total}`, 'score'), stat(`${rate}%`, 'accuracy')),
    h('div', { class: 'row' }, stat(`+${d.xp}`, 'XP'), stat(`+${d.coins}`, 'coins', 'var(--amber)'), stat(String(d.words), d.words === 1 ? 'word reviewed' : 'words reviewed')),
    d.extra ? h('p', { class: 'small muted' }, d.extra) : null,
    status,
    h('div', { class: 'bottom' }, h('button', { class: 'btn', onclick: onDone }, 'Done'), action, ...extraButtons));
}

export async function doneScreen(): Promise<void> {
  const [s, p] = await Promise.all([getSession(), getProfile()]);
  if (!s?.done) return go('#/');
  const rate = s.total ? Math.round((s.correct / s.total) * 100) : 0;
  const lv = levelFromXp(p.xp);
  const days = weekDays(p.daysDone).filter((d) => d.done).length;
  const words = s.steps.flatMap((st) => st.itemIds).filter((id) => id.startsWith('word:')).length;
  const page = await scorePage({
    title: 'Programme complete', correct: s.correct, total: s.total, xp: s.xp, coins: s.coins, words,
    note: rate >= 85 ? 'Strong session. Tomorrow’s grammar will be a little harder.' : rate >= 60 ? 'Good session. Missed items come back in another form.' : 'Thanks for showing up. Missed items come back tomorrow, in an easier form.',
    extra: `Level ${lv.level} · ${lv.into}/${lv.need} XP · ${days} day${days === 1 ? '' : 's'} this week`,
  }, () => go('#/'), [h('button', { class: 'btn ghost', onclick: () => go('#/words') }, 'See my words')]);
  mount(h('main', { class: 'screen' }, page));
}
