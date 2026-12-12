import { describe, expect, it } from 'vitest';
import { CardReference } from './cards.js';
import { cards, game, land, permanent, player, spell } from './game-fixture.js';
import { namesInGame, renderGame } from './render.js';

const reference = new CardReference([
  { grpId: 4, name: 'Erode', manaCost: 'oW', power: null, toughness: null, abilityTexts: [] },
]);

describe('renderGame', () => {
  it('writes the board, combat, stack and missing updates in plain lines', () => {
    const ajani = permanent('Ajani Resolute', 'me', { types: ['Planeswalker'], loyalty: 4, label: 'Ajani Resolute' });
    const text = renderGame(
      game({
        active: 'opponent',
        phase: 'declare_blockers',
        players: {
          me: player({ life: 22, library: 46, hand: cards('Erode', 'Erode') }),
          opponent: player({ life: 9, library: 48, handCount: 2, graveyard: cards('Bitter Triumph') }),
        },
        battlefield: [
          land('Plains', 'me', { tapped: true }),
          permanent("Ajani's Pridemate", 'me', { token: true, label: "Ajani's Pridemate (1/4)" }),
          ajani,
          permanent('Syr Vondam, Sunstar Exemplar', 'opponent', { label: 'Syr Vondam, Sunstar Exemplar (3/3; vigilance; menace)', attacking: { id: ajani.id } }),
        ],
        stack: [spell('Blasphemous Edict', 'opponent')],
        missedUpdateTurns: [11],
      }),
      reference,
    );
    expect(text).toBe(
      [
        "Turn 5, the opponent's declare blockers step. You have priority.",
        'You: 22 life, 46 cards in library. Hand (2): 2x Erode {W}.',
        'Your battlefield:',
        '  Lands: Plains [tapped]',
        "  Creatures: Ajani's Pridemate (1/4) [token]",
        '  Planeswalkers: Ajani Resolute [loyalty 4]',
        'Your graveyard: none. Your exile: none.',
        'Opponent: 9 life, 48 cards in library, 2 cards in hand.',
        "Opponent's battlefield:",
        '  Creatures: Syr Vondam, Sunstar Exemplar (3/3; vigilance; menace) [attacking Ajani Resolute]',
        "Opponent's graveyard: Bitter Triumph. Opponent's exile: none.",
        "Stack, top first: the opponent's spell Blasphemous Edict.",
        "Missing: Arena left a large update out of its log on turn 11, so some cards' moves (deaths, mills, exiles) may not show. Trust the zone counts, and ask her if the board looks wrong.",
      ].join('\n'),
    );
  });

  it("shows a waiting choice and the opponent's revealed cards, and names them for the card text", () => {
    const g = game({
      players: { me: player(), opponent: player({ revealed: cards('Deadly Cover-Up') }) },
      choice: { source: 'Extrapolate the Impossible', min: 1, max: 1, options: cards('Day of Judgment', 'Deadly Cover-Up') },
    });
    const text = renderGame(g, reference);
    expect(text).toContain("Opponent's hidden cards she has seen (usually in their hand): Deadly Cover-Up.");
    expect(text).toContain('Choice waiting on her, for Extrapolate the Impossible: pick 1 of Day of Judgment; Deadly Cover-Up.');
    expect(namesInGame(g).sort()).toEqual(['Day of Judgment', 'Deadly Cover-Up']);
  });

  it('lists every named card once, leaving out hidden ones', () => {
    const g = game({ players: { me: player({ hand: cards('Erode', 'Erode') }), opponent: player({ hand: cards('unknown card') }) }, stack: [spell('Bolt', 'opponent')] });
    expect(namesInGame(g).sort()).toEqual(['Bolt', 'Erode']);
  });
});
