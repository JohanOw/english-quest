import { h, mount } from '../ui/dom';
import { getProfile, getSession, getSettings } from '../app/store';
import { dayKey, levelFromXp, weekDays } from '../core/progress';
import { kvGet } from '../db/idb';
import { icon, tabbar } from './shell';
import { go } from '../router';

export async function todayScreen(): Promise<void> {
  const [p, s, settings, lastBackup, sync] = await Promise.all([getProfile(), getSession(), getSettings(), kvGet<number>('lastBackup'), kvGet<{ token?: string }>('sync')]);
  const lv = levelFromXp(p.xp);
  const today = s && s.date === dayKey() ? s : undefined;
  const doneToday = p.daysDone.includes(dayKey());
  const started = !!today && !today.done && (today.step > 0 || today.question > 0);
  const week = weekDays(p.daysDone);
  const daysThisWeek = week.filter((d) => d.done).length;
  const total = today?.steps.length ?? 7;
  const at = doneToday ? total : today?.step ?? 0;
  const left = Math.max(0, total - at);
  const lvPct = Math.round((lv.into / lv.need) * 100);

  const backupOld = !sync?.token && p.programmeCount > 0 && (!lastBackup || Date.now() - lastBackup > settings.backupReminderDays * 86400000);

  mount(
    h('main', { class: 'screen' },
      // Header: level ring, XP bar, coin pill, settings (board: Main / Today).
      h('div', { class: 'row between' },
        h('div', { class: 'row', style: 'gap:10px' },
          h('div', { class: 'ring', style: `--p:${lvPct}%`, 'aria-label': `Level ${lv.level}` }, h('b', {}, String(lv.level))),
          h('div', {}, h('p', { class: 'small', style: 'font-weight:700' }, `Level ${lv.level}`), h('div', { class: 'minibar' }, h('i', { style: `width:${lvPct}%` })))),
        h('div', { class: 'row', style: 'gap:8px' },
          h('span', { class: 'pill amber' }, icon('coin', 16), String(p.coins)),
          h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => go('#/settings') }, icon('gear', 20)))),

      h('div', { class: 'glass', style: 'border-radius:20px;padding:12px 14px' },
        h('div', { class: 'row between', style: 'margin-bottom:10px' }, h('p', { class: 'cap' }, 'This week'), h('span', { class: 'small muted' }, `${daysThisWeek}/5 for the bonus`)),
        h('div', { class: 'week' }, week.map((d) => h('div', { class: `d${d.done ? ' done' : ''}${d.today ? ' today' : ''}` }, d.label, h('b', {}))))),

      h('section', { class: 'hero' },
        h('p', { class: 'cap teal' }, doneToday ? 'Today · done' : `Today · step ${Math.min(at + 1, total)} of ${total}`),
        h('h1', {}, doneToday ? 'Nice work today' : started ? 'Pick up where you left off' : 'Ready for today?'),
        h('p', { class: 'sub' }, doneToday ? 'Come back tomorrow, or practise your words.' : 'Warm-up, a new expression, grammar, reading or listening, a false friend and your words.'),
        h('div', { class: 'steps', 'aria-hidden': 'true' }, Array.from({ length: total }, (_, i) => h('i', { class: i < at ? 'done' : i === at && !doneToday ? 'now' : '' }))),
        doneToday
          ? h('button', { class: 'btn ghost', onclick: () => go('#/practice?quick') }, 'Quick practice')
          : h('button', { class: 'btn', onclick: () => go('#/session') }, icon('play', 18), started ? 'Continue' : 'Start'),
        doneToday ? null : h('div', { class: 'meta' }, h('span', {}, `~${left * 2} min left`), h('span', { class: 'pill teal', style: 'padding:3px 10px;font-size:13px' }, `${left} steps`))),

      h('div', { class: 'tiles' },
        h('a', { class: 'glass-tile locked', href: '#/home' }, h('span', { class: 'tile-icon amber' }, icon('home', 20)), h('b', {}, 'My Home'), h('span', { class: 'small muted' }, `Coming later · ${p.coins} coins saved`)),
        h('a', { class: 'glass-tile', href: '#/practice' }, h('span', { class: 'tile-icon teal' }, icon('practice', 20)), h('b', {}, 'Practice'), h('span', { class: 'small muted' }, 'Translate, write'))),

      backupOld ? h('div', { class: 'card stack' }, h('p', { class: 'small' }, 'Your progress is only on this device. Save a backup or turn on GitHub sync.'), h('button', { class: 'btn small ghost', onclick: () => go('#/settings') }, 'Open backup settings')) : null),
    tabbar());
}
