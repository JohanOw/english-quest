// App state on top of IndexedDB: profile, settings, packs, answers, rewards, the resumable session.
import type { Layout } from '../core/layout';
import { all, get, kvGet, kvSet, put, putMany, del } from '../db/idb';
import type { Attempt, HomeState, InventoryLine, Item, ItemKind, LedgerLine, Mistake, Pack, PackRecord, PlannedStep, Profile, SessionState, Settings, SrsCard, Word, WritingPrompt } from '../core/types';
import { applyAnswer, newCard } from '../core/srs';
import { sideOf } from '../core/check';
import { answerReward, dayKey, levelFromXp, stepReward, weekBonusDue, weekKey, ECONOMY, type AnswerHow } from '../core/progress';
import { itemIndex, planToday } from '../core/planner';
import { ROOM_INFO, ROOM_KEY, TIER_KEY, canBuy, canBuyRoom, homeFromInventory, itemById, nextTier, tierPrice, type BuyCheck } from '../core/home';
import type { RoomId } from '../art/houseRender';

export const SHIPPED_PACKS = ['core-1'];

export const defaultProfile = (): Profile => ({ id: 'me', xp: 0, coins: 0, daysDone: [], bonusWeeks: [], seen: { expressions: [], grammar: [], passages: [], faux: [], writing: [] }, tier: { grammar: 1, input: 1 }, programmeCount: 0, createdAt: Date.now() });
export const defaultSettings = (): Settings => ({ id: 'settings', sound: true, speechRate: 0.95, writing: 'alternate', backupReminderDays: 7, theme: 'system' });

export const getProfile = async () => ({ ...defaultProfile(), ...(await kvGet<Profile>('profile')) });
export const saveProfile = (p: Profile) => kvSet('profile', p);
export const getSettings = async () => ({ ...defaultSettings(), ...(await kvGet<Settings>('settings')) });
export const saveSettings = (s: Settings) => kvSet('settings', s);

let packsCache: Pack[] | null = null;
export async function loadPacks(): Promise<Pack[]> {
  if (packsCache) return packsCache;
  const shipped = await Promise.all(SHIPPED_PACKS.map(async (id) => (await fetch(`./packs/${id}.json`)).json() as Promise<Pack>));
  const imported = (await all<PackRecord>('packs')).flatMap((r) => (r.data ? [r.data] : []));
  // Studio packs first: what Johan just generated is planned next.
  packsCache = [...imported.filter((p) => !SHIPPED_PACKS.includes(p.id)).reverse(), ...shipped];
  return packsCache;
}
export const forgetPacks = () => { packsCache = null; };

/** First launch: starter words go into the word list (marked "starter", editable and deletable). */
export async function ensureStarterWords(packs: Pack[]): Promise<void> {
  if (await kvGet<boolean>('starterDone')) return;
  const now = Date.now();
  const have = new Set((await all<Word>('words')).map((w) => w.id));
  const add: Word[] = packs.flatMap((p) => p.words).filter((w) => !have.has(w.id)).map((w) => ({ id: w.id, term: w.term, meaning: w.meaning, example: w.example, tags: [w.topic], source: 'starter', createdAt: now, updatedAt: now }));
  await putMany('words', add);
  await kvSet('starterDone', true);
}

/* ---------- items ---------- */

const shuffle = <T,>(a: T[], seed: number) => a.map((v, i) => ({ v, k: Math.sin(seed * 9301 + i * 49297) })).sort((x, y) => x.k - y.k).map((x) => x.v);
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

