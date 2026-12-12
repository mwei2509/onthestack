import { describe, expect, it } from 'vitest';
import { CardReference } from './cards.js';
import { boardFacts, canPay, landColors, parseCost } from './facts.js';
import { parse } from './state.js';

const cards = new CardReference([
  { grpId: 1, name: 'Godless Shrine', manaCost: '', power: null, toughness: null, abilityTexts: ['{oT}: Add {oB}.', '{oT}: Add {oW}.'] },
  { grpId: 2, name: 'Starting Town', manaCost: '', power: null, toughness: null, abilityTexts: ['{oT}: Add {oC}.', '{oT}, Pay 1 life: Add one mana of any color.'] },
  { grpId: 3, name: 'Concealed Courtyard', manaCost: '', power: null, toughness: null, abilityTexts: ['{oT}: Add {oW} or {oB}.'] },
]);

describe('mana', () => {
  it('reads what each land can make', () => {
    expect(landColors('Swamp', cards)).toEqual(['B']);
    expect(landColors('Godless Shrine', cards)).toEqual(['B', 'W']);
    expect(landColors('Concealed Courtyard', cards)).toEqual(['W', 'B']);
    expect(landColors('Starting Town', cards)).toEqual(['C', 'W', 'U', 'B', 'R', 'G']);
  });

  it('reads compact costs and checks them against the lands', () => {
    expect(parseCost('2WB')).toEqual({ generic: 2, colored: ['W', 'B'] });
    expect(canPay(parseCost('1W'), [['B'], ['W']])).toBe(true);
    expect(canPay(parseCost('WW'), [['B'], ['W']])).toBe(false);
    expect(canPay(parseCost('WB'), [['W', 'B'], ['B']])).toBe(true);
    expect(canPay(parseCost('2W'), [['W'], ['B']])).toBe(false);
  });
});

function snap(lines: string[]) {
  const parsed = parse(['STATE game=1 turn=9 phase=pre_combat_main active=ME priority=ME', ...lines, 'END_STATE'].join('\n'));
  if (!parsed) throw new Error('bad snapshot');
  return parsed;
}

describe('boardFacts', () => {
  it('works out mana, castable cards, attacking power and lethal', () => {
    const facts = boardFacts(
      snap([
        'ME life=4 hand=3 {Erode [cost W]; 2x Haliya, Guided by Light [cost 2W]; Swamp}',
        'ME board land[u={Godless Shrine; Swamp},t={Plains}] noncreature[-] creature[u={Starscape Cleric (2/1; flying); Hinterland Sanctifier (1/2) (summoning sick)},t={Amalia Benavides Aguirre (4/4)}] other[-]',
        'OPP life=2 hand=1 {unknown card}',
        'OPP board land[-] noncreature[-] creature[u={Syr Vondam, Sunstar Exemplar (3/3; vigilance; menace)},t={Timeline Culler (2/2; haste)}] other[-]',
      ]),
      cards,
    );
    expect(facts).toEqual([
      'Your untapped mana: 2 (Godless Shrine: B/W; Swamp: B).',
      'Castable with it: Erode. Not castable: Haliya, Guided by Light (2W).',
      'Your creatures that can attack now: 2 power (2 flying) against their 2 life: lethal if unblocked. Their untapped creatures that could block: 1 (0 with flying or reach).',
      'Their creatures: 5 power (0 flying) against your 4 life: lethal next turn if none of it is blocked.',
    ]);
  });
});
