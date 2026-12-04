import type { ReadbackNote } from '@onthestack/engine';
import { describe, expect, it } from 'vitest';
import type { Names } from './describe.js';
import { describeNote, describeReminders, netLife, newNoteKeys, noteSpeaker, placeNotes } from './notes.js';

const names: Names = { player: (id) => ({ m: 'melissa', t: 'tester', a: 'Ana', p: 'Priya' })[id] ?? id, object: () => 'a card that left' };

describe('describeNote (ADR 0134)', () => {
  it('reads the one-attacker combat note with lifelink on the same line', () => {
    const note: ReadbackNote = {
      cause: { combatDamage: 'combatDamage' },
      entry: { playerStatement: 's1' },
      effects: [
        { type: 'damage', source: { objectId: 'p1', card: 'Elenda' }, to: { playerId: 't' }, amount: 1 },
        { type: 'life', playerId: 't', delta: -1, reason: 'damage' },
        { type: 'life', playerId: 'm', delta: 1, reason: 'gain', lifelink: true },
      ],
    };
    expect(describeNote(note, names)).toEqual(['Elenda dealt 1 to tester · lifelink: melissa gains 1']);
  });

  it('gives each attacker a line, then lifelink, then deaths', () => {
    const note: ReadbackNote = {
      cause: { combatDamage: 'combatDamage' },
      entry: { playerStatement: 's1' },
      effects: [
        { type: 'damage', source: { objectId: 'p1', card: 'Elenda' }, to: { playerId: 't' }, amount: 1 },
        { type: 'damage', source: { objectId: 'p2', card: 'Grizzly Bears' }, to: { objectId: 'p3', card: 'Llanowar Elves' }, amount: 2 },
        { type: 'life', playerId: 'm', delta: 1, reason: 'gain', lifelink: true },
        { type: 'moved', card: 'Llanowar Elves', ownerId: 't', from: 'battlefield', to: 'graveyard', how: 'stateBased' },
      ],
    };
    expect(describeNote(note, names)).toEqual(['Elenda dealt 1 to tester', 'Grizzly Bears dealt 2 to Llanowar Elves', 'Lifelink: melissa gains 1', 'Dies: Llanowar Elves']);
  });

  it('tags what a blocked attacker trampled over (ADR 0160, game BLAZE-LAKE-22)', () => {
    const devastator = { objectId: 'p5', card: 'Eldrazi Devastator' };
    const note: ReadbackNote = {
      cause: { combatDamage: 'combatDamage' },
      entry: { playerStatement: 's1' },
      effects: [
        { type: 'damage', source: devastator, to: { objectId: 'p2', card: 'Soul Warden' }, amount: 1 },
        { type: 'damage', source: devastator, to: { playerId: 'm' }, amount: 7, trample: true },
        { type: 'damage', source: { objectId: 'p2', card: 'Soul Warden' }, to: devastator, amount: 1 },
        { type: 'moved', card: 'Soul Warden', ownerId: 'm', from: 'battlefield', to: 'graveyard', how: 'stateBased' },
      ],
    };
    expect(describeNote(note, names)).toEqual([
      'Eldrazi Devastator dealt 1 to Soul Warden · trample: 7 to melissa',
      'Soul Warden dealt 1 to Eldrazi Devastator',
      'Dies: Soul Warden',
    ]);
    const unblocked = { ...note, effects: [{ type: 'damage' as const, source: devastator, to: { playerId: 'm' }, amount: 8, trample: true }] };
    expect(describeNote(unblocked, names)).toEqual(['Eldrazi Devastator dealt 8 to melissa · trample']);
  });

  it('reads a trigger as its card and controller, then what it did', () => {
    const note: ReadbackNote = {
      cause: { stackItem: 'k2', kind: 'trigger', card: 'Blood Artist', controllerId: 'p', status: 'resolved' },
      entry: { playerStatement: 's1' },
      effects: [
        { type: 'life', playerId: 'a', delta: -1, reason: 'loss' },
        { type: 'life', playerId: 'p', delta: 1, reason: 'gain' },
      ],
    };
    expect(describeNote(note, names)).toEqual(['Blood Artist (Priya): Ana loses 1, Priya gains 1']);
  });

  it('says when a spell fizzled', () => {
    const note: ReadbackNote = { cause: { stackItem: 'k1', kind: 'spell', card: 'Lightning Bolt', controllerId: 'a', status: 'fizzled' }, entry: { playerStatement: 's1' }, effects: [] };
    expect(describeNote(note, names)).toEqual(['Lightning Bolt (Ana): did nothing, its targets are gone']);
  });

  it('reads what followed a statement as its own lines', () => {
    const note: ReadbackNote = {
      cause: { followsFrom: 'statement' },
      entry: { playerStatement: 's1' },
      effects: [
        { type: 'moved', card: 'Grizzly Bears', ownerId: 'a', from: 'battlefield', to: 'graveyard', how: 'stateBased' },
        { type: 'lost', playerId: 'a', reason: 'life' },
      ],
    };
    expect(describeNote(note, names)).toEqual(['Ana loses the game', 'Dies: Grizzly Bears']);
  });
});

