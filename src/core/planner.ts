// Builds today's programme. Pure function: same inputs, same plan (tested).
import type { Attempt, Item, Mistake, Pack, PlannedStep, Profile, Settings, SrsCard, Word } from './types';
import { isDue } from './srs';
import { eligible, levelState, pickByLevel, rankOf } from './levels';

export interface PlanInput {
  packs: Pack[];
  profile: Profile;
  settings: Settings;
  mistakes: Mistake[];
  srs: SrsCard[];
  words: Word[];
  /** Answer history, used to open harder levels of imported content. Optional: without it only C1 is open. */
  attempts?: Attempt[];
  now: number;
}

const WARMUP_SIZE = 4;
const WORDS_SIZE = 6;
const MAX_MISTAKES_IN_WARMUP = 2;
const DRILL_SIZE = 5;
const MIN_QUESTIONS = 3;

/** All items by id, across packs. Word items are virtual: word:<id>:rec / word:<id>:prod. A linked tip is resolved into `tip`. */
export function itemIndex(packs: Pack[]): Map<string, Item> {
  const m = new Map<string, Item>();
  const tips = new Map(packs.flatMap((p) => p.tips ?? []).map((t) => [t.id, t.tip]));
  const add = (it: Item) => { const tip = it.tipId ? tips.get(it.tipId) : undefined; m.set(it.id, tip ? { ...it, tip } : it); };
  for (const p of packs) {
    for (const g of [...p.expressions, ...p.grammar, ...p.passages, ...p.fauxAmis]) for (const it of g.items) add(it);
    for (const it of [...p.warmups, ...(p.drills ?? [])]) add(it);
  }
  return m;
}

/**
 * The questions of a container (passage) that may be played at the open level, in their original order.
 * A container is never shorter than MIN_QUESTIONS: the lowest remaining non-trap items fill it up.
 */
export function levelItems(items: Item[], unlocked: number): Item[] {
  const ok = new Set(items.filter((it) => eligible(it, unlocked)));
  const need = Math.min(MIN_QUESTIONS, items.length) - ok.size;
  if (need > 0) {
    const fill = items.filter((it) => !ok.has(it) && !it.trap).sort((a, b) => (rankOf(a) ?? 0) - (rankOf(b) ?? 0)).slice(0, need);
    for (const it of fill) ok.add(it);
  }
  return items.filter((it) => ok.has(it));
}

/** Picks the first not-yet-seen entry; when all are seen, starts the cycle again. */
function nextOf<T extends { id: string }>(list: T[], seen: string[], filter: (t: T) => boolean = () => true): T | undefined {
  const pool = list.filter(filter);
  return pool.find((t) => !seen.includes(t.id)) ?? pool[seen.filter((s) => pool.some((t) => t.id === s)).length % Math.max(pool.length, 1)];
}

/** Reorders so the same kind is not used twice in a row when another order allows it. */
export function spreadKinds(items: Item[]): Item[] {
  const rest = [...items];
  const out: Item[] = [];
  while (rest.length) {
    const prev = out[out.length - 1]?.kind;
    const i = rest.findIndex((it) => it.kind !== prev);
    out.push(rest.splice(i >= 0 ? i : 0, 1)[0]);
  }
  return out;
}

/** Items of a group, filtered to the current tier (tier N plays items of tier <= N + 1, easiest first). */
const byTier = (items: Item[], tier: number) => items.filter((it) => (it.tier ?? 1) <= tier + 1).sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1));

