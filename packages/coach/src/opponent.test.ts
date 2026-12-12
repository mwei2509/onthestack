import { describe, expect, it } from 'vitest';
import { OpponentTracker, opponentPermanents, stackEntries } from './opponent.js';
import { parse } from './state.js';

function snap(oppBoard: string, stack = '', turn = 4) {
  const text = [
    `STATE game=1 turn=${turn} phase=pre_combat_main active=OPP priority=OPP`,
    'ME life=20 hand=0 {-}',
    'ME board land[-] noncreature[-] creature[-] other[-]',
    `OPP life=20 hand=3 {3 unknown cards}`,
    `OPP board ${oppBoard}`,
    ...(stack ? [`STACK {${stack}}`] : []),
    'END_STATE',
  ].join('\n');
  const parsed = parse(text);
  if (!parsed) throw new Error('bad snapshot');
  return parsed;
}

const EMPTY = 'land[u={Swamp}] noncreature[-] creature[-] other[-]';

describe('reading the opponent from a snapshot', () => {
  it('reads stack entries with their controller and kind', () => {
    expect(stackEntries(snap(EMPTY, 'OPP spell: Lightning Bolt; ME ability: Hinterland Sanctifier'))).toEqual([
      { who: 'OPP', kind: 'spell', name: 'Lightning Bolt' },
      { who: 'ME', kind: 'ability', name: 'Hinterland Sanctifier' },
    ]);
  });

  it("counts the opponent's nonland, nontoken permanents by name", () => {
    const board =
      'land[u={2x Swamp}] noncreature[u={Sheltered by Ghosts}] creature[u={2x Marauding Mako (2/1; lifelink); Token Cat (2/2)},t={Bloodghast (2/1; haste) (summoning sick)}] other[u={Garruk, Veiled Butcher (Loyalty counters: 7)}]';
    expect(opponentPermanents(snap(board))).toEqual([
      'Sheltered by Ghosts',
      'Marauding Mako',
      'Marauding Mako',
      'Bloodghast',
      'Garruk, Veiled Butcher',
    ]);
  });
});

describe('OpponentTracker', () => {
  it('names each spell the opponent casts once, and not again when it lands', () => {
    const tracker = new OpponentTracker();
    expect(tracker.update(snap(EMPTY))).toEqual([]);
    expect(tracker.update(snap(EMPTY, 'OPP spell: Marauding Mako'))).toEqual(['Marauding Mako']);
    expect(tracker.update(snap(EMPTY, 'OPP spell: Marauding Mako'))).toEqual([]);
    expect(tracker.update(snap('land[u={Swamp}] noncreature[-] creature[u={Marauding Mako (2/1)}] other[-]'))).toEqual([]);
  });

  it("ignores the player's spells and everyone's abilities", () => {
    const tracker = new OpponentTracker();
    tracker.update(snap(EMPTY));
    expect(tracker.update(snap(EMPTY, 'ME spell: Erode; OPP ability: Iron-Shield Elf'))).toEqual([]);
  });

  it('names a permanent that arrived without being seen on the stack, but not lands or one already there', () => {
    const tracker = new OpponentTracker();
    tracker.update(snap('land[u={Swamp}] noncreature[-] creature[u={Bloodghast (2/1)}] other[-]'));
    expect(
      tracker.update(snap('land[u={Swamp; Blood Crypt}] noncreature[-] creature[u={Bloodghast (2/1); Iron-Shield Elf (3/1)}] other[-]')),
    ).toEqual(['Iron-Shield Elf']);
  });

  it('names a second copy of a card already on the board', () => {
    const tracker = new OpponentTracker();
    tracker.update(snap('land[-] noncreature[-] creature[u={Marauding Mako (2/1)}] other[-]'));
    expect(tracker.update(snap('land[-] noncreature[-] creature[u={2x Marauding Mako (2/1)}] other[-]'))).toEqual(['Marauding Mako']);
  });

  it('starts over in a new game', () => {
    const tracker = new OpponentTracker();
    tracker.update(snap('land[-] noncreature[-] creature[u={Bloodghast (2/1)}] other[-]'));
    tracker.reset();
    expect(tracker.update(snap('land[-] noncreature[-] creature[u={Bloodghast (2/1)}] other[-]'))).toEqual([]);
  });
});
