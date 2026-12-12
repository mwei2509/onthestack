import { describe, expect, it } from 'vitest';
import { CardReference } from './cards.js';
import { boardFacts, canPay, combatTotals, landColors, lethalOnBoard, parseCost } from './facts.js';
import { cards, game, land, permanent, player } from './game-fixture.js';

const reference = new CardReference([
  { grpId: 1, name: 'Godless Shrine', manaCost: '', power: null, toughness: null, abilityTexts: ['{oT}: Add {oB}.', '{oT}: Add {oW}.'] },
  { grpId: 2, name: 'Starting Town', manaCost: '', power: null, toughness: null, abilityTexts: ['{oT}: Add {oC}.', '{oT}, Pay 1 life: Add one mana of any color.'] },
  { grpId: 3, name: 'Concealed Courtyard', manaCost: '', power: null, toughness: null, abilityTexts: ['{oT}: Add {oW} or {oB}.'] },
  { grpId: 4, name: 'Erode', manaCost: 'oW', power: null, toughness: null, abilityTexts: ['Destroy target creature or planeswalker.'] },
  { grpId: 5, name: 'Haliya, Guided by Light', manaCost: 'o2oW', power: '3', toughness: '3', abilityTexts: [] },
  { grpId: 6, name: 'Starscape Cleric', manaCost: 'o1oB', power: '2', toughness: '1', abilityTexts: ["Flying", "Starscape Cleric can't block."] },
]);

describe('mana', () => {
  it('reads what each land can make', () => {
    expect(landColors('Swamp', reference)).toEqual(['B']);
    expect(landColors('Godless Shrine', reference)).toEqual(['B', 'W']);
    expect(landColors('Concealed Courtyard', reference)).toEqual(['W', 'B']);
    expect(landColors('Starting Town', reference)).toEqual(['C', 'W', 'U', 'B', 'R', 'G']);
  });

  it("reads Arena's costs and checks them against the lands", () => {
    expect(parseCost('o2oWoB')).toEqual({ generic: 2, colored: ['W', 'B'] });
    expect(canPay(parseCost('o1oW'), [['B'], ['W']])).toBe(true);
    expect(canPay(parseCost('oWoW'), [['B'], ['W']])).toBe(false);
    expect(canPay(parseCost('oWoB'), [['W', 'B'], ['B']])).toBe(true);
    expect(canPay(parseCost('o2oW'), [['W'], ['B']])).toBe(false);
  });
});

describe('boardFacts', () => {
  it('works out mana, castable cards, attacking power and lethal', () => {
    const shrine = land('Godless Shrine', 'me');
    const ajani = permanent('Ajani Resolute', 'me', { types: ['Planeswalker'], loyalty: 4 });
    const vondam = permanent('Syr Vondam, Sunstar Exemplar', 'opponent', { power: 3, toughness: 3, keywords: ['vigilance', 'menace'], attacking: { id: ajani.id } });
    const culler = permanent('Timeline Culler', 'opponent', { tapped: true, attacking: { player: 'me' } });
    const facts = boardFacts(
      game({
        active: 'opponent',
        players: { me: player({ life: 4, hand: cards('Erode', 'Haliya, Guided by Light', 'Haliya, Guided by Light', 'Swamp') }), opponent: player({ life: 2 }) },
        battlefield: [
          shrine,
          land('Swamp', 'me'),
          land('Plains', 'me', { tapped: true }),
          permanent('Starscape Cleric', 'me', { keywords: ['flying'] }),
          permanent('Hinterland Sanctifier', 'me', { power: 1, summoningSick: true }),
          permanent('Amalia Benavides Aguirre', 'me', { power: 4, tapped: true }),
          ajani,
          vondam,
          culler,
        ],
      }),
      reference,
    );
    expect(facts).toEqual([
      'Your untapped mana: 2 (Godless Shrine: B/W; Swamp: B).',
      'Castable with it: Erode. Not castable: Haliya, Guided by Light ({2}{W}).',
      'Your creatures that can attack now: 2 power (2 flying) against their 2 life: lethal if unblocked. Their untapped creatures that could block: 1 (0 with flying or reach).',
      'Their creatures: 5 power (0 flying) against your 4 life: lethal next turn if none of it is blocked.',
      'Power attacking each target: 3 at Ajani Resolute; 2 at you.',
    ]);
  });
});

describe('lethalOnBoard', () => {
  it("says when either side's creatures are enough if nothing is blocked", () => {
    const board = (myLife: number, theirLife: number) =>
      lethalOnBoard(
        combatTotals(
          game({
            players: { me: player({ life: myLife }), opponent: player({ life: theirLife }) },
            battlefield: [permanent('Haliya, Guided by Light', 'me', { power: 3 }), permanent('Bloodghast', 'opponent', { power: 2, tapped: true })],
          }),
          reference,
        ),
      );
    expect(board(20, 3)).toEqual({ mine: true, theirs: false });
    expect(board(2, 20)).toEqual({ mine: false, theirs: true });
    expect(board(20, 20)).toEqual({ mine: false, theirs: false });
  });
});
