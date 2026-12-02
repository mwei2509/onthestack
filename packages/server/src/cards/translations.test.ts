import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeScryfall } from './fake-scryfall.js';
import { createCardStore } from './store.js';
import { getTranslations, putTranslation } from './translations.js';

const SOL_RING = '6ad8011d-3471-4369-9d68-b264cc027487';
const now = new Date('2026-12-01T12:00:00Z');

beforeEach(async () => {
  await env.DB.batch(['translations', 'printings', 'cards'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  await createCardStore({ db: env.DB, fetch: fakeScryfall().fetch, sleep: async () => {}, now: () => now }).resolve([{ name: 'Sol Ring' }]);
});

describe('stored Translations (ADR 0148)', () => {
  it('reads back what was written, and a later write replaces it', async () => {
    const mana = { id: 'sol-ring#1', kind: 'mana' as const, note: '{T}: Add {C}{C}.' };
    await putTranslation(env.DB, { oracleId: SOL_RING, abilities: [mana], status: 'drafted', source: 'rule' }, now);
    expect(await getTranslations(env.DB, [SOL_RING, 'missing'])).toEqual(new Map([[SOL_RING, { oracleId: SOL_RING, abilities: [mana], status: 'drafted', source: 'rule' }]]));

    await putTranslation(env.DB, { oracleId: SOL_RING, abilities: [mana], status: 'flagged', source: 'rule', note: 'wrong' }, now);
    expect((await getTranslations(env.DB, [SOL_RING])).get(SOL_RING)).toMatchObject({ status: 'flagged', note: 'wrong' });
  });

  it("only stores a Translation for a card in the card store", async () => {
    await expect(putTranslation(env.DB, { oracleId: 'not-a-card', abilities: [], status: 'drafted', source: 'rule' }, now)).rejects.toThrow();
  });
});
