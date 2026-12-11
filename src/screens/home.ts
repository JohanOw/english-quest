// My Home (board HomeV5): the cutaway house drawn from the save. Start: one bedroom with a bed and a lamp.
// Rooms open with level + coins, furniture costs coins (60 to 220: a new piece every 1 or 2 sessions).
import { h, mount, sheet, toast } from '../ui/dom';
import { buyItem, buyRoom, getProfile, myHome } from '../app/store';
import { dayKey, levelFromXp } from '../core/progress';
import { ITEMS, ROOM_INFO, coinsPerDay, nextGoal, sessionsTo, type CatalogItem } from '../core/home';
import { all } from '../db/idb';
import { drawHouse, drawItem, hasSeat, type PipPose, type RoomId } from '../art/houseRender';
import type { LedgerLine } from '../core/types';
import { icon, tabbar } from './shell';
import { isDark } from '../ui/theme';
import { sound } from '../ui/audio';

const W = 354, H = 272, K = 0.74; // board HomeV5 frame
let room: RoomId = 'bedroom';
let cheeredOn = ''; // day Pip last cheered for the finished programme

const nightHour = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 7;
const MEOWS = ['Meow!', 'Mrrp?', 'Purr...', 'Meow meow!'];

export async function homeScreen(cheer = false): Promise<void> {
  const [p, mine, ledger] = [await getProfile(), await myHome(), await all<LedgerLine>('ledger')];
  const { level } = levelFromXp(p.xp);
  const owned = mine.items, rooms = mine.rooms;
  const theme = isDark() ? 'night' : 'day';
  if (!rooms.has(room)) room = 'bedroom';
  const goal = nextGoal(owned, rooms, level);
  // Pip: cheers after a purchase and once when the day's programme is done; sleeps at night; else sits on the newest seat.
  const today = dayKey();
  if (!cheer && p.daysDone.includes(today) && cheeredOn !== today) { cheeredOn = today; cheer = true; later(); }
  const pose: PipPose = cheer ? 'cheer' : nightHour() ? 'sleep' : 'sit';
  const pipOn = mine.newest && hasSeat(mine.newest) ? mine.newest : undefined;
  const house = drawHouse(theme, W, H, K, { rooms: [...rooms], owned: [...owned], next: goal?.kind === 'item' ? goal.item.id : undefined, pip: pose, pipOn });

  const wrap = h('div', { class: 'house-wrap', role: 'img', 'aria-label': `Your house, ${rooms.size} of 6 rooms open` });
  wrap.innerHTML = house.svg;
  for (const [r, info] of Object.entries(ROOM_INFO) as [RoomId, typeof ROOM_INFO[RoomId]][]) {
    if (rooms.has(r)) continue;
    const [x, y] = house.centers[r];
    const can = level >= info.minLevel;
    wrap.append(h('div', { class: 'lockbadge', style: `left:${(x / W) * 100}%;top:${(y / H) * 100}%`, 'aria-hidden': 'true' },
      icon(can ? 'coin' : 'lock', 11), can ? String(info.price) : `Lv ${info.minLevel}`));
  }
  wrap.addEventListener('click', (e) => {
    const b = wrap.getBoundingClientRect();
    const sx = ((e.clientX - b.left) / b.width) * W, sy = ((e.clientY - b.top) / b.height) * H;
    if (Math.hypot(sx - house.pip[0], sy - house.pip[1]) < 16) { sound.meow(); toast(`Pip: ${MEOWS[Math.floor(Math.random() * MEOWS.length)]}`); return; }
    const r = house.roomAt(sx, sy);
    if (!r) return;
    if (!rooms.has(r)) { void openRoom(r); return; }
    if (r !== room) { room = r; void homeScreen(); }
  });

  function later() { setTimeout(() => { if (location.hash.startsWith('#/home')) void homeScreen(); }, 2600); }

  const openRoom = async (r: RoomId) => {
    const info = ROOM_INFO[r];
    if (level < info.minLevel) { toast(`The ${info.name} opens at level ${info.minLevel}.`); return; }
    if (p.coins < info.price) { toast(`${info.price - p.coins} more coins to open the ${info.name}.`); return; }
    const ok = await sheet(`Open the ${info.name}?`,
      h('div', { style: 'display:flex;flex-direction:column;gap:6px' },
        h('p', { style: 'text-align:center;margin:0' }, `${info.price} coins. It starts empty: you fill it with furniture.`),
        h('p', { class: 'small muted', style: 'text-align:center;margin:0' }, `You will have ${p.coins - info.price} coins left.`)),
      [{ label: `Open for ${info.price}`, value: 'buy' }, { label: 'Not now', value: 'no', kind: 'ghost' }]);
    if (ok !== 'buy') return;
    if ((await buyRoom(r)) !== 'ok') { toast('That did not work. Try again.'); return; }
    room = r;
    toast(`The ${info.name} is yours.`);
    await homeScreen(true);
    later();
  };

  const buy = async (it: CatalogItem) => {
    if (owned.has(it.id)) { toast(`The ${it.name.toLowerCase()} is already in your ${ROOM_INFO[it.room].name}.`); return; }
    if (p.coins < it.price) { toast(`${it.price - p.coins} more coins for the ${it.name.toLowerCase()}.`); return; }
    const th = h('div', { class: 'thumb', style: 'height:80px;display:grid;place-items:center' });
    th.innerHTML = drawItem(it.id, theme, 104, 78);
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
    later();
  };

  const card = (it: CatalogItem) => {
    const th = h('div', { class: 'thumb' });
    th.innerHTML = drawItem(it.id, theme);
    const have = owned.has(it.id), isNext = goal?.kind === 'item' && goal.item.id === it.id;
    return h('button', { class: `shop-card paper${isNext ? ' next' : ''}`, style: `${isNext ? '' : 'border:none;'}font:inherit;color:inherit`,
      'aria-label': `${it.name}, ${have ? 'owned' : `${it.price} coins`}`, onclick: () => void buy(it) }, th,
      h('b', { style: 'font-size:12px;white-space:nowrap;text-align:center' }, it.name),
      have ? h('span', { class: 'small', style: 'color:var(--ok);font-weight:800;text-align:center' }, 'Owned')
        : h('span', { class: 'coin', style: 'padding:2px 7px 2px 4px;font-size:12px;gap:3px;align-self:center' }, icon('coin', 12), String(it.price)));
  };
  const shopItems = ITEMS.filter((i) => i.room === room);

  let nextCard: HTMLElement;
  if (goal) {
    const pct = Math.min(100, Math.round((p.coins / goal.price) * 100));
    const n = sessionsTo(goal.price, p.coins, coinsPerDay(ledger));
    const what = goal.kind === 'item' ? `${goal.item.article} for the ${ROOM_INFO[goal.item.room].name}` : `open the ${ROOM_INFO[goal.room].name}`;
    nextCard = h('div', { class: 'paper row', style: 'padding:12px 14px' },
      h('div', { style: 'width:30px;height:24px;border:1.5px dashed var(--brass);border-radius:6px;flex-shrink:0' }),
      h('div', { style: 'flex:1' },
        h('div', { style: 'font-weight:700;font-size:15px' }, `Next: ${what}`),
        h('div', { class: 'progress', style: 'height:6px;margin-top:7px', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `width:${pct}%` })),
        h('div', { class: 'small muted', style: 'margin-top:5px' }, `${Math.min(p.coins, goal.price)} of ${goal.price} coins · ${n === 0 ? (goal.kind === 'room' ? 'tap the room to open it' : 'ready to buy') : `about ${n} session${n > 1 ? 's' : ''}`}`)));
  } else {
    const nextRoom = (Object.entries(ROOM_INFO) as [RoomId, typeof ROOM_INFO[RoomId]][]).find(([r]) => !rooms.has(r));
    nextCard = h('div', { class: 'paper', style: 'padding:12px 14px;font-weight:700;font-size:15px' },
      nextRoom ? `Your rooms are full. The ${nextRoom[1].name} opens at level ${nextRoom[1].minLevel}.` : 'Your house is complete.');
  }

  mount(h('main', { class: 'screen' },
    h('div', { class: 'row between' }, h('h1', {}, 'My Home'), h('span', { class: 'coin' }, icon('coin', 16), p.coins.toLocaleString('en-GB'))),
    h('div', { class: 'row', style: 'gap:8px;margin-top:-6px' }, h('span', { class: 'cap', style: 'color:var(--terra)' }, 'Your home'), h('span', { class: 'small muted' }, `${rooms.size} of 6 rooms open`)),
    wrap,
    nextCard,
    h('div', { class: 'row between' }, h('span', { class: 'cap' }, `Shop · ${ROOM_INFO[room].name}`), h('span', { class: 'small muted', style: 'font-weight:700' }, 'Tap a room to switch')),
    shopItems.length ? h('div', { class: 'shop' }, shopItems.map(card))
      : h('div', { class: 'paper small muted', style: 'padding:14px;text-align:center' }, `Nothing to buy for the ${ROOM_INFO[room].name} yet.`)),
    tabbar());
}