describe('placeNotes (ADR 0136)', () => {
  const note = (entry: ReadbackNote['entry']): ReadbackNote => ({ cause: { followsFrom: 'statement' }, entry, effects: [] });

  it("puts a note under the last statement of its entry, as the entry is listed", () => {
    const n = note({ playerStatement: 's1' });
    const entries = [{ step: 'main1' as const, playerId: 'a', gameAction: { type: 'noBlock' as const }, from: ['s1', 's3'] }];
    expect(placeNotes([n], entries, ['s1', 's2', 's3']).byStatement.get('s3')).toEqual([n]);
  });

  it('puts notes no statement led to at the top', () => {
    const upkeep = note({ step: 'upkeep' });
    const gone = note({ playerStatement: 's9' });
    expect(placeNotes([upkeep, gone], [], ['s1']).top).toEqual([upkeep, gone]);
  });
});

describe('newNoteKeys (ADR 0136)', () => {
  const bolt = (to: string, amount: number, stackItem = 'k1'): ReadbackNote => ({
    cause: { stackItem, kind: 'spell', card: 'Lightning Bolt', controllerId: 'a', status: 'resolved' },
    entry: { playerStatement: 's1' },
    effects: [{ type: 'damage', source: { objectId: stackItem, card: 'Lightning Bolt' }, to: { objectId: 'p1', card: to }, amount }],
  });

  it('leaves out a note that only changed ids on a re-read', () => {
    expect(newNoteKeys([bolt('Grizzly Bears', 3)], [bolt('Grizzly Bears', 3, 'k4')])).toEqual([]);
  });

  it('counts a note whose outcome changed as new', () => {
    expect(newNoteKeys([bolt('Grizzly Bears', 3)], [bolt('Grizzly Bears', 1)])).toHaveLength(1);
  });

  it('tells identical notes apart by their order', () => {
    expect(newNoteKeys([bolt('Grizzly Bears', 3)], [bolt('Grizzly Bears', 3), bolt('Grizzly Bears', 3)])).toHaveLength(1);
  });
});

describe('netLife', () => {
  it("adds up each player's life changes and drops players who net zero", () => {
    const note = (effects: ReadbackNote['effects']): ReadbackNote => ({ cause: { followsFrom: 'statement' }, entry: { playerStatement: 's1' }, effects });
    expect(
      netLife([
        note([{ type: 'life', playerId: 'a', delta: -1, reason: 'loss' }, { type: 'life', playerId: 'p', delta: 1, reason: 'gain' }]),
        note([{ type: 'life', playerId: 'a', delta: -2, reason: 'damage' }, { type: 'life', playerId: 'p', delta: -1, reason: 'loss' }]),
      ]),
    ).toEqual({ a: -3 });
  });
});

describe('noteSpeaker (ADR 0142)', () => {
  const statements = [{ id: 's1', playerId: 'm' }];
  it("speaks for a trigger's controller", () => {
    const note: ReadbackNote = { cause: { stackItem: 'k1', kind: 'trigger', card: 'Blood Artist', controllerId: 'p', status: 'resolved' }, entry: { playerStatement: 's1' }, effects: [] };
    expect(noteSpeaker(note, statements, 't')).toBe('p');
  });

  it('speaks for whoever said the statement the note sits under', () => {
    expect(noteSpeaker({ cause: { combatDamage: 'combatDamage' }, entry: { playerStatement: 's1' }, effects: [] }, statements, 't')).toBe('m');
  });

  it('falls back to the active player', () => {
    expect(noteSpeaker({ cause: { stateBased: true }, entry: { step: 'upkeep' }, effects: [] }, statements, 't')).toBe('t');
  });
});

describe('Oracle reminders and "you may" (ADR 0155, 0156)', () => {
  const piracy: ReadbackNote = {
    cause: { stackItem: 'k1', kind: 'trigger', card: 'Coastal Piracy', controllerId: 'p', status: 'resolved', optional: true },
    entry: { playerStatement: 's1' },
    effects: [],
    reminders: [{ card: 'Coastal Piracy', controllerId: 'p', oracle: 'Whenever a creature you control deals combat damage to an opponent, you may draw a card.' }],
  };

  it("gives a reminder-only trigger its header alone, and its own reminder without naming it again", () => {
    expect(describeNote(piracy, names)).toEqual(['Coastal Piracy (Priya) · you may']);
    expect(describeReminders(piracy, names)).toEqual([{ oracle: 'Whenever a creature you control deals combat damage to an opponent, you may draw a card.' }]);
  });

  it('marks a "you may" trigger in its header, before what it did', () => {
    const pridemate: ReadbackNote = {
      cause: { stackItem: 'k2', kind: 'trigger', card: "Ajani's Pridemate", controllerId: 'm', status: 'resolved', optional: true },
      entry: { playerStatement: 's1' },
      effects: [{ type: 'counters', target: { objectId: 'p1', card: "Ajani's Pridemate" }, kind: '+1/+1', delta: 1 }],
    };
    expect(describeNote(pridemate, names)).toEqual(["Ajani's Pridemate (melissa) · you may: Ajani's Pridemate gets 1 +1/+1 counter"]);
  });

  it("names another card's reminder", () => {
    const note: ReadbackNote = { cause: { followsFrom: 'statement' }, entry: { playerStatement: 's1' }, effects: [], reminders: [{ card: 'Cleric Class', controllerId: 'm', oracle: 'If you would gain life, you gain that much life plus 1 instead.' }] };
    expect(describeNote(note, names)).toEqual([]);
    expect(describeReminders(note, names)).toEqual([{ from: 'Cleric Class (melissa)', oracle: 'If you would gain life, you gain that much life plus 1 instead.' }]);
  });
});
