// Claude enrichment without any API: the app copies a prompt, Johan pastes Claude's JSON reply back.
// The import only fills `enriched`; it never changes the term, meaning, example or notes he typed.
import type { Word } from './types';

export function enrichPrompt(words: Word[]): string {
  const list = words.map((w) => `- ${w.term} (${w.meaning})`).join('\n');
  return `For each English word or phrase below, give natural, correct British or American English.
Reply with JSON only, no comments, in this exact shape:
[{"term":"...","synonyms":["..."],"collocations":["..."],"examples":["..."],"register":"neutral|formal|informal"}]
Rules: 2-3 synonyms that really fit the meaning given, 3 common collocations, 2 natural example sentences at C1 level, keep "term" exactly as written.

${list}`;
}

export interface EnrichResult { updated: Word[]; unknown: string[] }

/** Parses Claude's reply (tolerates text around the JSON) and merges it into matching words. */
export function applyEnrichment(reply: string, words: Word[], now = Date.now()): EnrichResult {
  const start = reply.indexOf('['), end = reply.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('No JSON list found in the reply.');
  let data: unknown;
  try { data = JSON.parse(reply.slice(start, end + 1)); } catch { throw new Error('The reply is not valid JSON. Ask Claude to answer with JSON only.'); }
  if (!Array.isArray(data)) throw new Error('Expected a JSON list.');
  const byTerm = new Map(words.map((w) => [w.term.trim().toLowerCase(), w]));
  const strs = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 200)).slice(0, max) : undefined);
  const updated: Word[] = [], unknown: string[] = [];
  for (const row of data as Record<string, unknown>[]) {
    const term = typeof row?.term === 'string' ? row.term.trim() : '';
    const w = byTerm.get(term.toLowerCase());
    if (!w) { if (term) unknown.push(term); continue; }
    const register = typeof row.register === 'string' && ['neutral', 'formal', 'informal'].includes(row.register) ? row.register : undefined;
    updated.push({ ...w, enriched: { synonyms: strs(row.synonyms, 5), collocations: strs(row.collocations, 5), examples: strs(row.examples, 3), register, at: now }, updatedAt: now });
  }
  return { updated, unknown };
}
