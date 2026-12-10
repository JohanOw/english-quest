import { h, mount } from '../ui/dom';
import { getProfile, getSession } from '../app/store';
import { levelFromXp, weekDays } from '../core/progress';
import { go } from '../router';

export async function doneScreen(): Promise<void> {
  const [s, p] = await Promise.all([getSession(), getProfile()]);
  if (!s?.done) return go('#/');
  const rate = s.total ? Math.round((s.correct / s.total) * 100) : 0;
  const lv = levelFromXp(p.xp);
  const days = weekDays(p.daysDone).filter((d) => d.done).length;
  mount(h('main', { class: 'screen' },
    h('h1', {}, 'Programme complete'),
    h('p', { class: 'muted' }, rate >= 85 ? 'Strong session. Tomorrow’s grammar will be a little harder.' : rate >= 60 ? 'Good session. Missed items come back in another form.' : 'Thanks for showing up. Missed items come back tomorrow, in an easier form.'),
    h('div', { class: 'row' },
      h('div', { class: 'card grow' }, h('div', { class: 'big-number' }, `+${s.xp}`), h('p', { class: 'muted small' }, 'XP')),
      h('div', { class: 'card grow' }, h('div', { class: 'big-number', style: 'color:var(--amber)' }, `+${s.coins}`), h('p', { class: 'muted small' }, 'coins'))),
    h('div', { class: 'card stack' }, h('p', {}, `${s.correct}/${s.total} answers right (${rate}%)`), h('p', { class: 'small muted' }, `Level ${lv.level} · ${lv.into}/${lv.need} XP · ${days} day${days === 1 ? '' : 's'} this week`)),
    h('div', { class: 'bottom' }, h('button', { class: 'btn', onclick: () => go('#/') }, 'Back to Today'), h('button', { class: 'btn ghost', onclick: () => go('#/words') }, 'See my words'))));
}
