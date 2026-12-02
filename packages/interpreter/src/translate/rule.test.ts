import { describe, expect, it } from 'vitest';
import { ruleTranslation } from './rule.js';

const card = (name: string, oracleText: string, typeLine = 'Creature') => ({ name, typeLine, oracleText });

describe('ruleTranslation', () => {
  it('a card with no rules text has no abilities', () => {
    expect(ruleTranslation(card('Grizzly Bears', ''), [])).toEqual([]);
  });

  it('a keyword-only card has no abilities: the engine reads keywords from the card', () => {
    expect(ruleTranslation(card('Serra Angel', 'Flying, vigilance'), ['Flying', 'Vigilance'])).toEqual([]);
    expect(ruleTranslation(card('Spellbane Centaur', 'Hexproof from blue\nWard {2}'), ['Hexproof from', 'Ward'])).toEqual([]);
    expect(ruleTranslation(card('Ulamog', 'Annihilator 4 (Whenever this creature attacks, defending player sacrifices four permanents.)'), ['Annihilator'])).toEqual([]);
  });

  it("a basic land's reminder is its mana ability", () => {
    expect(ruleTranslation(card('Plains', '({T}: Add {W}.)', 'Basic Land — Plains'), [])).toEqual([{ id: 'plains#1', kind: 'mana', note: '{T}: Add {W}.' }]);
  });

  it('lands and rocks with only plain mana abilities', () => {
    expect(ruleTranslation(card('Sol Ring', '{T}: Add {C}{C}.', 'Artifact'), [])).toEqual([{ id: 'sol-ring#1', kind: 'mana', note: '{T}: Add {C}{C}.' }]);
    expect(ruleTranslation(card('Command Tower', "{T}: Add one mana of any color in your commander's color identity.", 'Land'), [])).toHaveLength(1);
    expect(ruleTranslation(card('Exotic Orchard', '{T}: Add {W} or {U}.\n{T}: Add {C}.', 'Land'), [])).toHaveLength(2);
    expect(ruleTranslation(card('Llanowar Elves', '{T}: Add {G}.'), [])).toEqual([{ id: 'llanowar-elves#1', kind: 'mana', note: '{T}: Add {G}.' }]);
  });

  it('anything else goes to the model', () => {
    expect(ruleTranslation(card('Soul Warden', 'Whenever another creature enters, you gain 1 life.'), [])).toBeNull();
    expect(ruleTranslation(card('Shivan Reef', '{T}: Add {C}.\n{T}: Add {U} or {R}. Shivan Reef deals 1 damage to you.', 'Land'), [])).toBeNull();
    expect(ruleTranslation(card('Godless Shrine', "({T}: Add {W} or {B}.)\nAs Godless Shrine enters, you may pay 2 life. If you don't, it enters tapped.", 'Land'), [])).toBeNull();
    expect(ruleTranslation(card('Vampire Nighthawk', 'Flying, deathtouch, lifelink\nWhenever this deals damage, draw a card.'), ['Flying', 'Deathtouch', 'Lifelink'])).toBeNull();
  });

  it('an ability word is not a keyword line, though Scryfall lists it', () => {
    expect(ruleTranslation(card('Lotus Cobra', 'Landfall — Whenever a land you control enters, add one mana of any color.'), ['Landfall'])).toBeNull();
  });

  it("a keyword the card doesn't have makes the line something to translate", () => {
    expect(ruleTranslation(card("Akroma's Memorial", 'Creatures you control have flying, first strike, vigilance, trample, haste, and protection from black and from red.', 'Legendary Artifact'), ['Flying'])).toBeNull();
  });

  it("a double-faced card's labelled faces are each checked", () => {
    const name = 'Front Bear // Back Bear';
    expect(ruleTranslation(card(name, 'Front Bear: Trample\nBack Bear: {T}: Add {G}.'), ['Trample'])).toEqual([{ id: 'front-bear-back-bear#1', kind: 'mana', note: '{T}: Add {G}.' }]);
    expect(ruleTranslation(card(name, 'Front Bear: Trample\nBack Bear: When this enters, draw a card.'), ['Trample'])).toBeNull();
  });
});
