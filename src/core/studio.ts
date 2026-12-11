// Claude studio, no API: the app builds a request, Johan pastes it into Claude, then pastes the JSON reply back.
// Every reply is validated strictly before it can be imported. Invalid rows are listed, never silently fixed.
import type { GrammarLesson, Item, ItemKind, Pack, Topic, Word, WritingPrompt } from './types';

export type StudioKind = 'writing' | 'vocab' | 'grammar' | 'mistakes';

export interface StudioContext {
  level: number;
  /** Words to build on (recent or weak first). */
  words: Pick<Word, 'term' | 'meaning'>[];
  /** Recent mistakes: the prompt, what was given and the expected answer. */
  mistakes: { prompt: string; given: string; expected: string; kind: ItemKind }[];
  /** Optional free text from Johan: a theme, a grammar point, a situation. */
  focus?: string;
  count: number;
}

const TOPICS: Topic[] = ['work', 'travel', 'tech', 'daily', 'health', 'media', 'study', 'social'];
const AUTO_KINDS: ItemKind[] = ['mcq', 'gap', 'tapError', 'tfng', 'listenGap', 'translate', 'rewrite'];

const LEARNER = (lvl: number) => `Learner: French speaker, adult, works in IT/OT in a pharmaceutical plant, advanced English (C1), aiming for C2 and IELTS band 8+, app level ${lvl}. Every exercise must be C1 to C2 level at least: nothing a B2 learner would find easy. Prefer subtle points: collocations, idioms, register, inversion, conditionals, hedging, French-speaker traps.`;

const ITEM_SHAPE = `Each exercise is one of these shapes (use only these keys):
{"kind":"mcq","prompt":"sentence with ___","options":["a","b","c"],"answers":["the correct option"],"explain":"one short, kind line"}
{"kind":"gap","prompt":"sentence with ___","answers":["word","accepted variant"],"explain":"..."}
{"kind":"tapError","prompt":"Tap the wrong word.","words":["She","have","two","kids."],"answers":["have"],"corrected":"She has two kids.","explain":"..."}
{"kind":"translate","prompt":"Translate into English.","context":"phrase en français","answers":["main natural answer","other correct answer"],"explain":"..."}
{"kind":"rewrite","prompt":"Rewrite using ...","context":"original sentence","answers":["correct rewrite","variant"],"explain":"..."}
Rules: answers must list every correct answer and nothing that is wrong. For mcq, answers[0] must be one of the options, exactly. For tapError, answers[0] must be one of the words, exactly, and "corrected" is the whole sentence with the error fixed. Never trick questions. "explain" is neutral and constructive.`;

const REPLY_RULE = 'Reply with one JSON object only, no text before or after, no comments.';

export function studioRequest(kind: StudioKind, c: StudioContext): string {
  const focus = c.focus?.trim() ? `\nFocus asked by the learner: ${c.focus.trim()}` : '';
  const words = c.words.length ? `\nWords he is learning: ${c.words.slice(0, 25).map((w) => `${w.term} (${w.meaning})`).join('; ')}` : '';
  if (kind === 'writing') {
    return `${LEARNER(c.level)}${focus}${words}
Create ${c.count} short writing tasks (60-150 words each) about real situations: work emails, messages, short opinions, everyday life. Vary them. Where it fits, invite him to use some of his words.
${REPLY_RULE} Shape:
{"eqStudio":1,"title":"short title","writing":[{"title":"...","task":"the instructions, 1-3 sentences","targetWords":[60,120],"checklist":["3 to 4 short things to check"]}]}`;
  }
  if (kind === 'mistakes') {
    const list = c.mistakes.slice(0, 20).map((m) => `- [${m.kind}] ${m.prompt} | he wrote: "${m.given}" | expected: "${m.expected}"`).join('\n') || '- (no recent mistakes: use common French-speaker errors)';
    return `${LEARNER(c.level)}${focus}
Here are his recent mistakes:
${list}
Find the patterns behind them and create ${c.count} new exercises that train the same points in new sentences (never repeat the same sentence). Mix the shapes.
${ITEM_SHAPE}
${REPLY_RULE} Shape:
{"eqStudio":1,"title":"short title","rule":"one or two lines that explain the pattern","items":[ ... ]}`;
  }
  const what = kind === 'vocab'
    ? `Create ${c.count} vocabulary exercises: meaning in context, collocations, natural word choice. Build on his words when given.`
    : `Create ${c.count} grammar exercises on one clear point (choose one advanced C1-C2 difficulty that French speakers often get wrong if no focus is given).`;
  return `${LEARNER(c.level)}${focus}${kind === 'vocab' ? words : ''}
${what} Mix the shapes, from C1 to C2++.
${ITEM_SHAPE}
${REPLY_RULE} Shape:
{"eqStudio":1,"title":"short title","rule":"one or two lines that explain the point","items":[ ... ]}`;
}

