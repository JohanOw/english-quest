// Shared data types. Everything in the "user data" section is stored in IndexedDB,
// included in the JSON backup and in the GitHub sync file.

/* ---------------- Content (shipped in public/packs, read-only) ---------------- */

export type Topic = 'work' | 'travel' | 'tech' | 'daily' | 'health' | 'media' | 'study' | 'social';

/** One exercise item. `answers` lists every accepted answer; the first is shown as "the" answer. */
export interface Item {
  id: string;
  kind: ItemKind;
  prompt: string;
  /** Instruction line above the prompt, when the default one for the kind does not fit. */
  task?: string;
  /** Extra line under the prompt (context, French sentence to translate...). */
  context?: string;
  /** Multiple choice options (mcq, faux, tfng uses fixed options). */
  options?: string[];
  /** Accepted answers. For tapError: the wrong word. For open answers: valid alternatives. */
  answers: string[];
  /** Words for tapError (the sentence split into tappable words). */
  words?: string[];
  /** Short explanation shown after answering. Constructive, never blaming. */
  explain?: string;
  /** Open answers: "check" = compare to answers, "self" = model answer + self-assessment. */
  mode?: 'check' | 'self';
  tier?: 1 | 2 | 3;
  topic?: Topic;
  /** CEFR-style level of an imported item. Drives the level mix (see core/levels.ts). Absent on older content. */
  level?: Level;
  /** One neutral sentence about what makes this item tricky. Shown after the answer. Items with a trap wait for good accuracy. */
  trap?: string;
  /** Link to a tip in a pack's `tips`. */
  tipId?: string;
  /** Tip text resolved from `tipId` when the item is indexed. Never stored in a pack. */
  tip?: string;
  /** tapError: the full corrected sentence. The feedback card shows it with the changed words highlighted. */
  corrected?: string;
  /** A short nudge that can be revealed before answering. Falls back to the linked tip. */
  hint?: string;
  /** Strict checking: only the listed answers pass, no spelling tolerance, no self-assessment fallback. */
  strict?: boolean;
}

export type Level = 'C1' | 'C2' | 'C2+' | 'C2++';

/** A short study tip. `practiceId` is the item that trains it. */
export interface Tip {
  id: string;
  skill?: string;
  questionType?: string;
  tip: string;
  practiceId?: string;
}

export type ItemKind =
  | 'mcq' // choose one option
  | 'tapError' // tap the wrong word in a sentence
  | 'gap' // type the missing word(s)
  | 'rewrite' // rewrite a sentence (open)
  | 'translate' // FR -> EN (open)
  | 'tfng' // true / false / not given
  | 'listenGap' // hear a sentence (speech synthesis), type the missing word
  | 'writing'; // short text, self-assessed with optional "Copy for Claude"

export interface Expression {
  id: string;
  phrase: string;
  meaning: string; // French meaning
  example: string;
  note?: string;
  topic: Topic;
  /** Practice items for this expression, one per format (recognise, gap, use...). */
  items: Item[];
}

export interface GrammarLesson {
  id: string;
  title: string;
  rule: string; // one or two short lines
  items: Item[]; // tiers 1-3
}

export interface Passage {
  id: string;
  type: 'reading' | 'listening';
  title: string;
  topic: Topic;
  text: string;
  items: Item[];
}

export interface FauxAmi {
  id: string;
  en: string;
  fr: string; // the misleading French word
  means: string; // what the English word actually means, in French
  items: Item[];
}

export interface WritingPrompt {
  id: string;
  title: string;
  task: string;
  targetWords: [number, number];
  checklist: string[];
}

export interface StarterWord {
  id: string;
  term: string;
  meaning: string;
  example: string;
  topic: Topic;
  /** Set on words that come from an imported pack. */
  source?: 'own' | 'book' | 'starter';
  /** Ready-made enrichment shipped in a pack (synonyms, collocations, examples, register). */
  enriched?: { synonyms?: string[]; collocations?: string[]; examples?: string[]; register?: string };
}

export interface Pack {
  id: string;
  version: number;
  title: string;
  expressions: Expression[];
  grammar: GrammarLesson[];
  passages: Passage[];
  fauxAmis: FauxAmi[];
  writing: WritingPrompt[];
  warmups: Item[];
  words: StarterWord[];
  /** Loose practice items (no container). Used by the level drill and by Practice. */
  drills?: Item[];
  tips?: Tip[];
}

