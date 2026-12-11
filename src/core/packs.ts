// Importing a question pack file (made outside the app, kept private). Strict validation first:
// a bad item is dropped with a reason, a bad file is refused whole. Nothing is stored until the file is understood.
import type { Item, ItemKind, Level, Pack, PackRecord, Tip, Word } from './types';
import { all, get, put, putMany } from '../db/idb';
import { SHIPPED_PACKS } from '../app/store';

export const PACK_FORMAT = 'english-quest-pack';
export class PackError extends Error {}

const KINDS: ItemKind[] = ['mcq', 'tfng', 'tapError', 'gap', 'rewrite', 'translate', 'listenGap'];
const LEVELS: Level[] = ['C1', 'C2', 'C2+', 'C2++'];
const TFNG = ['True', 'False', 'Not given'];
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
const strList = (v: unknown) => (Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim()) ? (v as string[]) : undefined);
const cleanWord = (w: string) => w.replace(/[^\w'-]/g, '');

/** Reason an item cannot be played, or null when it is sound. Mirrors what the exercise engine needs. */
export function itemProblem(it: Item): string | null {
  if (!it || typeof it !== 'object') return 'not an object';
  if (!str(it.id)) return 'no id';
  if (!KINDS.includes(it.kind)) return `unknown kind "${String(it.kind)}"`;
  if (!str(it.prompt)) return 'no prompt';
  const answers = strList(it.answers);
  if (!answers || !answers.length) return 'no answers';
  if (it.level !== undefined && !LEVELS.includes(it.level)) return `unknown level "${String(it.level)}"`;
  if (it.trap !== undefined && !str(it.trap)) return 'empty trap';
  if (it.corrected !== undefined && !str(it.corrected)) return 'empty corrected sentence';
  if (it.hint !== undefined && !str(it.hint)) return 'empty hint';
  if (it.tier !== undefined && ![1, 2, 3].includes(it.tier)) return 'bad tier';
  if (it.kind === 'mcq' || it.kind === 'tfng') {
    const o = strList(it.options);
    if (!o || o.length < 2) return 'needs at least 2 options';
    if (new Set(o).size !== o.length) return 'repeated option';
    if (answers.length !== 1 || !o.includes(answers[0])) return 'the answer is not one of the options';
    if (it.kind === 'tfng' && (o.length !== 3 || o.some((x, i) => x !== TFNG[i]))) return 'tfng options must be True, False, Not given';
  }
  if (it.kind === 'tapError') {
    const w = strList(it.words);
    if (!w || w.length < 3) return 'sentence too short';
    if (answers.length !== 1 || w.filter((x) => cleanWord(x) === answers[0]).length !== 1) return 'the wrong word must appear once in the sentence';
  }
  if ((it.kind === 'gap' || it.kind === 'listenGap') && !(it.prompt.includes('___') || it.context?.includes('___'))) return 'no ___ gap';
  if ((it.kind === 'translate' || it.kind === 'rewrite') && !str(it.context)) return 'missing the sentence to translate or rewrite';
  return null;
}

export interface PackFile { format: typeof PACK_FORMAT; schema: 1; pack: Pack }
export interface ParsedPack { pack: Pack; dropped: string[] }

/** Parses and validates a pack file. Invalid items are removed and listed. Throws PackError when nothing usable remains. */
export function parsePackText(text: string): ParsedPack {
  let data: Partial<PackFile>;
  try { data = JSON.parse(text); } catch { throw new PackError('The file is not valid JSON.'); }
  if (!data || data.format !== PACK_FORMAT) throw new PackError('This file is not an English Quest question pack.');
  if (data.schema !== 1) throw new PackError('This pack comes from a newer version of the tools. Update the app first.');
  const p = data.pack as Partial<Pack> | undefined;
  if (!p || !str(p.id) || !str(p.title) || typeof p.version !== 'number') throw new PackError('The pack is damaged (id, title or version missing).');
  if (SHIPPED_PACKS.includes(p.id!) || p.id!.startsWith('studio-')) throw new PackError('This pack id is reserved. Use another id.');
  const dropped: string[] = [];
  const seen = new Set<string>();
  const keep = (it: Item): boolean => {
    const why = itemProblem(it) ?? (seen.has(it.id) ? 'duplicate id' : null);
    if (why) { dropped.push(`${it?.id ?? '?'}: ${why}`); return false; }
    seen.add(it.id);
    return true;
  };
  const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const group = <G extends { id: string; items: Item[] }>(v: unknown): G[] =>
    list<G>(v).map((g) => ({ ...g, items: list<Item>(g?.items).filter(keep) })).filter((g) => {
      if (!str(g?.id) || g.items.length < 1) { dropped.push(`${g?.id ?? '?'}: empty or unnamed group`); return false; }
      return true;
    });
  const pack: Pack = {
    id: p.id!, version: p.version!, title: p.title!,
    expressions: group(p.expressions), grammar: group(p.grammar), passages: group(p.passages), fauxAmis: group(p.fauxAmis),
    warmups: list<Item>(p.warmups).filter(keep),
    drills: list<Item>(p.drills).filter(keep),
    writing: list(p.writing),
    words: list<Pack['words'][number]>(p.words).filter((w) => {
      const ok = str(w?.id) && str(w?.term) && str(w?.meaning);
      if (!ok) dropped.push(`${w?.id ?? '?'}: word without id, term or meaning`);
      return ok;
    }),
    tips: list<Tip>(p.tips).filter((t) => !!str(t?.id) && !!str(t?.tip)),
  };
  // A tip link must point to an item that exists in this pack.
  const tipIds = new Set((pack.tips ?? []).map((t) => t.id));
  const fix = (it: Item) => { if (it.tipId && !tipIds.has(it.tipId)) { dropped.push(`${it.id}: tip link removed, no such tip`); delete it.tipId; } };
  for (const g of [...pack.expressions, ...pack.grammar, ...pack.passages, ...pack.fauxAmis]) g.items.forEach(fix);
  [...pack.warmups, ...(pack.drills ?? [])].forEach(fix);
  const total = [...pack.expressions, ...pack.grammar, ...pack.passages, ...pack.fauxAmis].reduce((n, g) => n + g.items.length, 0) + pack.warmups.length + (pack.drills?.length ?? 0);
  if (!total && !pack.words.length && !pack.writing.length) throw new PackError(`Nothing valid in this pack. ${dropped[0] ?? ''}`.trim());
  return { pack, dropped };
}

export interface ImportSummary { packId: string; title: string; items: number; words: number; wordsAdded: number; tips: number; writing: number; replaced: boolean; dropped: string[] }

export const itemCount = (p: Pack) => [...p.expressions, ...p.grammar, ...p.passages, ...p.fauxAmis].reduce((n, g) => n + g.items.length, 0) + p.warmups.length + (p.drills?.length ?? 0);

/**
 * Stores the pack (replacing an earlier import with the same id) and adds its words to the word list.
 * Idempotent: importing the same file twice changes nothing. A word that already exists keeps the learner's version.
 */
export async function importPack(text: string, opts: { remote?: boolean } = {}): Promise<ImportSummary> {
  const { pack, dropped } = parsePackText(text);
  const replaced = !!(await get<PackRecord>('packs', pack.id));
  await put<PackRecord>('packs', { id: pack.id, version: pack.version, importedAt: Date.now(), data: pack, ...(opts.remote ? { remote: true } : {}) });
  const mine = new Map((await all<Word>('words')).map((w) => [w.id, w]));
  const now = Date.now();
  const add: Word[] = [];
  for (const w of pack.words) {
    const extra = cleanEnriched(w.enriched, now);
    const have = mine.get(w.id);
    if (!have) {
      add.push({
        id: w.id, term: w.term, meaning: w.meaning, example: w.example, tags: [w.topic, `pack:${pack.id}`].filter(Boolean),
        source: w.source === 'own' ? 'mine' : 'starter', createdAt: now, updatedAt: now, ...(extra ? { enriched: extra } : {}),
      });
    } else if (extra && !have.enriched) {
      // Only fills the empty enrichment slot: the learner's term, meaning, example and notes are never changed.
      add.push({ ...have, enriched: extra, updatedAt: now });
    }
  }
  await putMany('words', add);
  return { packId: pack.id, title: pack.title, items: itemCount(pack), words: pack.words.length, wordsAdded: add.filter((w) => !mine.has(w.id)).length, tips: pack.tips?.length ?? 0, writing: pack.writing.length, replaced, dropped };
}

function cleanEnriched(e: unknown, at: number): Word['enriched'] | undefined {
  if (!e || typeof e !== 'object') return undefined;
  const o = e as Record<string, unknown>;
  const strs = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 200)).slice(0, max) : undefined);
  const register = typeof o.register === 'string' && ['neutral', 'formal', 'informal'].includes(o.register) ? o.register : undefined;
  const r = { synonyms: strs(o.synonyms, 5), collocations: strs(o.collocations, 5), examples: strs(o.examples, 3), register, at };
  return r.synonyms?.length || r.collocations?.length || r.examples?.length ? r : undefined;
}

/** Packs the learner imported from files (not shipped, not made in Studio). */
export async function importedPacks(): Promise<PackRecord[]> {
  return (await all<PackRecord>('packs')).filter((r) => r.data && !SHIPPED_PACKS.includes(r.id) && !r.id.startsWith('studio-'));
}
