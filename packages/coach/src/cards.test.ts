import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CardReference, manaSymbols, type ArenaCard } from './cards.js';
import { pythonCommand } from './python.js';

const card = (grpId: number, name: string, extra: Partial<ArenaCard> = {}): ArenaCard => ({
  grpId,
  name,
  manaCost: '',
  power: null,
  toughness: null,
  abilityTexts: [],
  ...extra,
});

const cards = new CardReference([
  card(1, 'Savannah Lions', { manaCost: 'oW', power: '2', toughness: '1' }),
  card(2, 'Lightning Bolt', { manaCost: 'oR', abilityTexts: ['Lightning Bolt deals 3 damage to any target. '] }),
  card(3, 'Savannah Lions'),
  card(4, 'Ox'),
  card(5, 'Llanowar Elves', { manaCost: 'oG', power: '1', toughness: '1', abilityTexts: ['{oT}: Add {oG}.'] }),
]);

describe('CardReference', () => {
  it('formats mana costs', () => {
    expect(manaSymbols('o2oWoW')).toBe('{2}{W}{W}');
    expect(manaSymbols('{1}')).toBe('{1}');
  });

  it('describes the cards a state or transcript names', () => {
    expect(cards.linesFor(['Lightning Bolt', 'Not A Card'])).toBe(
      '- Lightning Bolt: {R} | Lightning Bolt deals 3 damage to any target.',
    );
    expect(cards.namesIn('I cast Lightning Bolt at the Ox.')).toEqual(['Lightning Bolt']);
    expect(cards.linesFor(['Llanowar Elves'])).toBe('- Llanowar Elves: {G} | 1/1 | {T}: Add {G}.');
  });

  it("writes Arena's symbols, CARDNAME and non-creatures the way players read them", () => {
    const cleric = new CardReference([
      {
        grpId: 7,
        name: 'Starscape Cleric',
        manaCost: 'o1oB',
        power: '',
        toughness: '',
        abilityTexts: ["Offspring {2oB} Flying CARDNAME can't block. {oT}: Add {oB}."],
      },
    ]);
    expect(cleric.linesFor(['Starscape Cleric'])).toBe(
      "- Starscape Cleric: {1}{B} | Offspring {2}{B} Flying Starscape Cleric can't block. {T}: Add {B}.",
    );
  });

  it('counts a deck by name across printings', () => {
    expect(cards.decklist([1, 3, 2, 99])).toBe(
      '- 2x Savannah Lions: {W} | 2/1\n- 1x Lightning Bolt: {R} | Lightning Bolt deals 3 damage to any target.\n- 1x Unknown card 99',
    );
  });

  it("reads Arena's card database through the vendored parser", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'coach-cards-'));
    const log = join(dir, 'Player.log');
    const db = join(dir, 'stub.mtga');
    writeFileSync(log, '{"grpId": 101}\n{"grpId": 202}\n');
    const script = new URL('../python/make_stub_carddb.py', import.meta.url).pathname;
    execFileSync(pythonCommand(), ['-I', script, db, log]);
    const loaded = await CardReference.load(db);
    expect(loaded.size).toBe(2);
    expect(loaded.decklist([101, 101, 202])).toBe('- 2x Card 101\n- 1x Card 202');
  });
});