/* ---------------- User data (IndexedDB, backup, sync) ---------------- */

/** Spaced repetition state. Recognition and production are tracked separately. */
export interface SrsCard {
  /** Same id as the word, expression or item it tracks. */
  id: string;
  ref: 'word' | 'expression' | 'item';
  rec: SrsSide; // recognition: understand it
  prod: SrsSide; // production: use it
}

export interface SrsSide {
  level: number; // 0..6
  due: number; // timestamp (ms)
  seen: number;
  correct: number;
}

export interface Word {
  id: string;
  term: string;
  meaning: string;
  example?: string;
  notes?: string;
  tags: string[];
  source: 'starter' | 'mine' | 'expression';
  /** Fields added by a Claude enrichment import. Never overwrite user-typed fields. */
  enriched?: { synonyms?: string[]; collocations?: string[]; examples?: string[]; register?: string; at: number };
  createdAt: number;
  updatedAt: number;
}

export interface Mistake {
  id: string; // item id
  itemKind: ItemKind;
  given: string;
  at: number;
  /** How many times it came back and was answered correctly since. Removed at 2. */
  fixed: number;
}

export interface Attempt {
  id: string; // auto
  itemId: string;
  kind: ItemKind;
  correct: boolean;
  /** 'auto' = checked by the app, 'self' = self-assessed. */
  how: 'auto' | 'self';
  /** The learner pressed "I was right" after a miss: counted as correct on their word. */
  overridden?: boolean;
  at: number;
}

export type StepKind = 'warmup' | 'expression' | 'grammar' | 'input' | 'faux' | 'drill' | 'words' | 'writing';

export interface PlannedStep {
  kind: StepKind;
  title: string;
  /** Items to play, in order. Ids refer to pack content or user words. */
  itemIds: string[];
  /** Extra data, such as the passage id or the expression id. */
  ref?: string;
  skippable?: boolean;
}

/** The current daily session. Saved after every answer so the app resumes at the exact question. */
export interface SessionState {
  id: string; // 'today' or 'practice'
  date: string; // YYYY-MM-DD
  steps: PlannedStep[];
  step: number;
  question: number;
  xp: number;
  coins: number;
  correct: number;
  total: number;
  startedAt: number;
  done: boolean;
}

export interface Profile {
  id: 'me';
  xp: number;
  coins: number;
  /** Days with a completed programme, as YYYY-MM-DD. */
  daysDone: string[];
  /** Week bonus already paid, as ISO week keys (2026-W50). */
  bonusWeeks: string[];
  /** Planner cursors: which content has been introduced. */
  seen: { expressions: string[]; grammar: string[]; passages: string[]; faux: string[]; writing: string[] };
  /** Adaptive difficulty per area, 1..3. */
  tier: { grammar: number; input: number };
  /** Day counter: 1st programme, 2nd... Drives the writing alternation. */
  programmeCount: number;
  createdAt: number;
}

export interface Settings {
  id: 'settings';
  sound: boolean;
  speechRate: number; // 0.8..1.1
  writing: 'alternate' | 'off';
  backupReminderDays: number;
  /** Colour theme. Missing in old saves means 'system'. */
  theme?: 'system' | 'light' | 'dark';
}

/** Ledger line: every coin or XP change, so rewards can be audited and recomputed. */
export interface LedgerLine {
  id: string;
  at: number;
  xp: number;
  coins: number;
  reason: string;
}

/** Build 2 data, already part of the schema and the backup so nothing is lost later. */
export interface HomeState {
  id: 'home';
  stage: number; // 1 = small rented flat ... 5 = villa
  placed: { slot: string; itemId: string; variant?: string; place?: { dx: number; dy: number; flip: boolean; stored: boolean } }[];
}

export interface InventoryLine {
  id: string; // catalog item id
  boughtAt: number;
  variant?: string;
}

export interface PackRecord {
  id: string;
  version: number;
  importedAt: number;
  /** Packs imported by the user are stored whole; shipped packs are only referenced. */
  data?: Pack;
  /** Downloaded from packs/ in the private GitHub save repo: not in backups (GitHub already has it). */
  remote?: boolean;
}
