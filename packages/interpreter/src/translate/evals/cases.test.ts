import type { AbilityDefinition } from '@onthestack/engine';
import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../examples.js';
import { TranslationDraft } from '../schema.js';
import { toTranslation } from '../translate.js';
import { TRANSLATION_CASES } from './cases.js';
import { scoreTranslation } from './score.js';

/** Rewrites a Translation's JSON, failing if the rewrite didn't apply, so a test can't pass on an unchanged copy. */
function rewrite(abilities: AbilityDefinition[], from: string, to: string): AbilityDefinition[] {
  const json = JSON.stringify(abilities);
  if (!json.includes(from)) throw new Error(`rewrite: ${from} not found in ${json}`);
  return JSON.parse(json.replace(from, to)) as AbilityDefinition[];
}

const expectedOf = (name: string) => toTranslation(name, TRANSLATION_CASES.find((c) => c.card.name === name)!.expected).abilities;

describe('Translation eval cases', () => {
  it('has about 50 cards, none of them a prompt example', () => {
    expect(TRANSLATION_CASES.length).toBeGreaterThanOrEqual(45);
    const examples = new Set(EXAMPLES.map((e) => e.card.name));
    expect(TRANSLATION_CASES.filter((c) => examples.has(c.card.name))).toEqual([]);
  });

  it.each(TRANSLATION_CASES.map((c) => [c.card.name, c] as const))('%s: well formed, and passes against itself', (_name, c) => {
    expect(TranslationDraft.safeParse(c.expected).success).toBe(true);
    const { abilities, problems } = toTranslation(c.card.name, c.expected);
    expect(problems).toEqual([]);
    expect(scoreTranslation(abilities, abilities).pass).toBe(true);
  });
});

describe('scoreTranslation', () => {
  const tremors = expectedOf('Impact Tremors');

  it('ignores differences of form: a one-item when list, defaults, false flags, order, mana abilities', () => {
    const drafted: AbilityDefinition[] = [
      {
        id: 'x#1',
        kind: 'triggered',
        when: [{ event: 'ZoneChanged', to: 'battlefield', object: { controller: 'you', types: ['Creature'], other: false } }],
        zone: 'battlefield',
        optional: false,
        effect: [{ gameAction: 'damage', to: 'eachOpponent', amount: 1 }],
      },
      { id: 'x#2', kind: 'mana', note: '{T}: Add {R}.' },
    ];
    expect(scoreTranslation(tremors, drafted)).toEqual({ pass: true, guessed: [], underModelled: [], differences: [] });
  });

  it('a difference in meaning fails, naming the field', () => {
    const drafted: AbilityDefinition[] = [
      { id: 'x#1', kind: 'triggered', when: { event: 'ZoneChanged', to: 'battlefield', object: { types: ['Creature'], controller: 'you', token: true } }, effect: [{ gameAction: 'damage', to: 'eachOpponent', amount: 1 }] },
    ];
    expect(scoreTranslation(tremors, drafted).differences).toEqual(['#1.when.object.token: expected (none), got true']);
  });

  it('modelling what the expected Translation leaves to the players is a guess', () => {
    const drafted: AbilityDefinition[] = [{ id: 'x#1', kind: 'triggered', when: { event: 'LifeChanged' }, effect: [{ gameAction: 'life', who: 'you', amount: 1 }] }];
    expect(scoreTranslation(expectedOf('Smothering Tithe'), drafted)).toMatchObject({ pass: false, guessed: ['#1: modelled, expected unmodeled'] });
    const merchant = expectedOf('Gray Merchant of Asphodel');
    const applied = [{ ...merchant[0]!, effect: [{ gameAction: 'life', who: 'eachOpponent', amount: 2, lose: true }] }] as AbilityDefinition[];
    expect(scoreTranslation(merchant, applied).guessed).toEqual(['#1 effect 1: applied, expected left to the players']);
  });

  it('leaving to the players what the expected Translation models is under-modelled', () => {
    expect(scoreTranslation(tremors, [{ id: 'x#1', kind: 'unmodeled', text: '…' }]).underModelled).toEqual(['#1: unmodeled, expected triggered']);
  });

  it('a PlayerTask and an Oracle reminder count alike, and adjacent ones merge', () => {
    const arena = expectedOf('Phyrexian Arena');
    const drafted = [{ ...arena[0]!, effect: [{ oracle: 'you draw a card' }, { gameAction: 'life', who: 'you', amount: 1, lose: true }] }] as AbilityDefinition[];
    expect(scoreTranslation(arena, drafted).pass).toBe(true);
  });

  it('a filter may name its card type beside a subtype, or say "you" inside "you control"', () => {
    const catacomb = expectedOf('Drowned Catacomb');
    const drafted = rewrite(catacomb, '"filter":{"subtypes"', '"filter":{"types":["Land"],"controller":"you","subtypes"');
    expect(scoreTranslation(catacomb, drafted).pass).toBe(true);
  });

  it('no-op values count as absent: whose "any", atLeast 0, how "exile" when moving to exile', () => {
    const angel = expectedOf('Resplendent Angel');
    expect(scoreTranslation(angel, rewrite(angel, '"step":"end"', '"step":"end","whose":"any"')).pass).toBe(true);
    const marsh = expectedOf('Blooming Marsh');
    expect(scoreTranslation(marsh, rewrite(marsh, '"atMost":2', '"atMost":2,"atLeast":0')).pass).toBe(true);
    const swords = expectedOf('Swords to Plowshares');
    expect(scoreTranslation(swords, rewrite(swords, ',"how":"exile"', '')).pass).toBe(true);
  });

  it('target ids are compared by position', () => {
    const murder = expectedOf('Murder');
    const renamed = JSON.parse(JSON.stringify(murder).replaceAll('"t1"', '"victim"')) as AbilityDefinition[];
    expect(scoreTranslation(murder, renamed).pass).toBe(true);
  });
});