/** Word items are built on the fly: recognition = choose the meaning, production = type the word. */
export function wordItem(w: Word, side: 'rec' | 'prod', words: Word[]): Item {
  if (side === 'rec') {
    const others = shuffle(words.filter((o) => o.id !== w.id && o.meaning !== w.meaning), hash(w.id)).slice(0, 3).map((o) => o.meaning);
    return { id: `word:${w.id}:rec`, kind: 'mcq', prompt: `What does “${w.term}” mean?`, context: w.example, options: shuffle([w.meaning, ...others], hash(w.id) + 1), answers: [w.meaning] };
  }
  const masked = w.example && w.example.toLowerCase().includes(w.term.toLowerCase()) ? w.example.replace(new RegExp(w.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '___') : undefined;
  return { id: `word:${w.id}:prod`, kind: 'gap', prompt: `Type the English for “${w.meaning}”.`, context: masked, answers: [w.term], explain: w.example };
}

export interface Resolved { item?: Item; writing?: WritingPrompt }
export async function resolveItem(id: string): Promise<Resolved> {
  if (id.startsWith('word:')) {
    const [, wid, side] = id.split(':');
    const words = await all<Word>('words');
    const w = words.find((x) => x.id === wid);
    return w ? { item: wordItem(w, side as 'rec' | 'prod', words) } : {};
  }
  const packs = await loadPacks();
  if (id.startsWith('writing:')) return { writing: packs.flatMap((p) => p.writing).find((x) => x.id === id.slice(8)) };
  return { item: itemIndex(packs).get(id) };
}

/** Where an item's SRS card lives: a word, an expression, or the item itself. */
function srsTarget(itemId: string, packs: Pack[]): { id: string; ref: SrsCard['ref'] } | null {
  if (itemId.startsWith('word:')) return { id: itemId.split(':')[1], ref: 'word' };
  const ex = packs.flatMap((p) => p.expressions).find((e) => e.items.some((i) => i.id === itemId));
  return ex ? { id: ex.id, ref: 'expression' } : null;
}

/* ---------- answers and rewards ---------- */

export interface AnswerResult { xp: number; coins: number }

export async function recordAnswer(item: Item, correct: boolean, how: AnswerHow, given: string, reward = true, overridden = false): Promise<AnswerResult> {
  const now = Date.now();
  const today = dayKey(now);
  const attempts = await all<Attempt>('attempts');
  await put<Attempt>('attempts', { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, itemId: item.id, kind: item.kind, correct, how: how === 'self' ? 'self' : 'auto', ...(overridden ? { overridden: true } : {}), at: now });

  // Mistakes notebook: a miss opens it, two later successes close it.
  const m = await get<Mistake>('mistakes', item.id);
  if (!correct) await put<Mistake>('mistakes', { id: item.id, itemKind: item.kind, given, at: now, fixed: 0 });
  else if (m) { if (m.fixed + 1 >= 2) await del('mistakes', item.id); else await put('mistakes', { ...m, fixed: m.fixed + 1 }); }

  const target = srsTarget(item.id, await loadPacks());
  if (target) {
    const card = (await get<SrsCard>('srs', target.id)) ?? newCard(target.id, target.ref, now);
    await put('srs', applyAnswer(card, sideOf(item.kind), correct, now));
  }
  if (!correct || !reward) return { xp: 0, coins: 0 };
  const timesToday = attempts.filter((a) => a.itemId === item.id && a.correct && dayKey(a.at) === today).length;
  const r = answerReward(item.kind, how, timesToday);
  await grant(r.xp, r.coins, `answer ${item.id}`);
  return r;
}

export async function grant(xp: number, coins: number, reason: string): Promise<void> {
  if (!xp && !coins) return;
  const p = await getProfile();
  await saveProfile({ ...p, xp: p.xp + xp, coins: p.coins + coins });
  await put<LedgerLine>('ledger', { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), xp, coins, reason });
}

/** Practice mode: small rewards, coins capped per day. */
export async function practiceReward(): Promise<AnswerResult> {
  const today = dayKey();
  const earned = (await all<LedgerLine>('ledger')).filter((l) => l.reason === 'practice' && dayKey(l.at) === today).reduce((s, l) => s + l.coins, 0);
  const coins = earned >= ECONOMY.practice.maxCoinsPerDay ? 0 : ECONOMY.practice.perCorrect.coins;
  const r = { xp: ECONOMY.practice.perCorrect.xp, coins };
  await grant(r.xp, r.coins, 'practice');
  return r;
}

/* ---------- my home ---------- */

export const getHome = async (): Promise<HomeState> => (await kvGet<HomeState>('home')) ?? { id: 'home', stage: 1, placed: [] };
/** Where each moved, turned or stored piece is (pieces not listed stand in their usual spot). */
export async function getLayout(): Promise<Layout> {
  const home = await getHome();
  return Object.fromEntries(home.placed.filter((x) => x.place).map((x) => [x.itemId, x.place!]));
}
export async function saveLayout(l: Layout): Promise<void> {
  const home = await getHome();
  const ids = new Set([...home.placed.map((x) => x.itemId), ...Object.keys(l)]);
  const placed = [...ids].map((id) => ({ ...(home.placed.find((x) => x.itemId === id) ?? { slot: `${itemById(id)?.room}.${id}`, itemId: id }), place: l[id] }));
  await kvSet('home', { ...home, placed: placed.map(({ place, ...rest }) => (place ? { ...rest, place } : rest)) });
}
/** Furniture and rooms the player has (start items and the bedroom are free). */
export const myHome = async () => homeFromInventory(await all<InventoryLine>('inventory'));

async function spend(price: number, reason: string, id: string): Promise<void> {
  const p = await getProfile();
  const now = Date.now();
  await saveProfile({ ...p, coins: p.coins - price });
  await put<LedgerLine>('ledger', { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, at: now, xp: 0, coins: -price, reason });
  await put<InventoryLine>('inventory', { id, boughtAt: now });
}

