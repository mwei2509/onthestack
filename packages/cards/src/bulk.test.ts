import { describe, expect, it } from 'vitest';
import { arenaCardsFromBulk, reminderTexts } from './bulk.js';

async function* lines(...items: string[]) {
  yield* items;
}

const haliya = {
  id: 'h1',
  oracle_id: 'o-haliya',
  name: 'Haliya, Guided by Light',
  set: 'eoe',
  collector_number: '19',
  layout: 'normal',
  arena_id: 96593,
  type_line: 'Legendary Creature — Human Soldier',
  oracle_text:
    'Whenever Haliya or another creature or artifact you control enters, you gain 1 life.\\nWarp {W} (You may cast this card from your hand for its warp cost. Exile this creature at the beginning of the next end step, then you may cast it from exile on a later turn.)',
  keywords: ['Warp'],
  image_uris: { grid: 'x' },
};

describe('arenaCardsFromBulk', () => {
  it('keeps the trimmed Arena printings and skips the rest', async () => {
    const paper = { ...haliya, id: 'p1', arena_id: undefined };
    const out = [];
    for await (const card of arenaCardsFromBulk(lines('[', `${JSON.stringify(haliya)},`, JSON.stringify(paper), 'not json', ']'))) out.push(card);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ arena_id: 96593, oracle_id: 'o-haliya', name: 'Haliya, Guided by Light', type_line: 'Legendary Creature — Human Soldier' });
    expect(out[0]).not.toHaveProperty('image_uris');
  });
});

describe('reminderTexts', () => {
  it('finds the parenthesised reminder text', () => {
    expect(reminderTexts(haliya)).toEqual([
      'You may cast this card from your hand for its warp cost. Exile this creature at the beginning of the next end step, then you may cast it from exile on a later turn.',
    ]);
  });
});
