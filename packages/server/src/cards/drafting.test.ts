import { parseOutput, type LlmProvider, type LlmRequest, type LlmResult } from '@onthestack/interpreter';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDeckStore } from '../decks/store.js';
import { cardText, draftMissing, MODEL_BATCH, type DraftDeps } from './drafting.js';
import { fakeScryfall } from './fake-scryfall.js';
import { createCardStore } from './store.js';
import { getTranslations } from './translations.js';

const now = new Date('2026-12-01T12:00:00Z');
const VONA = 'b1c56e23-eae6-47a1-a1cd-3a2d01621768';
const SOL_RING = '6ad8011d-3471-4369-9d68-b264cc027487';

/** Answers every draft with a single Oracle reminder, and records which cards it was asked about. */
function scripted(): LlmProvider & { asked: string[] } {
  const asked: string[] = [];
  return {
    id: 'claude:scripted',
    asked,
    async complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>> {
      asked.push(/Name: (.*)/.exec(request.user)?.[1] ?? request.user);
      const raw = JSON.stringify({ abilities: [{ kind: 'unmodeled', text: 'Something.' }] });
      return { output: parseOutput('scripted', request.schema, raw), raw, model: 'scripted', usage: { inputTokens: 10, outputTokens: 5 }, latencyMs: 1 };
    },
  };
}

function deps(provider: LlmProvider | null, dailyCap = 300): DraftDeps {
  return {
    db: env.DB,
    now: () => now,
    dailyCap,
    provider: () => {
      if (!provider) throw new Error('ANTHROPIC_API_KEY is not set');
      return provider;
    },
  };
}

async function importDeck(list: string): Promise<string> {
  const cards = createCardStore({ db: env.DB, fetch: fakeScryfall().fetch, sleep: async () => {}, now: () => now });
  const deck = await createDeckStore({ db: env.DB, cards, now: () => now, newId: () => crypto.randomUUID() }).importList('Test', list);
  return deck.id;
}

const usedToday = async () => (await env.DB.prepare('SELECT cards FROM translation_drafts WHERE day = ?').bind('2026-12-01').first<{ cards: number }>())?.cards ?? 0;

