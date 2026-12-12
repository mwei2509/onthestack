import { describe, expect, it } from 'vitest';
import { decisionKey, decisionPoint } from './decisions.js';
import { cards, game, player, spell } from './game-fixture.js';

describe('decisionPoint', () => {
  it('finds the mulligan, her main phase and blocks', () => {
    expect(decisionPoint(game({ turn: 0, players: { me: player({ hand: cards('A', 'B') }) } }))).toBe('mulligan');
    expect(decisionPoint(game())).toBe('main_phase');
    expect(decisionPoint(game({ active: 'opponent', phase: 'declare_blockers' }))).toBe('blocks');
  });

  it('waits while she has no priority or something is on the stack', () => {
    expect(decisionPoint(game({ priority: 'opponent' }))).toBeNull();
    expect(decisionPoint(game({ stack: [spell('Erode', 'me')] }))).toBeNull();
    expect(decisionPoint(game({ active: 'opponent' }))).toBeNull();
  });

  it('finds a choice between cards whoever holds priority, keyed by its options', () => {
    const choice = { source: 'Extrapolate the Impossible', min: 1, max: 1, options: cards('Day of Judgment', 'Deadly Cover-Up') };
    const g = game({ active: 'opponent', priority: 'opponent', choice });
    expect(decisionPoint(g)).toBe('choice');
    expect(decisionKey(g, 'choice')).not.toBe(decisionKey(game({ choice: { ...choice, options: cards('A', 'B') } }), 'choice'));
  });

  it('keys a decision by game, turn and kind', () => {
    expect(decisionKey(game({ turn: 5 }), 'main_phase')).toBe('match-1/1/5/main_phase');
    expect(decisionKey(game({ gameNumber: 2, turn: 5 }), 'main_phase')).not.toBe(decisionKey(game({ turn: 5 }), 'main_phase'));
  });
});
