import type { CardText } from '../translate.js';
import type { AbilityDraft, TranslationDraft } from '../schema.js';
import { ORACLE, type EvalCardName } from './oracle.js';

/** A Translation eval case: a card's Oracle text and the Translation a careful person would write (ADR 0132). */
export interface TranslationCase {
  card: CardText;
  expected: TranslationDraft;
  /** What the case is there to check. */
  checks: string;
}

const enters = { event: 'ZoneChanged', to: 'battlefield' } as const;
const dies = { event: 'ZoneChanged', from: 'battlefield', to: 'graveyard' } as const;
const upkeep = { event: 'PhaseStarted', step: 'upkeep', whose: 'you' } as const;
const draw = { playerTask: 'Draw a card.', who: 'you' } as const;
const mana: AbilityDraft = { kind: 'mana', text: '{T}: Add mana.' };
const creature = (power: number, toughness: number, keywords?: string[]) => ({ types: ['Creature'], power, toughness, ...(keywords ? { keywords } : {}) });

const c = (name: EvalCardName, checks: string, abilities: AbilityDraft[]): TranslationCase => ({ card: ORACLE[name], checks, expected: { abilities } });

export const TRANSLATION_CASES: TranslationCase[] = [
  // Lands
  c('Watery Grave', 'shock land', [{ kind: 'static', text: 'pay 2 life or enters tapped', effect: { entersTapped: 'self', unless: { payLife: 2 } } }]),
  c('Drowned Catacomb', 'check land', [
    { kind: 'static', text: 'unless you control an Island or a Swamp', effect: { entersTapped: 'self', unless: { youControl: { filter: { subtypes: ['Island', 'Swamp'] }, atLeast: 1 } } } },
    mana,
  ]),
  c('Glacial Fortress', 'check land', [
    { kind: 'static', text: 'unless you control a Plains or an Island', effect: { entersTapped: 'self', unless: { youControl: { filter: { subtypes: ['Plains', 'Island'] }, atLeast: 1 } } } },
    mana,
  ]),
  c('Blooming Marsh', 'fast land', [
    { kind: 'static', text: 'unless you control two or fewer other lands', effect: { entersTapped: 'self', unless: { youControl: { filter: { types: ['Land'] }, atMost: 2 } } } },
    mana,
  ]),
  c('Concealed Courtyard', 'fast land', [
    { kind: 'static', text: 'unless you control two or fewer other lands', effect: { entersTapped: 'self', unless: { youControl: { filter: { types: ['Land'] }, atMost: 2 } } } },
    mana,
  ]),
  c('Morphic Pool', 'battlebond land', [{ kind: 'static', text: 'unless you have two or more opponents', effect: { entersTapped: 'self', unless: { opponents: { atLeast: 2 } } } }, mana]),
  c('Scoured Barrens', 'enters tapped, and a trigger on itself', [
    { kind: 'static', text: 'This land enters tapped.', effect: { entersTapped: 'self' } },
    { kind: 'triggered', text: 'When this land enters, you gain 1 life.', when: { ...enters, object: 'self' }, effect: [{ gameAction: 'life', who: 'you', amount: 1 }] },
    mana,
  ]),
  c('Evolving Wilds', 'an activated ability is unmodeled', [{ kind: 'unmodeled', text: '{T}, Sacrifice this land: Search…' }]),
  c('Command Tower', 'only a mana ability', [mana]),
  c('Reliquary Tower', 'an always-on effect with no moment', [{ kind: 'alwaysOn', text: 'You have no maximum hand size.' }, mana]),

  // Triggers
  c('Zulaport Cutthroat', 'this or another creature you control dies; each opponent', [
    {
      kind: 'triggered',
      text: 'Whenever this creature or another creature you control dies…',
      when: { ...dies, object: { selfOr: { types: ['Creature'], controller: 'you' } } },
      effect: [{ gameAction: 'life', who: 'eachOpponent', amount: 1, lose: true }, { gameAction: 'life', who: 'you', amount: 1 }],
    },
  ]),
  c('Impact Tremors', 'damage to each opponent', [
    { kind: 'triggered', text: 'Whenever a creature you control enters…', when: { ...enters, object: { types: ['Creature'], controller: 'you' } }, effect: [{ gameAction: 'damage', to: 'eachOpponent', amount: 1 }] },
  ]),
  c('Soul Warden', 'another creature, anyone’s', [
    { kind: 'triggered', text: 'Whenever another creature enters, you gain 1 life.', when: { ...enters, object: { types: ['Creature'], other: true } }, effect: [{ gameAction: 'life', who: 'you', amount: 1 }] },
  ]),
  c("Ajani's Pridemate", 'life gained; a counter on itself, not optional', [
    { kind: 'triggered', text: 'Whenever you gain life…', when: { event: 'LifeChanged', player: 'you', gained: true }, effect: [{ gameAction: 'counters', object: 'self', kind: '+1/+1', amount: 1 }] },
  ]),
  c('Goblin Guide', 'attacks; a PlayerTask for the defending player; keywords left out', [
    { kind: 'triggered', text: 'Whenever this creature attacks…', when: { event: 'AttackersDeclared', object: 'self' }, effect: [{ playerTask: 'Reveal the top card of your library…', who: 'defendingPlayer' }] },
  ]),
  c("Garruk's Uprising", 'intervening-if, a power filter, an always-on keyword grant', [
    {
      kind: 'triggered',
      text: 'When this enchantment enters, if you control a creature with power 4 or greater, draw a card.',
      when: { ...enters, object: 'self' },
      if: { youControl: { filter: { types: ['Creature'], power: { atLeast: 4 } }, atLeast: 1 } },
      effect: [draw],
    },
    { kind: 'alwaysOn', text: 'Creatures you control have trample.' },
    { kind: 'triggered', text: 'Whenever a creature you control with power 4 or greater enters, draw a card.', when: { ...enters, object: { types: ['Creature'], controller: 'you', power: { atLeast: 4 } } }, effect: [draw] },
  ]),
  c('Champion of the Parish', 'a subtype filter', [
    { kind: 'triggered', text: 'Whenever another Human you control enters…', when: { ...enters, object: { subtypes: ['Human'], controller: 'you', other: true } }, effect: [{ gameAction: 'counters', object: 'self', kind: '+1/+1', amount: 1 }] },
  ]),
  c('Warstorm Surge', '"any target" can’t be a TargetSpec, so the effect is an Oracle reminder', [
    { kind: 'triggered', text: 'Whenever a creature you control enters…', when: { ...enters, object: { types: ['Creature'], controller: 'you' } }, effect: [{ oracle: 'it deals damage equal to its power to any target.' }] },
  ]),
  c('Inspiring Overseer', 'two effects; keywords left out', [
    { kind: 'triggered', text: 'When this creature enters, you gain 1 life and draw a card.', when: { ...enters, object: 'self' }, effect: [{ gameAction: 'life', who: 'you', amount: 1 }, draw] },
  ]),
  c('Beast Whisperer', 'a creature spell cast', [
    { kind: 'triggered', text: 'Whenever you cast a creature spell, draw a card.', when: { event: 'SpellCast', player: 'you', object: { types: ['Creature'] } }, effect: [draw] },
  ]),
  c('Talrand, Sky Summoner', 'instant or sorcery cast; a token with a keyword', [
    {
      kind: 'triggered',
      text: 'Whenever you cast an instant or sorcery spell…',
      when: { event: 'SpellCast', player: 'you', object: { types: ['Instant', 'Sorcery'] } },
      effect: [{ gameAction: 'createToken', token: 'Drake', definition: creature(2, 2, ['Flying']), count: 1 }],
    },
  ]),
  c('Young Pyromancer', 'a plain token', [
    {
      kind: 'triggered',
      text: 'Whenever you cast an instant or sorcery spell…',
      when: { event: 'SpellCast', player: 'you', object: { types: ['Instant', 'Sorcery'] } },
      effect: [{ gameAction: 'createToken', token: 'Elemental', definition: creature(1, 1), count: 1 }],
    },
  ]),
  c('Dockside Extortionist', 'a counted amount', [
    {
      kind: 'triggered',
      text: 'When this creature enters, create X Treasure tokens…',
      when: { ...enters, object: 'self' },
      effect: [{ gameAction: 'createToken', token: 'Treasure', definition: { types: ['Artifact'] }, count: { count: { types: ['Artifact', 'Enchantment'], controller: 'opponent' } } }],
    },
  ]),
  c('Pawn of Ulamog', 'nontoken; "you may"', [
    {
      kind: 'triggered',
      text: 'Whenever this creature or another nontoken creature you control dies, you may create…',
      when: { ...dies, object: { selfOr: { types: ['Creature'], controller: 'you', token: false } } },
      optional: true,
      effect: [{ gameAction: 'createToken', token: 'Eldrazi Spawn', definition: creature(0, 1), count: 1 }],
    },
  ]),
  c('Bitterblossom', 'upkeep; losing life', [
    {
      kind: 'triggered',
      text: 'At the beginning of your upkeep…',
      when: upkeep,
      effect: [{ gameAction: 'life', who: 'you', amount: 1, lose: true }, { gameAction: 'createToken', token: 'Faerie Rogue', definition: creature(1, 1, ['Flying']), count: 1 }],
    },
  ]),
  c('Phyrexian Arena', 'upkeep; draw then lose', [
    { kind: 'triggered', text: 'At the beginning of your upkeep, you draw a card and lose 1 life.', when: upkeep, effect: [draw, { gameAction: 'life', who: 'you', amount: 1, lose: true }] },
  ]),
  c('Luminarch Aspirant', 'beginning of combat; a target', [
    {
      kind: 'triggered',
      text: 'At the beginning of combat on your turn…',
      when: { event: 'PhaseStarted', step: 'beginningOfCombat', whose: 'you' },
      targets: [{ id: 't1', kind: 'permanent', filter: { types: ['Creature'], controller: 'you' } }],
      effect: [{ gameAction: 'counters', object: { target: 't1' }, kind: '+1/+1', amount: 1 }],
    },
  ]),
  c('Hellrider', 'any creature you control attacks; damage to the defending player', [
    { kind: 'triggered', text: 'Whenever a creature you control attacks…', when: { event: 'AttackersDeclared', object: { types: ['Creature'], controller: 'you' } }, effect: [{ gameAction: 'damage', to: 'defendingPlayer', amount: 1 }] },
  ]),
  c('Welcoming Vampire', 'once each turn; a power filter', [
    {
      kind: 'triggered',
      text: 'Whenever one or more other creatures you control with power 2 or less enter, draw a card. This ability triggers only once each turn.',
      when: { ...enters, object: { types: ['Creature'], controller: 'you', other: true, power: { atMost: 2 } } },
      limit: { perTurn: 1 },
      effect: [draw],
    },
  ]),
  c('Sun Titan', 'enters or attacks; a graveyard target; "you may"', [
    {
      kind: 'triggered',
      text: 'Whenever this creature enters or attacks, you may return…',
      when: [{ ...enters, object: 'self' }, { event: 'AttackersDeclared', object: 'self' }],
      optional: true,
      targets: [{ id: 't1', kind: 'cardInGraveyard', filter: { controller: 'you', manaValue: { atMost: 3 } } }],
      effect: [{ gameAction: 'move', object: { target: 't1' }, to: 'battlefield' }],
    },
  ]),
  c('Grave Titan', 'enters or attacks; two tokens', [
    {
      kind: 'triggered',
      text: 'Whenever this creature enters or attacks…',
      when: [{ ...enters, object: 'self' }, { event: 'AttackersDeclared', object: 'self' }],
      effect: [{ gameAction: 'createToken', token: 'Zombie', definition: creature(2, 2), count: 2 }],
    },
  ]),
  c('Resplendent Angel', 'each end step; intervening-if on life gained; an activated ability', [
    {
      kind: 'triggered',
      text: 'At the beginning of each end step, if you gained 5 or more life this turn…',
      when: { event: 'PhaseStarted', step: 'end' },
      if: { lifeGainedThisTurn: { who: 'you', atLeast: 5 } },
      effect: [{ gameAction: 'createToken', token: 'Angel', definition: creature(4, 4, ['Flying', 'Vigilance']), count: 1 }],
    },
    { kind: 'unmodeled', text: '{3}{W}{W}{W}: …' },
  ]),
  c('Bloodghast', 'works from the graveyard; always-on restrictions', [
    { kind: 'alwaysOn', text: "This creature can't block." },
    { kind: 'alwaysOn', text: 'This creature has haste as long as an opponent has 10 or less life.' },
    {
      kind: 'triggered',
      text: 'Landfall — Whenever a land you control enters, you may return this card from your graveyard to the battlefield.',
      zone: 'graveyard',
      when: { ...enters, object: { types: ['Land'], controller: 'you' } },
      optional: true,
      effect: [{ gameAction: 'move', object: 'self', to: 'battlefield' }],
    },
  ]),
  c('Thragtusk', 'leaves the battlefield to anywhere', [
    { kind: 'triggered', text: 'When this creature enters, you gain 5 life.', when: { ...enters, object: 'self' }, effect: [{ gameAction: 'life', who: 'you', amount: 5 }] },
    {
      kind: 'triggered',
      text: 'When this creature leaves the battlefield…',
      when: { event: 'ZoneChanged', from: 'battlefield', object: 'self' },
      effect: [{ gameAction: 'createToken', token: 'Beast', definition: creature(3, 3), count: 1 }],
    },
  ]),
  c('Siege-Gang Commander', 'three tokens; an activated ability', [
    { kind: 'triggered', text: 'When this creature enters, create three…', when: { ...enters, object: 'self' }, effect: [{ gameAction: 'createToken', token: 'Goblin', definition: creature(1, 1), count: 3 }] },
    { kind: 'unmodeled', text: '{1}{R}, Sacrifice a Goblin: …' },
  ]),
  c('Gray Merchant of Asphodel', 'devotion can’t be counted, so an Oracle reminder', [
    { kind: 'triggered', text: 'When this creature enters…', when: { ...enters, object: 'self' }, effect: [{ oracle: 'each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way.' }] },
  ]),
  c('Archangel of Thune', '"each creature you control" is an Oracle reminder', [
    { kind: 'triggered', text: 'Whenever you gain life…', when: { event: 'LifeChanged', player: 'you', gained: true }, effect: [{ oracle: 'put a +1/+1 counter on each creature you control.' }] },
  ]),
  c('Rhystic Study', 'an opponent casts; "unless that player pays" is left to the table', [
    { kind: 'triggered', text: 'Whenever an opponent casts a spell…', when: { event: 'SpellCast', player: 'opponent' }, optional: true, effect: [{ oracle: 'you may draw a card unless that player pays {1}.' }] },
  ]),
  c('Smothering Tithe', 'drawing is not a GameEvent the app sees', [{ kind: 'unmodeled', text: 'Whenever an opponent draws a card…' }]),
  c('Esper Sentinel', '"first noncreature spell each turn" can’t be expressed', [{ kind: 'unmodeled', text: 'Whenever an opponent casts their first noncreature spell each turn…' }]),
  c('Rhox Faithmender', 'a replacement effect with a moment', [{ kind: 'alwaysOn', text: 'If you would gain life, you gain twice that much life instead.', when: { event: 'LifeChanged', player: 'you', gained: true } }]),
  c('Glorious Anthem', 'an anthem has no moment', [{ kind: 'alwaysOn', text: 'Creatures you control get +1/+1.' }]),

  // Spells
  c('Murder', 'a targeted destroy', [
    { kind: 'spell', text: 'Destroy target creature.', targets: [{ id: 't1', kind: 'permanent', filter: { types: ['Creature'] } }], effect: [{ gameAction: 'move', object: { target: 't1' }, to: 'graveyard', how: 'destroy' }] },
  ]),
  c('Swords to Plowshares', '"its controller" is an Oracle reminder', [
    {
      kind: 'spell',
      text: 'Exile target creature. Its controller gains life equal to its power.',
      targets: [{ id: 't1', kind: 'permanent', filter: { types: ['Creature'] } }],
      effect: [{ gameAction: 'move', object: { target: 't1' }, to: 'exile', how: 'exile' }, { oracle: 'Its controller gains life equal to its power.' }],
    },
  ]),
  c('Counterspell', 'a spell target; countering is an Oracle reminder', [
    { kind: 'spell', text: 'Counter target spell.', targets: [{ id: 't1', kind: 'spell' }], effect: [{ oracle: 'Counter target spell.' }] },
  ]),
  c('Cultivate', 'a library search is a PlayerTask', [{ kind: 'spell', text: 'Search your library…', effect: [{ playerTask: 'Search your library for up to two basic land cards…', who: 'you' }] }]),
  c('Exsanguinate', 'X; "the life lost this way"', [
    { kind: 'spell', text: 'Each opponent loses X life. You gain life equal to the life lost this way.', effect: [{ gameAction: 'life', who: 'eachOpponent', amount: { x: true }, lose: true }, { oracle: 'You gain life equal to the life lost this way.' }] },
  ]),
];
