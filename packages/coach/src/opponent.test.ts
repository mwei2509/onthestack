import { describe, expect, it } from 'vitest';
import { game, land, permanent, spell } from './game-fixture.js';
import { OpponentTracker } from './opponent.js';

describe('OpponentTracker', () => {
  it('names each spell the opponent casts once, and not again when it lands with the same id', () => {
    const tracker = new OpponentTracker();
    const mako = spell('Marauding Mako', 'opponent');
    expect(tracker.update(game())).toEqual([]);
    expect(tracker.update(game({ stack: [mako] }))).toEqual(['Marauding Mako']);
    expect(tracker.update(game({ stack: [mako] }))).toEqual([]);
    expect(tracker.update(game({ battlefield: [permanent('Marauding Mako', 'opponent', { id: mako.id })] }))).toEqual([]);
  });

  it("ignores the player's spells, abilities, lands and tokens", () => {
    const tracker = new OpponentTracker();
    tracker.update(game());
    expect(
      tracker.update(
        game({
          stack: [spell('Erode', 'me'), spell('Iron-Shield Elf', 'opponent', { kind: 'ability' })],
          battlefield: [land('Blood Crypt', 'opponent'), permanent('Rabbit', 'opponent', { token: true })],
        }),
      ),
    ).toEqual([]);
  });

  it('names a permanent that arrived without being seen on the stack, and a second copy of a card', () => {
    const tracker = new OpponentTracker();
    const first = permanent('Marauding Mako', 'opponent');
    tracker.update(game({ battlefield: [first] }));
    expect(tracker.update(game({ battlefield: [first, permanent('Marauding Mako', 'opponent'), permanent('Iron-Shield Elf', 'opponent')] }))).toEqual([
      'Marauding Mako',
      'Iron-Shield Elf',
    ]);
  });

  it('starts over in a new game', () => {
    const tracker = new OpponentTracker();
    tracker.update(game());
    tracker.reset();
    expect(tracker.update(game({ battlefield: [permanent('Bloodghast', 'opponent')] }))).toEqual([]);
  });
});
