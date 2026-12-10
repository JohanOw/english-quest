// My Home (board HomeV5): a cutaway house, display only. Buying and placing furniture comes with Build 2.
// Coins and level are real; the shop and the armchair target are fixed showcase values.
import { h, mount } from '../ui/dom';
import { getProfile } from '../app/store';
import { levelFromXp } from '../core/progress';
import { icon, tabbar } from './shell';
import { isDark } from '../ui/theme';

const ARMCHAIR = 450;
const SHOP: { id: string; name: string; art: string; price?: number; owned?: boolean; lv?: number }[] = [
  { id: 'armchair', name: 'Armchair', art: 'armchair', price: ARMCHAIR },
  { id: 'lamp', name: 'Floor lamp', art: 'lamp', owned: true },
  { id: 'rug', name: 'Sage rug', art: 'rug', price: 120 },
  { id: 'shelf', name: 'Bookcase', art: 'shelf', lv: 6 },
];

export async function homeScreen(): Promise<void> {
  const p = await getProfile();
  const { level } = levelFromXp(p.xp);
  const art = await import('../art/house'); // ~600 KB of own SVG, loaded only on this screen
  const theme = isDark() ? 'night' : 'day';
  const lockedKey = level >= 12 ? 'none' : level >= 8 ? 'garage' : 'both';
  const open = 4 + (level >= 8 ? 1 : 0) + (level >= 12 ? 1 : 0);
  const pct = Math.min(100, Math.round((p.coins / ARMCHAIR) * 100));

  const wrap = h('div', { class: 'house-wrap' });
  wrap.innerHTML = art.HOUSES[`${theme}.${lockedKey}`];
  const badge = (room: string, lv: number) => {
    const [x, y] = art.ROOM_CENTERS[room];
    return h('div', { class: 'lockbadge', style: `left:${(x / 354) * 100}%;top:${(y / 272) * 100}%`, 'aria-label': `${room}, unlocks at level ${lv}` }, icon('lock', 11), `Lv ${lv}`);
  };
  if (level < 8) wrap.append(badge('Study', 8));
  if (level < 12) wrap.append(badge('Garage', 12));

  const card = (s: (typeof SHOP)[number]) => {
    const th = h('div', { class: 'thumb' });
    th.innerHTML = art.ITEMS[`${theme}.${s.art}`];
    return h('div', { class: `shop-card paper${s.id === 'armchair' ? ' next' : ''}${s.lv ? ' dim' : ''}` }, th,
      h('b', { style: 'font-size:12px;white-space:nowrap;text-align:center' }, s.name),
      s.owned ? h('span', { class: 'small', style: 'color:var(--ok);font-weight:800;text-align:center' }, 'Owned')
        : s.lv ? h('span', { class: 'small muted', style: 'font-weight:700;text-align:center' }, `Lv ${s.lv}`)
        : h('span', { class: 'coin', style: 'padding:2px 7px 2px 4px;font-size:12px;gap:3px;align-self:center' }, icon('coin', 12), String(s.price)));
  };

  mount(h('main', { class: 'screen' },
    h('div', { class: 'row between' }, h('h1', {}, 'My Home'), h('span', { class: 'coin' }, icon('coin', 16), p.coins.toLocaleString('en-GB'))),
    h('div', { class: 'row', style: 'gap:8px;margin-top:-6px' }, h('span', { class: 'cap', style: 'color:var(--terra)' }, 'Your home'), h('span', { class: 'small muted' }, `${open} of 6 rooms open`)),
    wrap,
    h('div', { class: 'paper row', style: 'padding:12px 14px' },
      h('div', { style: 'width:30px;height:24px;border:1.5px dashed var(--brass);border-radius:6px;flex-shrink:0' }),
      h('div', { style: 'flex:1' },
        h('div', { style: 'font-weight:700;font-size:15px' }, 'Next: an armchair for the living room'),
        h('div', { class: 'progress', style: 'height:6px;margin-top:7px', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `width:${pct}%` })),
        h('div', { class: 'small muted', style: 'margin-top:5px' }, `${Math.min(p.coins, ARMCHAIR)} of ${ARMCHAIR} coins`))),
    h('div', { class: 'row between' }, h('span', { class: 'cap' }, 'Shop · living room'), h('span', { class: 'small muted', style: 'font-weight:700' }, 'Coming soon')),
    h('div', { class: 'shop' }, SHOP.map(card))),
    tabbar());
}
