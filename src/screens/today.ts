import { h, mount } from '../ui/dom';
import { getProfile, getSession, loadPacks } from '../app/store';
import { dayKey, levelFromXp, weekDays } from '../core/progress';
import { icon, tabbar } from './shell';
import { go } from '../router';
import { PIP } from '../art/pip';

const MOTIFS = ['chat', 'ear', 'pen'];
const TILT = [-4, 3, -2, 2, -3, 1, -1];

function pip(pose: 'sit' | 'cheer' | 'sleep'): HTMLElement {
  const d = h('div', { class: 'qpip', 'aria-hidden': 'true' });
  d.innerHTML = `<svg viewBox="-27 -50 54 62">${PIP[pose]}</svg>`;
  return d;
}

export async function todayScreen(): Promise<void> {
  const [p, s, packs] = await Promise.all([getProfile(), getSession(), loadPacks()]);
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
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const questName = hour >= 18 ? "Tonight's quest" : "Today's quest";
  const steps = today?.steps ?? [];
  const current = steps[Math.min(at, steps.length - 1)];

  const stepAt = (i: number) => (i < at || doneToday ? 'done' : i === at ? 'now' : 'todo');
  const path = h('div', { class: 'qpath', 'aria-hidden': 'true' });
  for (let i = 0; i < total; i++) {
    const st = stepAt(i);
    if (i) path.append(h('div', { class: `ln${st === 'done' ? ' done' : ''}` }));
    path.append(h('div', { class: `dot ${st}` }, st === 'done' ? icon('check', 14) : null));
  }

  const passage = steps.find((x) => x.kind === 'input');
  const passageType = packs.flatMap((pk) => pk.passages).find((ps) => ps.id === passage?.ref)?.type;
  const row = (kind: string, label: string, text: string, ic: string, tint: string, color: string, idx: number) => {
    const st = idx < 0 ? 'todo' : stepAt(idx);
    const span = h('span', { class: 'qi', style: `background:${tint};color:${color}` }, icon(ic, 18));
    return h('div', { class: `qrow${st === 'done' ? ' past' : ''}`, 'data-kind': kind },
      span, h('div', { style: 'flex:1;min-width:0' }, h('div', { class: 'cap', style: 'font-size:10px' }, label), h('div', { class: 'qt' }, text)),
      st === 'now' ? h('span', { class: 'cap', style: 'color:var(--accent)' }, 'now') : st === 'done' ? icon('check', 16) : null);
  };
  const idxOf = (k: string) => steps.findIndex((x) => x.kind === k);
  const rows = h('div', { class: 'qrows' },
    row('expression', 'Expression', steps[idxOf('expression')]?.title ?? 'A new expression', 'chat', 'rgba(57,116,255,.16)', '#5B8CFF', idxOf('expression')),
    row('grammar', 'Grammar', steps[idxOf('grammar')]?.title ?? 'Grammar in context', 'pen', 'rgba(216,166,87,.16)', 'var(--accent)', idxOf('grammar')),
    row('input', passageType === 'reading' ? 'Reading' : 'Listening', passage?.title ?? 'Reading or listening', passageType === 'reading' ? 'eye' : 'ear', 'rgba(217,130,91,.16)', '#D9825B', idxOf('input')));

  const stampKids = week.map((d, i) => {
    const cls = d.done ? 'done' : d.today ? 'today' : 'todo';
    return h('div', { class: `stamp ${cls}`, style: `--r:${TILT[i]}deg`, 'aria-label': `${d.label}${d.done ? ', done' : d.today ? ', today' : ''}` },
      d.done ? icon(MOTIFS[i % 3], 16) : d.today ? icon('today', 16) : null, h('span', {}, d.label));
  });

  mount(
    h('main', { class: 'screen' },
      h('div', { class: 'today-head' },
        h('div', { class: 'row', style: 'gap:12px;min-width:0;flex:1' },
          h('div', { class: 'avatar', 'aria-hidden': 'true' }, 'E'),
          h('div', { style: 'flex:1;min-width:0' },
            h('div', { class: 'serif', style: 'font-size:19px;line-height:1.15' }, greeting),
            h('div', { class: 'row small', style: 'gap:8px;margin-top:4px' }, h('b', { style: 'color:var(--accent)' }, `Lv ${lv.level}`), h('div', { class: 'lvbar', role: 'progressbar', 'aria-valuenow': String(lvPct), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'XP to next level' }, h('i', { style: `width:${lvPct}%` })), h('span', { class: 'muted' }, `${lv.into}/${lv.need} XP`)))),
        h('div', { class: 'row', style: 'gap:8px' },
          h('span', { class: 'coin' }, icon('coin', 16), p.coins.toLocaleString('en-GB')),
          h('button', { class: 'gear', 'aria-label': 'Settings', onclick: () => go('#/settings') }, icon('gear', 18)))),

      h('div', { style: 'margin-top:22px' }, h('div', { class: 'cap' }, 'Your week'), h('div', { class: 'small muted', style: 'margin-top:3px' }, `${daysThisWeek} stamp${daysThisWeek === 1 ? '' : 's'} · ${Math.max(0, 5 - daysThisWeek)} more for the weekly bonus`)),
      h('div', { class: 'stamps', style: 'margin-top:2px' }, stampKids),

      h('section', { class: 'paper quest' },
        h('div', { class: 'row', style: 'align-items:flex-start;gap:12px' },
          h('div', { style: 'flex:1;min-width:0' },
            h('div', { class: 'cap', style: 'color:var(--accent)' }, doneToday ? `${questName} · done` : `${questName} · step ${Math.min(at + 1, total)} of ${total}`),
            h('h1', { class: 'qtitle' }, doneToday ? 'Nice work today' : started && current ? current.title : 'Ready for today?'),
            h('div', { class: 'small muted', style: 'margin-top:6px' }, doneToday ? 'Come back tomorrow, or practise your words.' : `About ${Math.max(left, 1) * 2} minutes left`)),
          pip(doneToday ? 'cheer' : 'sit')),
        path,
        rows,
        doneToday
          ? h('button', { class: 'btn', style: 'min-height:56px;font-size:17px', onclick: () => go('#/practice?quick') }, 'Quick practice')
          : h('button', { class: 'btn', style: 'min-height:56px;font-size:17px', onclick: () => go('#/session') }, started ? 'Continue the quest' : 'Start the quest'))),
    tabbar());
}
