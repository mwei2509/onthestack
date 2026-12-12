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

  it("adds Scryfall's type line and reminder text to Arena's card, and drops formatting tags", () => {
    const haliya = new CardReference(
      [
        {
          grpId: 96593,
          name: 'Haliya, Guided by Light',
          manaCost: 'o2oW',
          power: '3',
          toughness: '3',
          abilityTexts: ['<i>Infusion</i><nobr> —</nobr> You gain 1 life.', 'Warp {oW}'],
        },
      ],
      [
        {
          arena_id: 96593,
          oracle_id: 'o-haliya',
          name: 'Haliya, Guided by Light',
          layout: 'normal',
          type_line: 'Legendary Creature — Human Soldier',
          oracle_text: 'Warp {W} (You may cast this card from your hand for its warp cost. Exile this creature at the beginning of the next end step, then you may cast it from exile on a later turn.)',
        },
      ],
    );
    expect(haliya.linesFor(['Haliya, Guided by Light'])).toBe(
      '- Haliya, Guided by Light: {2}{W} | Legendary Creature — Human Soldier | 3/3 | Infusion — You gain 1 life. Warp {W} ' +
        '(You may cast this card from your hand for its warp cost. Exile this creature at the beginning of the next end step, then you may cast it from exile on a later turn.)',
    );
    expect(haliya.oracleIdOf(96593)).toBe('o-haliya');
  });

  it('counts a deck by name across printings', () => {
    expect(cards.decklist([1, 3, 2, 99])).toBe(
      '- 2x Savannah Lions: {W} | 2/1\n- 1x Lightning Bolt: {R} | Lightning Bolt deals 3 damage to any target.\n- 1x Unknown card 99',
    );
  });

  it("reads a planeswalker's starting loyalty and each ability's loyalty cost", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'coach-cards-'));
    const db = join(dir, 'walker.mtga');
    const script = [
      'import sqlite3, sys',
      'con = sqlite3.connect(sys.argv[1])',
      'con.execute("CREATE TABLE Cards (GrpId INT, TitleId INT, Types TEXT, AbilityIds TEXT, OldSchoolManaText TEXT, Power TEXT, Toughness TEXT)")',
      'con.execute("CREATE TABLE Abilities (Id INT, TextId INT, LoyaltyCost TEXT)")',
      'con.execute("CREATE TABLE Localizations_enUS (LocId INT, Loc TEXT, Formatted INT)")',
      'con.execute("INSERT INTO Cards VALUES (1, 10, \'8\', \'100:1,101:2,102:3\', \'o1oW\', \'\', \'2\')")',
      'con.executemany("INSERT INTO Abilities VALUES (?,?,?)", [(100, 11, None), (101, 12, "0"), (102, 13, "-4")])',
      'con.executemany("INSERT INTO Localizations_enUS VALUES (?,?,1)", [(10, "Ajani Resolute"), (11, "Whenever you gain life, put a loyalty counter on CARDNAME."), (12, "You gain 1 life."), (13, "Create a 2/2 Cat.")])',
      'con.commit()',
    ].join('\n');
    execFileSync(pythonCommand(), ['-I', '-c', script, db]);
    const loaded = await CardReference.load(db, []);
    expect(loaded.linesFor(['Ajani Resolute'])).toBe(
      '- Ajani Resolute: {1}{W} | Loyalty 2 | Whenever you gain life, put a loyalty counter on Ajani Resolute. 0: You gain 1 life. -4: Create a 2/2 Cat.',
    );
  });

  it("reads Arena's card database through the vendored parser", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'coach-cards-'));
    const log = join(dir, 'Player.log');
    const db = join(dir, 'stub.mtga');
    writeFileSync(log, '{"grpId": 101}\n{"grpId": 202}\n');
    const script = new URL('../python/make_stub_carddb.py', import.meta.url).pathname;
    execFileSync(pythonCommand(), ['-I', script, db, log]);
    const loaded = await CardReference.load(db, []);
    expect(loaded.size).toBe(2);
    expect(loaded.decklist([101, 101, 202])).toBe('- 2x Card 101\n- 1x Card 202');
  });
});
