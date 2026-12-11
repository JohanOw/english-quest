// My Home (board HomeV5): the cutaway house drawn from the save. Start: one bedroom with a bed and a lamp.
// Rooms open with level + coins, furniture costs coins (60 to 220: a new piece every 1 or 2 sessions).
import { h, mount, sheet, toast } from '../ui/dom';
import { buyItem, buyRoom, getLayout, getProfile, myHome, saveLayout } from '../app/store';
import { dayKey, levelFromXp } from '../core/progress';
import { ITEMS, ROOM_IDS, ROOM_INFO, TIER_LABEL, coinsPerDay, nextGoal, nextTier, sessionsTo, tierName, tierPrice, type CatalogItem } from '../core/home';
import { all } from '../db/idb';
import { POOL_BASIN, drawHouse, drawItem, hasSeat, pieceBox, roomOfPiece, roomRect, type PipPose, type RoomId } from '../art/houseRender';
import { FIXED, GRID, RUGS, canPlace, footprint, freeSpot, placeOf, type Place, type Rect } from '../core/layout';
import type { LedgerLine } from '../core/types';
import { icon, tabbar } from './shell';
import { isDark } from '../ui/theme';
import { sound } from '../ui/audio';

const W = 354, H = 272, K = 0.655; // board HomeV5 frame, scaled down so the yard (garden, pool) fits in front
/** The house is drawn ZOOM times the screen width, in a frame you scroll with a finger (Johan: easier to see on an iPhone). */
const ZOOM = 2.5;
let lastScroll: [number, number] | undefined; // keeps the view where it was when the screen redraws
let room: RoomId = 'bedroom';
let cheeredOn = ''; // day Pip last cheered for the finished programme
let arranging = false; // arrange mode: drag, turn and store the furniture of the room
let selected: string | undefined;

const nightHour = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 7;
const MEOWS = ['Meow!', 'Mrrp?', 'Purr...', 'Meow meow!'];

/** Opening My Home from the tab bar or a link always starts outside Arrange mode. */
export function openHome(): Promise<void> {
  arranging = false;
  selected = undefined;
  return homeScreen();
}