export interface StudioParsed {
  title: string;
  rule?: string;
  items: Item[];
  writing: WritingPrompt[];
  /** One line per rejected row, with the reason. */
  rejected: string[];
}

const str = (v: unknown, max = 400): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const strs = (v: unknown, max: number, len = 200): string[] => (Array.isArray(v) ? v.map((x) => str(x, len)).filter((x): x is string => !!x).slice(0, max) : []);

export function parseStudioReply(reply: string, stamp = Date.now()): StudioParsed {
  const start = reply.indexOf('{'), end = reply.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('No JSON object found. Paste Claude’s whole reply.');
  let data: Record<string, unknown>;
  try { data = JSON.parse(reply.slice(start, end + 1)); } catch { throw new Error('The reply is not valid JSON. Ask Claude: "Reply with the JSON only."'); }
  if (!data || typeof data !== 'object' || data.eqStudio !== 1) throw new Error('This is not an English Quest reply (missing "eqStudio": 1).');
  const id = (n: number) => `s${stamp.toString(36)}-${n}`;
  const rejected: string[] = [];
  const items: Item[] = [];
  (Array.isArray(data.items) ? data.items : []).slice(0, 40).forEach((raw: unknown, n: number): void => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const kind = r.kind as ItemKind;
    const prompt = str(r.prompt);
    const answers = strs(r.answers, 8);
    const why = (m: string): void => { rejected.push(`Exercise ${n + 1}: ${m}`); };
    if (!AUTO_KINDS.includes(kind)) return why(`unknown kind "${String(r.kind)}"`);
    if (!prompt) return why('no prompt');
    if (!answers.length) return why('no answer');
    const it: Item = { id: id(n), kind, prompt, answers, explain: str(r.explain), context: str(r.context), tier: 2 };
    if (kind === 'mcq') {
      const options = strs(r.options, 6, 120);
      if (options.length < 2) return why('needs at least 2 options');
      if (!options.includes(answers[0])) return why('the answer is not one of the options');
      if (new Set(options).size !== options.length) return why('two options are identical');
      it.options = options; it.answers = [answers[0]];
    }
    if (kind === 'tfng') it.options = ['True', 'False', 'Not given'];
    if (kind === 'tfng' && !it.options!.includes(answers[0])) return why('answer must be True, False or Not given');
    if (kind === 'tapError') {
      const words = strs(r.words, 30, 40);
      if (words.length < 3) return why('sentence too short');
      if (!words.includes(answers[0])) return why('the wrong word is not in the sentence');
      it.words = words; it.answers = [answers[0]];
      const corrected = str(r.corrected); if (corrected) it.corrected = corrected;
    }
    if ((kind === 'gap' || kind === 'listenGap') && !prompt.includes('___')) return why('the sentence has no ___ gap');
    if ((kind === 'translate' || kind === 'rewrite') && !it.context) return why('missing the sentence to translate or rewrite');
    if (kind === 'rewrite' || kind === 'translate') it.mode = 'check';
    const topic = str(r.topic) as Topic | undefined;
    if (topic && TOPICS.includes(topic)) it.topic = topic;
    items.push(it);
  });
  const writing: WritingPrompt[] = [];
  (Array.isArray(data.writing) ? data.writing : []).slice(0, 20).forEach((raw: unknown, n: number): void => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const title = str(r.title, 80), task = str(r.task, 600);
    if (!title || !task) { rejected.push(`Writing ${n + 1}: needs a title and a task`); return; }
    const tw = Array.isArray(r.targetWords) ? r.targetWords : [];
    const lo = Number(tw[0]), hi = Number(tw[1]);
    const target: [number, number] = Number.isFinite(lo) && Number.isFinite(hi) && lo >= 20 && hi >= lo && hi <= 400 ? [lo, hi] : [60, 120];
    writing.push({ id: id(100 + n), title, task, targetWords: target, checklist: strs(r.checklist, 5, 120) });
  });
  if (!items.length && !writing.length) throw new Error(rejected.length ? `Nothing valid to import. ${rejected[0]}.` : 'The reply has no exercises.');
  return { title: str(data.title, 80) ?? 'From Claude', rule: str(data.rule, 300), items, writing, rejected };
}

/** Wraps a parsed reply into a user pack. Imported packs are planned before the shipped ones. */
export function studioPack(p: StudioParsed, stamp = Date.now()): Pack {
  const pid = `studio-${stamp.toString(36)}`;
  const grammar: GrammarLesson[] = p.items.length ? [{ id: `${pid}-g`, title: p.title, rule: p.rule ?? '', items: p.items }] : [];
  return { id: pid, version: 1, title: p.title, expressions: [], grammar, passages: [], fauxAmis: [], writing: p.writing, warmups: [], words: [] };
}
