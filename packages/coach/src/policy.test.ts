import { describe, expect, it } from 'vitest';
import { latestDeck, latestEventId, tipsAllowed } from './policy.js';

describe('tipsAllowed', () => {
  it.each(['AIBotMatch', 'Play', 'Play_Brawl_Historic', 'DirectGame', 'Ladder', 'Traditional_Ladder', 'Alchemy_Ladder', 'PremierDraft_ABC'])(
    'gives live tips in %s',
    (event) => expect(tipsAllowed(event)).toBe(true),
  );

  it.each(['ArenaOpen_Day1_EOE', 'Arena_Direct_Sealed', 'Qualifier_Weekend_Bo3', 'QualifierPlayIn_Bo1', 'Arena_Championship_8'])(
    'gives no live tips in the prize event %s',
    (event) => expect(tipsAllowed(event)).toBe(false),
  );

  it('gives no live tips before a queue is known', () => {
    expect(tipsAllowed(null)).toBe(false);
    expect(tipsAllowed('')).toBe(false);
  });
});

describe('log scanning', () => {
  it('finds the last queue and deck in a chunk', () => {
    const data =
      '{"eventId": "Ladder"}\n{"eventId": "Play"}\n{"deckMessage": { "deckCards": [ 9 ]}}\n{"deckMessage": { "deckCards": [ 1, 2, 2 ], "x": 1}}';
    expect(latestEventId(data)).toBe('Play');
    expect(latestDeck(data)).toEqual([1, 2, 2]);
    expect(latestDeck('nothing here')).toBeNull();
  });
});