export function planToday(input: PlanInput): PlannedStep[] {
  const { packs, profile, settings, mistakes, srs, words, now } = input;
  const index = itemIndex(packs);
  const all = <K extends 'expressions' | 'grammar' | 'passages' | 'fauxAmis' | 'writing' | 'warmups'>(k: K): Pack[K][number][] => packs.flatMap((p) => p[k] as Pack[K][number][]);
  const steps: PlannedStep[] = [];
  const day = profile.programmeCount; // 0 for the first programme
  const lv = levelState(input.attempts ?? [], index);

  // 1. Warm-up: open mistakes first (another item of the same group when possible), then seeded errors.
  const groupOf = new Map<string, string[]>();
  for (const g of [...all('expressions'), ...all('grammar'), ...all('fauxAmis')] as { items: Item[] }[]) for (const it of g.items) groupOf.set(it.id, g.items.map((x) => x.id));
  const warm: string[] = [];
  for (const m of [...mistakes].sort((a, b) => a.at - b.at)) {
    if (warm.length >= MAX_MISTAKES_IN_WARMUP) break;
    const sibling = (groupOf.get(m.id) ?? []).find((id) => id !== m.id && index.get(id)?.kind !== m.itemKind && !warm.includes(id));
    const pick = sibling ?? m.id;
    if (index.has(pick) && !warm.includes(pick)) warm.push(pick);
  }
  const wu = all('warmups');
  // Rotate through the pool, first taking kinds not yet in the warm-up, then filling up.
  const rotated = wu.map((_, i) => wu[(day * WARMUP_SIZE + i) % wu.length]);
  for (const pass of [0, 1]) {
    for (const it of rotated) {
      if (warm.length >= WARMUP_SIZE) break;
      if (warm.includes(it.id)) continue;
      if (pass === 0 && warm.some((id) => index.get(id)?.kind === it.kind)) continue;
      warm.push(it.id);
    }
  }
  steps.push({ kind: 'warmup', title: 'Warm-up', itemIds: spreadKinds(warm.map((id) => index.get(id)!)).map((it) => it.id) });

  // 2. New expression.
  const ex = nextOf(all('expressions'), profile.seen.expressions);
  if (ex) steps.push({ kind: 'expression', title: ex.phrase, ref: ex.id, itemIds: ex.items.map((it) => it.id) });

  // 3. Grammar, at the current tier.
  const gr = nextOf(all('grammar'), profile.seen.grammar);
  if (gr) steps.push({ kind: 'grammar', title: gr.title, ref: gr.id, itemIds: spreadKinds(byTier(gr.items, profile.tier.grammar)).map((it) => it.id) });

  // 4. Reading or listening, alternating by day; falls back to the other type.
  const want = day % 2 === 0 ? 'reading' : 'listening';
  // Imported passages mix levels: only the questions at the open level are played.
  const playable = (p: { items: Item[] }) => levelItems(p.items, lv.unlocked).length >= Math.min(MIN_QUESTIONS, p.items.length);
  const ps = nextOf(all('passages'), profile.seen.passages, (p) => p.type === want && playable(p)) ?? nextOf(all('passages'), profile.seen.passages, playable) ?? nextOf(all('passages'), profile.seen.passages);
  if (ps) steps.push({ kind: 'input', title: ps.title, ref: ps.id, itemIds: levelItems(ps.items, lv.unlocked).map((it) => it.id) });

  // 5. Faux ami.
  const fa = nextOf(all('fauxAmis'), profile.seen.faux);
  if (fa) steps.push({ kind: 'faux', title: `${fa.en} ≠ ${fa.fr}`, ref: fa.id, itemIds: fa.items.map((it) => it.id) });

  // 5b. Level drill: loose items of imported packs, level mix driven by recent accuracy.
  const drills = packs.flatMap((p) => p.drills ?? []).map((it) => index.get(it.id) ?? it).filter((it) => eligible(it, lv.unlocked));
  const drillIds = spreadKinds(pickByLevel(drills, lv.unlocked, DRILL_SIZE, lv.lastSeen)).map((it) => it.id);
  if (drillIds.length) steps.push({ kind: 'drill', title: 'Level drill', itemIds: drillIds });

  // 6. Words: due cards first (production when recognition is solid), then new words.
  const cards = new Map(srs.map((c) => [c.id, c]));
  const due: string[] = [];
  for (const w of words) {
    const c = cards.get(w.id);
    if (!c) continue;
    if (c.rec.level >= 2 && isDue(c.prod, now)) due.push(`word:${w.id}:prod`);
    else if (isDue(c.rec, now)) due.push(`word:${w.id}:rec`);
  }
  const fresh = words.filter((w) => !cards.has(w.id)).slice(0, Math.max(0, WORDS_SIZE - due.length)).map((w) => `word:${w.id}:rec`);
  const wordIds = [...due.slice(0, WORDS_SIZE), ...fresh].slice(0, WORDS_SIZE);
  if (wordIds.length) steps.push({ kind: 'words', title: 'Your words', itemIds: wordIds });

  // 7. Writing, every other programme, always skippable.
  if (settings.writing === 'alternate' && day % 2 === 1) {
    const wr = nextOf(all('writing'), profile.seen.writing);
    if (wr) steps.push({ kind: 'writing', title: wr.title, ref: wr.id, itemIds: [`writing:${wr.id}`], skippable: true });
  }
  return steps;
}