export async function homeScreen(cheer = false): Promise<void> {
  const [p, mine, ledger, layout] = [await getProfile(), await myHome(), await all<LedgerLine>('ledger'), await getLayout()];
  const { level } = levelFromXp(p.xp);
  const owned = mine.items, rooms = mine.rooms, tiers = mine.tiers;
  const theme = isDark() ? 'night' : 'day';
  if (!rooms.has(room)) room = 'bedroom';
  const goal = nextGoal(owned, rooms, level, tiers);
  // Pip: cheers after a purchase and once when the day's programme is done; sleeps at night; else sits on the newest seat.
  const today = dayKey();
  if (!cheer && p.daysDone.includes(today) && cheeredOn !== today) { cheeredOn = today; cheer = true; later(); }
  const pose: PipPose = cheer ? 'cheer' : nightHour() ? 'sleep' : 'sit';
  const pipOn = mine.newest && hasSeat(mine.newest) ? mine.newest : undefined;
  if (selected && (!owned.has(selected) || roomOfPiece(selected) !== room || placeOf(layout, selected).stored)) selected = undefined;
  const draw = () => drawHouse(theme, W, H, K, { rooms: [...rooms], owned: [...owned], next: !arranging && goal?.kind === 'item' && goal.tier === 0 ? goal.item.id : undefined,
    tiers: Object.fromEntries(tiers), pip: pose, pipOn, places: layout, selected: arranging ? selected : undefined });
  let house = draw();

  const wrap = h('div', { class: `house-wrap${arranging ? ' arranging' : ''}`, style: `width:${ZOOM * 100}%`, role: 'img', 'aria-label': `Your house, ${rooms.size} of ${ROOM_IDS.length} rooms open` });
  const scroller = h('div', { class: 'house-scroll' }, wrap);
  scroller.addEventListener('scroll', () => { lastScroll = [scroller.scrollLeft, scroller.scrollTop]; }, { passive: true });
  /** Glide the view so the current room is in the middle. */
  const focusRoom = () => {
    const [cx, cy] = house.centers[room];
    const left = (cx / W) * wrap.offsetWidth - scroller.clientWidth / 2, top = (cy / H) * wrap.offsetHeight - scroller.clientHeight / 2;
    if (lastScroll) { scroller.scrollLeft = lastScroll[0]; scroller.scrollTop = lastScroll[1]; scroller.scrollTo({ left, top, behavior: 'smooth' }); }
    else { scroller.scrollLeft = left; scroller.scrollTop = top; }
  };
  const art = h('div', { class: 'house-art' });
  art.innerHTML = house.svg;
  wrap.append(art);
  for (const [r, info] of Object.entries(ROOM_INFO) as [RoomId, typeof ROOM_INFO[RoomId]][]) {
    if (rooms.has(r) || arranging) continue;
    const [x, y] = house.centers[r];
    const can = level >= info.minLevel;
    wrap.append(h('div', { class: 'lockbadge', style: `left:${(x / W) * 100}%;top:${(y / H) * 100}%`, 'aria-hidden': 'true' },
      icon(can ? 'coin' : 'lock', 11), can ? String(info.price) : `Lv ${info.minLevel}`));
  }
  const toHouse = (e: MouseEvent): [number, number] => {
    const b = wrap.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H];
  };
  wrap.addEventListener('click', (e) => {
    if (arranging) return;
    const [sx, sy] = toHouse(e);
    if (Math.hypot(sx - house.pip[0], sy - house.pip[1]) < 16) { sound.meow(); toast(`Pip: ${MEOWS[Math.floor(Math.random() * MEOWS.length)]}`); return; }
    const r = house.roomAt(sx, sy);
    if (!r) return;
    if (!rooms.has(r)) { void openRoom(r); return; }
    if (r !== room) { room = r; void homeScreen(); }
  });

  /* ---------- arrange mode ---------- */
  const others = (id: string): Rect[] => [...owned].filter((o) => o !== id && pieceBox(o) && !FIXED.has(o) && !RUGS.has(o)
    && roomOfPiece(o) === roomOfPiece(id) && !placeOf(layout, o).stored).map((o) => footprint(pieceBox(o)!, placeOf(layout, o)))
    .concat(roomOfPiece(id) === 'pool' ? [POOL_BASIN] : []); // nothing stands in the water
  const tryPlace = (id: string, pl: Place, from?: Place) => canPlace(id, pieceBox(id)!, pl, roomRect(roomOfPiece(id)), others(id), from);
  const save = () => void saveLayout(layout);
  let frame = 0;
  const redraw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { house = draw(); art.innerHTML = house.svg; }); };
  const panel = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const select = (id: string | undefined) => { selected = id; redraw(); renderPanel(); };

  let drag: { id: string; start: [number, number]; from: Place; moved: boolean } | null = null;
  // in arrange mode the finger moves furniture, so a drag on empty floor scrolls the view by hand
  let pan: { x: number; y: number; left: number; top: number; at: [number, number]; moved: boolean } | null = null;
  wrap.addEventListener('pointerdown', (e) => {
    if (!arranging) return;
    const [sx, sy] = toHouse(e);
    const id = house.pick(sx, sy, room);
    if (!id) {
      pan = { x: e.clientX, y: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop, at: [sx, sy], moved: false };
      wrap.setPointerCapture(e.pointerId);
      return;
    }
    if (id !== selected) select(id);
    drag = { id, start: house.floorAt(sx, sy), from: placeOf(layout, id), moved: false };
    wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (pan) {
      const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      if (Math.hypot(dx, dy) > 6) pan.moved = true;
      if (pan.moved) { scroller.scrollLeft = pan.left - dx; scroller.scrollTop = pan.top - dy; }
      return;
    }
    if (!drag) return;
    const [fx, fy] = house.floorAt(...toHouse(e));
    const snap = (v: number) => Math.round(v / GRID) * GRID;
    const cur = placeOf(layout, drag.id);
    const next: Place = { ...drag.from, dx: drag.from.dx + snap(fx - drag.start[0]), dy: drag.from.dy + snap(fy - drag.start[1]) };
    if (next.dx === cur.dx && next.dy === cur.dy) return;
    // slide along one axis when the straight move is blocked (against a wall or another piece)
    const cands: Place[] = [next, { ...next, dy: cur.dy }, { ...next, dx: cur.dx }];
    const ok = cands.find((c) => (c.dx !== cur.dx || c.dy !== cur.dy) && tryPlace(drag!.id, c, cur));
    if (!ok) return;
    layout[drag.id] = ok;
    drag.moved = true;
    redraw();
  });
  const endDrag = () => {
    if (pan && !pan.moved) { // a tap on empty floor: switch room, or drop the selection
      const r = house.roomAt(...pan.at);
      pan = null;
      if (r && rooms.has(r) && r !== room) { room = r; selected = undefined; void homeScreen(); return; }
      select(undefined);
    }
    pan = null;
    if (drag?.moved) save(); drag = null;
  };
  wrap.addEventListener('pointerup', endDrag);
  wrap.addEventListener('pointercancel', endDrag);

  const turn = () => {
    if (!selected) return;
    const cur = placeOf(layout, selected), next = { ...cur, flip: !cur.flip };
    if (!tryPlace(selected, next, cur)) { toast('No space to turn it here. Move it first.'); return; }
    layout[selected] = next; save(); redraw();
  };
  const store = () => {
    if (!selected) return;
    const name = ITEMS.find((i) => i.id === selected)?.name.toLowerCase();
    layout[selected] = { ...placeOf(layout, selected), stored: true }; save();
    toast(`The ${name} is in storage.`);
    select(undefined);
  };
  const putBack = (id: string) => {
    const spot = freeSpot(id, pieceBox(id)!, roomRect(roomOfPiece(id)), others(id));
    if (!spot) { toast('No free space for it. Move or store something first.'); return; }
    layout[id] = spot; save(); select(id);
  };
  function renderPanel() {
    const name = (id: string) => ITEMS.find((i) => i.id === id)?.name ?? id;
    const storedHere = ITEMS.filter((i) => i.room === room && owned.has(i.id) && placeOf(layout, i.id).stored);
    const hint = selected
      ? (FIXED.has(selected) ? '' : `${name(selected)}: drag it, or turn it.`)
      : 'Tap a piece, then drag it. Tap another room to arrange it.';
    const thumbCard = (it: CatalogItem) => {
      const th = h('div', { class: 'thumb' });
      th.innerHTML = drawItem(it.id, theme);
      return h('button', { class: 'shop-card paper', style: 'border:none;font:inherit;color:inherit', 'aria-label': `Put back the ${it.name.toLowerCase()}`, onclick: () => putBack(it.id) },
        th, h('b', { style: 'font-size:12px;white-space:nowrap;text-align:center' }, it.name),
        h('span', { class: 'small', style: 'color:var(--brass);font-weight:800;text-align:center' }, 'Put back'));
    };
    panel.replaceChildren(
      h('div', { class: 'paper', style: 'padding:12px 14px;display:flex;flex-direction:column;gap:10px' },
        h('div', { style: 'font-weight:700;font-size:15px' }, `Arrange the ${ROOM_INFO[room].name}`),
        h('div', { class: 'small muted' }, hint),
        h('div', { class: 'row', style: 'gap:8px' },
          h('button', { class: 'btn small ghost', disabled: !selected, onclick: turn }, 'Turn'),
          h('button', { class: 'btn small ghost', disabled: !selected, onclick: store }, 'Store'),
          h('button', { class: 'btn small', style: 'margin-left:auto', onclick: () => { arranging = false; selected = undefined; void homeScreen(); } }, 'Done'))),
      ...(storedHere.length ? [h('span', { class: 'cap' }, 'In storage'), h('div', { class: 'shop' }, storedHere.map(thumbCard))] : []));
  }
  if (arranging) renderPanel();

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
    const t = nextTier(it.id, owned, tiers);
    const nowName = tierName(it, tiers.get(it.id) ?? 0).toLowerCase();
    if (t === null) { toast(`Your ${nowName} is the best there is.`); return; }
    const name = tierName(it, t), price = tierPrice(it, t), up = t > 0;
    if (p.coins < price) { toast(`${price - p.coins} more coins for the ${name.toLowerCase()}.`); return; }
    const th = h('div', { class: 'thumb', style: 'height:80px;display:grid;place-items:center' });
    th.innerHTML = drawItem(it.id, theme, 104, 78, t);
    const ok = await sheet(up ? `Upgrade to the ${name.toLowerCase()}?` : `Buy the ${name.toLowerCase()}?`,
      h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, th,
        h('p', { style: 'text-align:center;margin:0' }, up ? `${price} coins. It replaces your ${nowName}.` : `${price} coins. It goes in your ${ROOM_INFO[it.room].name}.`),
        h('p', { class: 'small muted', style: 'text-align:center;margin:0' }, `You will have ${p.coins - price} coins left.`)),
      [{ label: `${up ? 'Upgrade' : 'Buy'} for ${price}`, value: 'buy' }, { label: 'Not now', value: 'no', kind: 'ghost' }]);
    if (ok !== 'buy') return;
    const res = await buyItem(it.id);
    if (res !== 'ok') { toast('That did not work. Try again.'); return; }
    toast(`The ${name.toLowerCase()} is in your ${ROOM_INFO[it.room].name}.`);
    await homeScreen(true);
    later();
  };

  const card = (it: CatalogItem) => {
    // An owned piece shows what you have and the price of the next quality; a new piece shows its basic quality.
    const have = owned.has(it.id), cur = tiers.get(it.id) ?? 0, t = nextTier(it.id, owned, tiers);
    const isNext = goal?.kind === 'item' && goal.item.id === it.id;
    const th = h('div', { class: 'thumb' });
    th.innerHTML = drawItem(it.id, theme, 78, 58, have ? cur : 0);
    const name = tierName(it, have ? cur : 0);
    const status = have && placeOf(layout, it.id).stored ? 'Stored' : `${TIER_LABEL[cur]}${t === null ? ', best' : ''}`;
    return h('button', { class: `shop-card paper${isNext ? ' next' : ''}`, style: `${isNext ? '' : 'border:none;'}font:inherit;color:inherit`,
      'aria-label': `${name}, ${have ? status : ''}${t !== null ? ` ${have ? 'upgrade ' : ''}${tierPrice(it, t)} coins` : ''}`, onclick: () => void buy(it) }, th,
      h('b', { style: 'font-size:12px;white-space:nowrap;text-align:center;overflow:hidden;text-overflow:ellipsis' }, name),
      have ? h('span', { class: 'small', style: 'color:var(--ok);font-weight:800;text-align:center' }, status) : null,
      t !== null ? h('span', { class: 'coin', style: 'padding:2px 7px 2px 4px;font-size:12px;gap:3px;align-self:center' }, icon('coin', 12), `${have ? '↑ ' : ''}${tierPrice(it, t)}`) : null);
  };
  const shopItems = ITEMS.filter((i) => i.room === room);

  let nextCard: HTMLElement;
  if (goal) {
    const pct = Math.min(100, Math.round((p.coins / goal.price) * 100));
    const n = sessionsTo(goal.price, p.coins, coinsPerDay(ledger));
    const what = goal.kind === 'item' ? (goal.tier > 0 ? `upgrade to the ${tierName(goal.item, goal.tier).toLowerCase()}` : `${goal.item.article} for the ${ROOM_INFO[goal.item.room].name}`) : `open the ${ROOM_INFO[goal.room].name}`;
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
    h('div', { class: 'row', style: 'gap:8px;margin-top:-6px' }, h('span', { class: 'cap', style: 'color:var(--terra)' }, 'Your home'), h('span', { class: 'small muted' }, `${rooms.size} of ${ROOM_IDS.length} rooms open`),
      arranging ? null : h('button', { class: 'btn small ghost', style: 'margin-left:auto;min-height:34px;padding:0 14px;font-size:13px', onclick: () => { arranging = true; selected = undefined; void homeScreen(); } }, 'Arrange')),
    scroller,
    ...(arranging ? [panel] : [nextCard,
    h('div', { class: 'row between' }, h('span', { class: 'cap' }, `Shop · ${ROOM_INFO[room].name}`), h('span', { class: 'small muted', style: 'font-weight:700' }, 'Tap a room to switch')),
    shopItems.length ? h('div', { class: 'shop' }, shopItems.map(card))
      : h('div', { class: 'paper small muted', style: 'padding:14px;text-align:center' }, `Nothing to buy for the ${ROOM_INFO[room].name} yet.`)])),
    tabbar());
  focusRoom();
}
