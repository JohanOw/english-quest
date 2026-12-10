// Offline answer checking. Conservative by design:
// - only listed answers (and their exact variants) are accepted;
// - a near miss is NEVER accepted just because it looks similar, except one small spelling slip
//   on a long word in kinds where spelling is not the point (see TYPO_KINDS);
// - an open answer that matches nothing is "unsure", never "wrong": the user self-assesses.
import type { Item, ItemKind } from './types';

export type Verdict =
  | { result: 'correct'; matched: string }
  | { result: 'typo'; matched: string } // accepted, the correct spelling is shown
  | { result: 'wrong'; expected: string; /** Every accepted answer, set on strict items. */ accepted?: string[] }
  | { result: 'unsure'; models: string[] }; // open answer: show model answers, user decides

/** Kinds with an open answer: never marked wrong automatically. */
const OPEN_KINDS: ItemKind[] = ['rewrite', 'translate', 'writing'];
/** Kinds where one spelling slip on a long word is tolerated. Gap items test the form itself: no tolerance. */
const TYPO_KINDS: ItemKind[] = ['rewrite', 'translate', 'listenGap'];
const TYPO_MIN_LENGTH = 6;

/** Contractions that have exactly one expansion. Ambiguous ones ('s, 'd) are left alone. */
const CONTRACTIONS: Record<string, string> = {
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'cannot', "cannot": 'cannot',
  "won't": 'will not', "wouldn't": 'would not', "shouldn't": 'should not', "couldn't": 'could not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not',
  "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not', "mustn't": 'must not',
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are',
  "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "he'll": 'he will', "she'll": 'she will', "we'll": 'we will', "they'll": 'they will', "it'll": 'it will',
  "let's": 'let us',
};

/** Lower case, straight apostrophes, no final punctuation, single spaces, unambiguous contractions expanded. */
export function normalize(s: string): string {
  let t = s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?;:,"]+$/g, '')
    .replace(/^"+/, '')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();
  t = t.replace(/(^|[\s(])(can not)(?=$|[\s,.!?])/g, '$1cannot');
  t = t.split(' ').map((w) => {
    const core = w.replace(/[,.!?;:]+$/, '');
    const tail = w.slice(core.length);
    return (CONTRACTIONS[core] ?? core) + tail;
  }).join(' ');
  return t;
}

/** Damerau-Levenshtein distance (a swap of two neighbour letters counts as 1). */
export function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * One spelling slip: same number of words, every word identical except ONE long word
 * at distance 1. The slipped word must not be another accepted answer word or a listed
 * distractor (so "loose" never passes for "lose" when "loose" is a distractor).
 */
export function isTypo(given: string, target: string, forbidden: string[] = []): boolean {
  const g = given.split(' ');
  const t = target.split(' ');
  if (g.length !== t.length) return false;
  let slips = 0;
  for (let i = 0; i < t.length; i++) {
    if (g[i] === t[i]) continue;
    slips++;
    if (slips > 1) return false;
    if (t[i].length < TYPO_MIN_LENGTH) return false;
    if (distance(g[i], t[i]) !== 1) return false;
    if (forbidden.includes(g[i])) return false;
  }
  return slips === 1;
}

/** Checks a typed or chosen answer against an item. */
export function checkAnswer(item: Item, given: string): Verdict {
  const g = normalize(given);
  const answers = item.answers.map(normalize);
  const exact = answers.findIndex((a) => a === g);
  if (exact >= 0) return { result: 'correct', matched: item.answers[exact] };

  // Strict items: only the listed answers pass. No spelling tolerance, no self-assessment fallback.
  if (item.strict) return { result: 'wrong', expected: item.answers[0], accepted: item.answers };

  const open = OPEN_KINDS.includes(item.kind);
  if (item.mode === 'self' || (open && g.length > 0 && item.kind === 'writing')) return { result: 'unsure', models: item.answers };

  if (TYPO_KINDS.includes(item.kind) && g.length > 0) {
    const forbidden = [...(item.options ?? []).map(normalize), ...answers].flatMap((s) => s.split(' '));
    const hit = answers.findIndex((a) => isTypo(g, a, forbidden.filter((w) => !a.split(' ').includes(w))));
    if (hit >= 0) return { result: 'typo', matched: item.answers[hit] };
  }

  // Open answers that match nothing listed may still be right: the user decides.
  if (open && g.length > 0) return { result: 'unsure', models: item.answers };
  return { result: 'wrong', expected: item.answers[0] };
}

/** Recognition (understand) or production (use) for SRS and stats. */
export function sideOf(kind: ItemKind): 'rec' | 'prod' {
  return kind === 'mcq' || kind === 'tapError' || kind === 'tfng' ? 'rec' : 'prod';
}
