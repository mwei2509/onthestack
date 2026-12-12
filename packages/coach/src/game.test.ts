import { describe, expect, it } from 'vitest';
import { withOracleIds } from './game.js';
import { cards, game, permanent, player } from './game-fixture.js';

describe('withOracleIds', () => {
  it("adds Scryfall's Oracle ID to every card Arena names, leaving hidden ones alone", () => {
    const hidden = { id: 1, grpId: null, name: 'unknown card' };
    const g = withOracleIds(
      game({ players: { me: player({ hand: cards('Erode') }), opponent: player({ hand: [hidden] }) }, battlefield: [permanent('Haliya, Guided by Light', 'me')] }),
      (grpId) => (grpId === 1 ? 'o-1' : undefined),
    );
    expect(g.players.me?.hand[0]?.oracleId).toBe('o-1');
    expect(g.battlefield[0]?.oracleId).toBe('o-1');
    expect(g.players.opponent?.hand[0]).toEqual(hidden);
  });
});
