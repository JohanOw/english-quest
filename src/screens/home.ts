// My Home (board HomeV5): the cutaway house drawn from the save. Tap a room to see its shop, buy furniture with coins.
import { h, mount, sheet, toast } from '../ui/dom';
import { buyItem, getProfile, ownedItems } from '../app/store';
import { levelFromXp } from '../core/progress';
import { ITEMS, ROOM_INFO, coinsPerDay, lockedRooms, nextGoal, openRoomCount, sessionsTo, type CatalogItem } from '../core/home';
import { all } from '../db/idb';
import { drawHouse, drawItem, type PipPose, type RoomId } from '../art/houseRender';
import type { LedgerLine } from '../core/types';
import { icon, tabbar } from './shell';
import { isDark } from '../ui/theme';

const W = 354, H = 272, K = 0.74; // board HomeV5 frame
let room: RoomId = 'living';

const nightHour = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 7;

export async function homeScreen(cheer = false): Promise<void> {
  const [p, owned, ledger] = [await getProfile(), await ownedItems(), await all<LedgerLine>('ledger')];
  const { level } = levelFromXp(p.xp);
  const theme = isDark() ? 'night' : 'day';
  const locked = lockedRooms(level);
  if (locked.includes(room)) room = 'living';
  const next = nextGoal(owned, level);
  const pip: PipPose = cheer ? 'cheer' : nightHour() ? 'sleep' : 'sit';
  const ownedArt = ITEMS.filter((i) => owned.has(i.id)).map((i) => i.art);
  const house = drawHouse(theme, W, H, K, { locked, owned: ownedArt, next: next?.art, pip });

  const wrap = h('div', { class: 'house-wrap', role: 'img', 'aria-label': `Your house, ${openRoomCount(level)} of 6 rooms open` });
  wrap.innerHTML = house.svg;
  for (const r of locked) {
    const [x, y] = house.centers[r];
    wrap.append(h('div', { class: 'lockbadge', style: `left:${(x / W) * 100}%;top:${(y / H) * 100}%`, 'aria-hidden': 'true' }, icon('lock', 11), `Lv ${ROOM_INFO[r].minLevel}`));
  }
  wrap.addEventListener('click', (e) => {
    const b = wrap.getBoundingClientRect();
    const r = house.roomAt(((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H);
    if (!r) return;
    const info = ROOM_INFO[r];
    if (locked.includes(r)) { toast(`The ${info.name} opens at level ${info.minLevel}.`); return; }
    if (r !== room) { room = r; void homeScreen(); }
  });

  const buy = async (it: CatalogItem) => {
    if (owned.has(it.id)) { toast(`The ${it.name.toLowerCase()} is already in your ${ROOM_INFO[it.room].name}.`); return; }
    if (level < it.minLevel) { toast(`${it.name} unlocks at level ${it.minLevel}.`); return; }
    if (p.coins < it.price) { toast(`${it.price - p.coins} more coins for the ${it.name.toLowerCase()}.`); return; }
    const th = h('div', { class: 'thumb', style: 'height:80px;display:grid;place-items:center' });
    th.innerHTML = drawItem(it.art, theme, 104, 78, 2.2);
    const ok = await sheet(`Buy the ${it.name.toLowerCase()}?`,
      h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, th,
        h('p', { style: 'text-align:center;margin:0' }, `${it.price} coins. It goes in your ${ROOM_INFO[it.room].name}.`),
        h('p', { class: 'small muted', style: 'text-align:center;margin:0' }, `You will have ${p.coins - it.price} coins left.`)),
      [{ label: `Buy for ${it.price}`, value: 'buy' }, { label: 'Not now', value: 'no', kind: 'ghost' }]);
    if (ok !== 'buy') return;
    const res = await buyItem(it.id);
    if (res !== 'ok') { toast('That did not work. Try again.'); return; }
    toast(`The ${it.name.toLowerCase()} is in your ${ROOM_INFO[it.room].name}.`);
    await homeScreen(true);
    setTimeout(() => { if (location.hash.startsWith('#/home')) void homeScreen(); }, 2600);
  };

  const card = (it: CatalogItem) => {
    const th = h('div', { class: 'thumb' });
    th.innerHTML = drawItem(it.art, theme);
    const have = owned.has(it.id), lv = level < it.minLevel;
    return h('button', { class: `shop-card paper${next?.id === it.id ? ' next' : ''}${lv ? ' dim' : ''}`, style: `${next?.id === it.id ? '' : 'border:none;'}font:inherit;color:inherit;max-width:calc((100% - 16px) / 3)`,
      'aria-label': `${it.name}, ${have ? 'owned' : lv ? `unlocks at level ${it.minLevel}` : `${it.price} coins`}`, onclick: () => void buy(it) }, th,
      h('b', { style: 'font-size:12px;white-space:nowrap;text-align:center' }, it.name),
      have ? h('span', { class: 'small', style: 'color:var(--ok);font-weight:800;text-align:center' }, 'Owned')
        : lv ? h('span', { class: 'small muted', style: 'font-weight:700;text-align:center' }, `Lv ${it.minLevel}`)
        : h('span', { class: 'coin', style: 'padding:2px 7px 2px 4px;font-size:12px;gap:3px;align-self:center' }, icon('coin', 12), String(it.price)));
  };
  const shopItems = ITEMS.filter((i) => i.room === room);

  let nextCard: HTMLElement;
  if (next) {
    const pct = Math.min(100, Math.round((p.coins / next.price) * 100));
    const n = sessionsTo(next.price, p.coins, coinsPerDay(ledger));
    nextCard = h('div', { class: 'paper row', style: 'padding:12px 14px' },
      h('div', { style: 'width:30px;height:24px;border:1.5px dashed var(--brass);border-radius:6px;flex-shrink:0' }),
      h('div', { style: 'flex:1' },
        h('div', { style: 'font-weight:700;font-size:15px' }, `Next: ${next.article} for the ${ROOM_INFO[next.room].name}`),
        h('div', { class: 'progress', style: 'height:6px;margin-top:7px', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `width:${pct}%` })),
        h('div', { class: 'small muted', style: 'margin-top:5px' }, `${Math.min(p.coins, next.price)} of ${next.price} coins · ${n === 0 ? 'ready to buy' : `about ${n} session${n > 1 ? 's' : ''}`}`)));
  } else {
    nextCard = h('div', { class: 'paper', style: 'padding:12px 14px;font-weight:700;font-size:15px' }, 'Everything in the shop is yours for now.');
  }

  mount(h('main', { class: 'screen' },
    h('div', { class: 'row between' }, h('h1', {}, 'My Home'), h('span', { class: 'coin' }, icon('coin', 16), p.coins.toLocaleString('en-GB'))),
    h('div', { class: 'row', style: 'gap:8px;margin-top:-6px' }, h('span', { class: 'cap', style: 'color:var(--terra)' }, 'Your home'), h('span', { class: 'small muted' }, `${openRoomCount(level)} of 6 rooms open`)),
    wrap,
    nextCard,
    h('div', { class: 'row between' }, h('span', { class: 'cap' }, `Shop · ${ROOM_INFO[room].name}`), h('span', { class: 'small muted', style: 'font-weight:700' }, 'Tap a room to switch')),
    shopItems.length ? h('div', { class: 'shop' }, shopItems.map(card))
      : h('div', { class: 'paper small muted', style: 'padding:14px;text-align:center' }, `Nothing to buy for the ${ROOM_INFO[room].name} yet.`)),
    tabbar());
}
