import { describe, expect, it } from 'vitest';
import { applyEnrichment, enrichPrompt } from '../src/core/enrich';
import type { Word } from '../src/core/types';

const w: Word = { id: 'w1', term: 'tackle', meaning: 's’attaquer à', example: 'We need to tackle this.', notes: 'mine', tags: [], source: 'mine', createdAt: 1, updatedAt: 1 };

describe('Claude enrichment import', () => {
  it('prompt lists the words', () => expect(enrichPrompt([w])).toContain('- tackle (s’attaquer à)'));
  it('fills enriched only, never the user fields, and tolerates text around the JSON', () => {
    const r = applyEnrichment('Sure! [{"term":"Tackle","meaning":"HACKED","synonyms":["deal with","address"],"examples":["She tackled it."],"register":"neutral"}] Hope it helps', [w], 5);
    expect(r.updated[0]).toMatchObject({ term: 'tackle', meaning: 's’attaquer à', notes: 'mine', example: 'We need to tackle this.' });
    expect(r.updated[0].enriched).toMatchObject({ synonyms: ['deal with', 'address'], register: 'neutral', at: 5 });
  });
  it('reports unknown terms and refuses broken JSON', () => {
    expect(applyEnrichment('[{"term":"zzz"}]', [w]).unknown).toEqual(['zzz']);
    expect(() => applyEnrichment('[{"term": ]', [w])).toThrow(/valid JSON/);
  });
});
