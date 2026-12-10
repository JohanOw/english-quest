// Pure helpers for the feedback card: the full correct sentence, input placeholders, who can say "I was right".
import type { Item, ItemKind } from './types';

export interface SentencePart { t: string; fixed?: boolean; wrong?: boolean }

/** Kinds typed by the learner and checked automatically: a wrong result can be contested with "I was right". */
export const OVERRIDE_KINDS: ItemKind[] = ['gap', 'translate', 'rewrite', 'listenGap'];

export function placeholderFor(kind: ItemKind): string {
  switch (kind) {
    case 'translate': return 'Type it in English';
    case 'rewrite': return 'Rewrite the sentence';
    case 'writing': return 'Write here';
    default: return 'Type the missing word';
  }
}

const cleanWord = (w: string) => w.replace(/[^\w'-]/g, '');
/** Leading instruction some packs put in a gap prompt ("Type the missing word or words. If he ..."). */
const INSTRUCTION = /^\s*(type|choose|fill|complete|write|pick|select|listen|read)\b[^.?!]*[.?!]\s+/i;

/** tapError: with `corrected`, the corrected sentence with the changed words flagged. Without it, the wrong word is flagged. */
export function tapErrorParts(it: Item): SentencePart[] {
  const words = it.words ?? [];
  if (!it.corrected) {
    let hit = false;
    return words.map((w) => (!hit && cleanWord(w) === it.answers[0] ? ((hit = true), { t: w, wrong: true }) : { t: w }));
  }
  // Words that were already in the original sentence stay plain (each original word is used once).
  const pool = new Map<string, number>();
  for (const w of words) { const c = cleanWord(w).toLowerCase(); pool.set(c, (pool.get(c) ?? 0) + 1); }
  return it.corrected.trim().split(/\s+/).map((t) => {
    const c = cleanWord(t).toLowerCase();
    const left = pool.get(c) ?? 0;
    if (left > 0) { pool.set(c, left - 1); return { t }; }
    return { t, fixed: true };
  });
}

/** The whole correct sentence in context, or null when the kind has no sentence (true/false/not given). */
export function fullSentence(it: Item, answer: string): SentencePart[] | null {
  if (it.kind === 'tapError') {
    const parts = tapErrorParts(it);
    return parts.length ? parts : null;
  }
  const blank = (src: string) => [{ t: src.replace(INSTRUCTION, '').replace(/_{3,}/, answer) }];
  if ((it.kind === 'gap' || it.kind === 'mcq') && it.prompt.includes('___')) return blank(it.prompt);
  if (it.context && it.context.includes('___')) return blank(it.context);
  if (it.kind === 'listenGap' && it.context) return [{ t: it.context }];
  if (it.kind === 'rewrite' || it.kind === 'translate') return [{ t: answer }];
  return null;
}

export const sentenceText = (parts: SentencePart[]) => parts.map((p) => p.t).join(' ').replace(/\s+([,.!?;:])/g, '$1');