/** Buy the next quality of a piece: coins out (with a ledger line), into the inventory, placed in its room.
 *  An upgrade replaces the old quality where it stands. */
export async function buyItem(id: string): Promise<BuyCheck> {
  const p = await getProfile();
  const h = await myHome();
  const check = canBuy(id, h.items, h.rooms, p.coins, h.tiers);
  const it = itemById(id);
  const t = nextTier(id, h.items, h.tiers);
  if (check !== 'ok' || !it || t === null) return check;
  await spend(tierPrice(it, t), `buy ${TIER_KEY(id, t)}`, TIER_KEY(id, t));
  if (t > 0) return 'ok';
  const home = await getHome();
  await kvSet('home', { ...home, placed: [...home.placed.filter((x) => x.itemId !== id), { slot: `${it.room}.${id}`, itemId: id }] });
  return 'ok';
}

/** Open a room: needs its level and its price in coins. It starts empty. */
export async function buyRoom(r: RoomId): Promise<BuyCheck> {
  const p = await getProfile();
  const check = canBuyRoom(r, (await myHome()).rooms, p.coins, levelFromXp(p.xp).level);
  if (check !== 'ok') return check;
  await spend(ROOM_INFO[r].price, `room ${r}`, ROOM_KEY(r));
  return 'ok';
}

/* ---------- daily session ---------- */

export const getSession = () => kvGet<SessionState>('session');
export const saveSession = (s: SessionState) => kvSet('session', s);

/** Today's session: resumes the saved one, or plans a new one. */
export async function todaySession(): Promise<SessionState> {
  const cur = await getSession();
  const today = dayKey();
  if (cur && cur.date === today) return cur;
  const packs = await loadPacks();
  await ensureStarterWords(packs);
  const steps = planToday({ packs, profile: await getProfile(), settings: await getSettings(), mistakes: await all('mistakes'), srs: await all('srs'), words: await all('words'), attempts: await all('attempts'), now: Date.now() });
  const s: SessionState = { id: 'today', date: today, steps, step: 0, question: 0, xp: 0, coins: 0, correct: 0, total: 0, startedAt: Date.now(), done: false };
  await saveSession(s);
  return s;
}

const SEEN_KEY: Partial<Record<PlannedStep['kind'], keyof Profile['seen']>> = { expression: 'expressions', grammar: 'grammar', input: 'passages', faux: 'faux', writing: 'writing' };

/** A step is finished (or skipped): step reward, mark its content as seen, adapt the tier. */
export async function finishStep(s: SessionState, skipped = false): Promise<SessionState> {
  const step = s.steps[s.step];
  const p = await getProfile();
  const key = SEEN_KEY[step.kind];
  if (key && step.ref && !p.seen[key].includes(step.ref)) p.seen[key] = [...p.seen[key], step.ref];
  await saveProfile(p);
  let { xp, coins } = s;
  if (!skipped) { const r = stepReward(step.kind); await grant(r.xp, r.coins, `step ${step.kind}`); xp += r.xp; coins += r.coins; }
  const next = { ...s, step: s.step + 1, question: 0, xp, coins };
  if (next.step >= s.steps.length) return finishProgramme(next);
  await saveSession(next);
  return next;
}

async function finishProgramme(s: SessionState): Promise<SessionState> {
  const p = await getProfile();
  const today = dayKey();
  let { xp, coins } = s;
  if (!p.daysDone.includes(today)) {
    p.daysDone = [...p.daysDone, today].slice(-400);
    p.programmeCount += 1;
    // Adaptive difficulty: a strong day raises the grammar tier, a hard one lowers it.
    const rate = s.total ? s.correct / s.total : 0;
    if (rate >= 0.85) p.tier.grammar = Math.min(3, p.tier.grammar + 1);
    else if (rate < 0.6) p.tier.grammar = Math.max(1, p.tier.grammar - 1);
    await saveProfile(p);
    const r = ECONOMY.programmeDone;
    await grant(r.xp, r.coins, 'programme');
    xp += r.xp; coins += r.coins;
    const p2 = await getProfile();
    if (weekBonusDue(p2.daysDone, p2.bonusWeeks)) {
      await saveProfile({ ...p2, bonusWeeks: [...p2.bonusWeeks, weekKey()] });
      await grant(0, ECONOMY.weekBonus.coins, 'week bonus');
      coins += ECONOMY.weekBonus.coins;
    }
  }
  const done = { ...s, xp, coins, done: true };
  await saveSession(done);
  return done;
}

export type { ItemKind };