beforeEach(async () => {
  await env.DB.batch(
    ['translation_drafts', 'translations', 'deck_version_cards', 'deck_versions', 'decks', 'printings', 'cards'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
  );
});

describe('drafting a Deck’s missing Translations (ADR 0149–0151)', () => {
  it('writes rule Translations without the model, and asks the model only for the rest', async () => {
    const id = await importDeck('1 Vona, Butcher of Magan\n1 Sol Ring\n1 Brightclimb Pathway // Grimclimb Pathway');
    const model = scripted();

    expect(await draftMissing(deps(model), id)).toEqual({ drafted: 3, remaining: 0, capped: false, failed: 0 });
    expect(model.asked).toHaveLength(1);
    const stored = await getTranslations(env.DB, [VONA, SOL_RING]);
    expect(stored.get(SOL_RING)).toMatchObject({ source: 'rule', status: 'drafted', abilities: [{ kind: 'mana' }] });
    expect(stored.get(VONA)).toMatchObject({ source: 'claude:scripted', status: 'drafted' });
    expect(await usedToday()).toBe(1);
  });

  it('skips cards that already have one, so a second request drafts nothing', async () => {
    const id = await importDeck('1 Vona, Butcher of Magan\n1 Sol Ring');
    await draftMissing(deps(scripted()), id);
    const model = scripted();
    expect(await draftMissing(deps(model), id)).toEqual({ drafted: 0, remaining: 0, capped: false, failed: 0 });
    expect(model.asked).toEqual([]);
  });

  it('stops at the daily cap; rule Translations still go in', async () => {
    const id = await importDeck('1 Vona, Butcher of Magan\n1 Sol Ring\n1 Delver of Secrets // Insectile Aberration');
    await env.DB.prepare('INSERT INTO translation_drafts (day, cards) VALUES (?, ?)').bind('2026-12-01', 299).run();
    const model = scripted();

    expect(await draftMissing(deps(model, 300), id)).toEqual({ drafted: 2, remaining: 1, capped: true, failed: 0 });
    expect(model.asked).toHaveLength(1);
    expect(await usedToday()).toBe(300);
    expect(await draftMissing(deps(scripted(), 300), id)).toEqual({ drafted: 0, remaining: 1, capped: true, failed: 0 });
  });

  it('without a key, model cards wait and the day’s count is untouched', async () => {
    const id = await importDeck('1 Vona, Butcher of Magan\n1 Sol Ring');
    expect(await draftMissing(deps(null), id)).toEqual({ drafted: 1, remaining: 1, capped: false, failed: 1 });
    expect(await usedToday()).toBe(0);
  });

  it('a card the model can’t be reached for stays missing', async () => {
    const id = await importDeck('1 Vona, Butcher of Magan');
    const down: LlmProvider = { id: 'claude:down', complete: () => Promise.reject(new Error('overloaded')) };
    expect(await draftMissing(deps(down), id)).toEqual({ drafted: 0, remaining: 1, capped: false, failed: 1 });
  });

  it('is null for a Deck that does not exist', async () => {
    expect(await draftMissing(deps(scripted()), 'no-such-deck')).toBeNull();
  });

  it(`asks the model about at most ${MODEL_BATCH} cards per request`, async () => {
    const ids = Array.from({ length: MODEL_BATCH + 2 }, (_, i) => `card-${i}`);
    const data = (name: string) => JSON.stringify({ name, type_line: 'Creature', oracle_text: 'When this enters, you gain 1 life.' });
    await env.DB.batch([
      ...ids.map((oid) => env.DB.prepare("INSERT INTO cards (oracle_id, name, data, fetched_at) VALUES (?, ?, ?, '')").bind(oid, oid, data(oid))),
      ...ids.map((oid) => env.DB.prepare("INSERT INTO printings (scryfall_id, oracle_id, set_code, collector_number) VALUES (?, ?, 'tst', ?)").bind(`p-${oid}`, oid, oid)),
      env.DB.prepare("INSERT INTO decks (id, name, version, created_at, imported_at) VALUES ('big', 'Big', 1, '', '')"),
      env.DB.prepare("INSERT INTO deck_versions (id, deck_id, number, created_at) VALUES ('big.1', 'big', 1, '')"),
      ...ids.map((oid, i) => env.DB.prepare("INSERT INTO deck_version_cards (version_id, position, oracle_id, scryfall_id, quantity) VALUES ('big.1', ?, ?, ?, 1)").bind(i, oid, `p-${oid}`)),
    ]);
    const model = scripted();
    expect(await draftMissing(deps(model), 'big')).toEqual({ drafted: MODEL_BATCH, remaining: 2, capped: false, failed: 0 });
    expect(model.asked).toHaveLength(MODEL_BATCH);
  });
});

describe('POST /api/decks/:id/translations', () => {
  it('drafts the next batch, and is a 404 for an unknown Deck', async () => {
    const id = await importDeck('1 Sol Ring');
    const post = (deck: string) => exports.default.fetch(`http://test/api/decks/${deck}/translations`, { method: 'POST' });
    expect(await (await post(id)).json()).toEqual({ drafted: 1, remaining: 0, capped: false, failed: 0 });
    expect((await post('no-such-deck')).status).toBe(404);
  });
});

describe('cardText', () => {
  it('labels each face of a double-faced card', () => {
    expect(
      cardText({ name: 'A // B', layout: 'transform', card_faces: [{ name: 'A', type_line: 'Creature', oracle_text: 'Flying' }, { name: 'B', type_line: 'Land', oracle_text: '{T}: Add {G}.' }] }),
    ).toEqual({ name: 'A // B', typeLine: 'Creature // Land', oracleText: 'A: Flying\nB: {T}: Add {G}.' });
  });
});
