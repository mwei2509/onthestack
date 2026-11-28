import { createGame, replayTurn, type CardDefinition, type GameState } from '@onthestack/engine';
import { describe, expect, it } from 'vitest';
import { resolveTimeline } from './resolve.js';
import type { InterpretedGameAction, InterpretedTimeline, TimelineEntry } from './schema.js';

const card = (name: string, types: string[], power?: number, toughness?: number): CardDefinition => ({ name, types, power, toughness, abilities: [] });
const cards: Record<string, CardDefinition> = {
  Plains: card('Plains', ['Land']),
  'Grizzly Bears': card('Grizzly Bears', ['Creature'], 2, 2),
  Counterspell: card('Counterspell', ['Instant']),
  Murder: card('Murder', ['Instant']),
  Shock: card('Shock', ['Instant']),
};

const newGame = () =>
  createGame(
    [
      { id: 'theo', name: 'Theo' },
      { id: 'melissa', name: 'Melissa' },
    ],
    cards,
  );

let n = 0;
const said = (step: TimelineEntry['step'], player: string, action: InterpretedGameAction, response = false): TimelineEntry => ({
  step,
  player,
  action,
  from: [`s${++n}`],
  ...(response ? { response } : {}),
});
const timeline = (...entries: TimelineEntry[]): InterpretedTimeline => ({ entries, questions: [] });
const zombies = (count: number): InterpretedGameAction => ({ type: 'createToken', token: 'Zombie', count, definition: { types: ['Creature'], power: 2, toughness: 2 } });

/** A board where earlier turns already happened: the given name-based entries, replayed and taken as the new turn's start. */
function boardAfter(...entries: TimelineEntry[]): GameState {
  const start = newGame();
  const { timeline: resolved } = resolveTimeline(start, timeline(...entries));
  const state = replayTurn(start, resolved).state;
  return { ...state, turn: { ...state.turn, number: state.turn.number + 1 } };
}

describe('resolveTimeline', () => {
  it('resolves a creature cast this turn when it attacks later in the turn', () => {
    const start = newGame();
    const result = resolveTimeline(
      start,
      timeline(
        said('main1', 'theo', { type: 'cast', card: 'Grizzly Bears' }),
        said('declareAttackers', 'theo', { type: 'attack', attacks: [{ attacker: { card: 'grizzly bears' }, target: 'melissa' }] }),
        said('declareBlockers', 'melissa', { type: 'noBlock' }),
      ),
    );
    expect(result.questions).toEqual([]);
    const attack = result.timeline[1]?.gameAction;
    expect(attack).toMatchObject({ type: 'attack', attacks: [{ target: 'melissa' }] });
    const bears = Object.values(replayTurn(start, result.timeline, { currentStep: 'main1' }).state.permanents)[0];
    expect(attack).toEqual({ type: 'attack', attacks: [{ attackerId: bears?.id, target: 'melissa' }] });
  });

  it('places entries in Step order, whatever order the interpreter listed them in', () => {
    const result = resolveTimeline(
      newGame(),
      timeline(
        said('declareAttackers', 'theo', { type: 'attack', attacks: [{ attacker: { card: 'Grizzly Bears' }, target: 'melissa' }] }),
        said('main1', 'theo', { type: 'cast', card: 'Grizzly Bears' }),
      ),
    );
    expect(result.questions).toEqual([]);
    expect(result.timeline.map((e) => e.step)).toEqual(['main1', 'declareAttackers']);
  });

  it('names different objects when one action names the same card twice', () => {
    const start = boardAfter(said('main1', 'theo', zombies(2)));
    const result = resolveTimeline(
      start,
      timeline(
        said('declareAttackers', 'theo', {
          type: 'attack',
          attacks: [
            { attacker: { card: 'Zombie' }, target: 'melissa' },
            { attacker: { card: 'Zombie' }, target: 'melissa' },
          ],
        }),
      ),
    );
    expect(result.questions).toEqual([]);
    const action = result.timeline[0]?.gameAction;
    if (action?.type !== 'attack') throw new Error('expected an attack');
    expect(new Set(action.attacks.map((a) => a.attackerId)).size).toBe(2);
  });

  it('treats identical copies as interchangeable instead of asking', () => {
    const start = boardAfter(said('main1', 'theo', zombies(2)));
    const result = resolveTimeline(start, timeline(said('main1', 'theo', { type: 'tap', object: { card: 'Zombie' } })));
    expect(result.questions).toEqual([]);
    expect(result.timeline).toHaveLength(1);
  });

  it('picks the only copy that can do the action (ADR 0044)', () => {
    const start = boardAfter(said('main1', 'theo', zombies(2)));
    const result = resolveTimeline(
      start,
      timeline(
        said('main1', 'theo', { type: 'tap', object: { card: 'Zombie' } }),
        said('declareAttackers', 'theo', { type: 'attack', attacks: [{ attacker: { card: 'Zombie' }, target: 'melissa' }] }),
      ),
    );
    expect(result.questions).toEqual([]);
    const tapped = result.timeline[0]?.gameAction;
    const attack = result.timeline[1]?.gameAction;
    if (tapped?.type !== 'tap' || attack?.type !== 'attack') throw new Error('expected a tap then an attack');
    expect(attack.attacks[0]?.attackerId).not.toBe(tapped.permanentId);
  });

  it('asks which one when copies still differ, and leaves the entry out', () => {
    const start = boardAfter(said('main1', 'theo', zombies(2)));
    const someZombie = Object.values(start.permanents)[0];
    const marked: GameState = { ...start, permanents: { ...start.permanents, [someZombie!.id]: { ...someZombie!, counters: { '+1/+1': 1 } } } };
    const attack = said('declareAttackers', 'theo', { type: 'attack', attacks: [{ attacker: { card: 'Zombie' }, target: 'melissa' }] });
    const result = resolveTimeline(marked, timeline(attack));
    expect(result.timeline).toEqual([]);
    expect(result.questions).toEqual([{ kind: 'chooseObjects', askPlayer: 'theo', text: 'Which Zombie?', about: attack.from }]);
  });

  it('asks the speaker when the named card is not on the board, and keeps resolving the rest (ADR 0044)', () => {
    const murder = said('main1', 'theo', {
      type: 'cast',
      card: 'Murder',
      targets: [{ card: 'Serra Angel', controller: 'melissa' }],
      effects: [{ type: 'move', object: { card: 'Serra Angel', controller: 'melissa' }, to: 'graveyard', how: 'destroy' }],
    });
    const result = resolveTimeline(newGame(), timeline(murder, said('main1', 'theo', { type: 'life', player: 'melissa', delta: -2 })));
    expect(result.questions).toEqual([
      { kind: 'chooseObjects', askPlayer: 'theo', text: "I don't see Serra Angel controlled by Melissa on the board. Which card did you mean?", about: murder.from },
    ]);
    expect(result.timeline).toEqual([expect.objectContaining({ gameAction: { type: 'life', playerId: 'melissa', delta: -2 } })]);
  });

  it('drops questions the players dismissed, whether the interpreter or the resolver asks them (ADR 0147)', () => {
    const murder = said('main1', 'theo', { type: 'cast', card: 'Murder', targets: [{ card: 'Serra Angel' }] });
    const asked = { kind: 'yesNo' as const, askPlayer: 'theo', text: 'Did you pay 2?', about: ['s99'] };
    const read = { ...timeline(murder), questions: [asked] };
    const dismissed = [
      { kind: 'chooseObjects' as const, askPlayer: 'theo', text: 'Which card did you mean?', about: murder.from },
      { ...asked, text: 'Did you pay two?' },
    ];
    expect(resolveTimeline(newGame(), read).questions).toHaveLength(2);
    expect(resolveTimeline(newGame(), read, { dismissed }).questions).toEqual([]);
  });

  it('uses the controller to tell copies apart, and asks when it is missing', () => {
    const start = boardAfter(said('main1', 'theo', { type: 'cast', card: 'Grizzly Bears' }), said('main1', 'melissa', { type: 'cast', card: 'Grizzly Bears' }));
    const theirs = resolveTimeline(start, timeline(said('main1', 'theo', { type: 'modify', object: { card: 'Grizzly Bears', controller: 'melissa' }, power: 1, toughness: 1, until: 'endOfTurn' })));
    const melissasBears = Object.values(start.permanents).find((p) => p.controllerId === 'melissa');
    expect(theirs.timeline[0]?.gameAction).toMatchObject({ permanentId: melissasBears?.id });

    const either = resolveTimeline(start, timeline(said('main1', 'theo', { type: 'modify', object: { card: 'Grizzly Bears' }, power: 1, toughness: 1, until: 'endOfTurn' })));
    expect(either.questions).toEqual([expect.objectContaining({ kind: 'chooseObjects', text: 'Which Grizzly Bears?' })]);
  });

  it('finds a spell on the Stack for a Response that counters it', () => {
    const start = newGame();
    const result = resolveTimeline(
      start,
      timeline(
        said('main1', 'theo', { type: 'cast', card: 'Grizzly Bears' }),
        said(
          'main1',
          'melissa',
          { type: 'cast', card: 'Counterspell', targets: [{ card: 'Grizzly Bears' }], effects: [{ type: 'counter', spell: { card: 'Grizzly Bears' } }] },
          true,
        ),
      ),
    );
    expect(result.questions).toEqual([]);
    const after = replayTurn(start, result.timeline).state;
    expect(Object.values(after.permanents).some((p) => p.card === 'Grizzly Bears')).toBe(false);
    expect(after.graveyards.theo).toContain('Grizzly Bears');
  });

  it("uses a spell's own Stack item as the source of the damage it deals", () => {
    const start = boardAfter(said('main1', 'melissa', { type: 'cast', card: 'Grizzly Bears' }));
    const result = resolveTimeline(
      start,
      timeline(
        said('main1', 'theo', {
          type: 'cast',
          card: 'Shock',
          targets: [{ card: 'Grizzly Bears' }],
          effects: [{ type: 'damage', source: { card: 'Shock' }, recipient: { card: 'Grizzly Bears' }, amount: 2 }],
        }),
      ),
    );
    expect(result.questions).toEqual([]);
    const after = replayTurn(start, result.timeline).state;
    expect(after.graveyards.melissa).toContain('Grizzly Bears');
    expect(result.timeline[0]?.gameAction).toMatchObject({ effects: [{ sourceId: `k${start.nextIds.stackItem}` }] });
  });

  it('asks who is meant when a player id is unknown', () => {
    const result = resolveTimeline(newGame(), timeline(said('main1', 'theo', { type: 'life', player: 'michael', delta: -1 })));
    expect(result.questions).toEqual([expect.objectContaining({ kind: 'choosePlayers', askPlayer: 'theo' })]);
  });

  it("keeps the interpreter's own questions and doesn't repeat one the resolver would ask", () => {
    const attack = said('declareAttackers', 'theo', { type: 'attack', attacks: [{ attacker: { card: 'Serra Angel' }, target: 'melissa' }] });
    const own = { kind: 'chooseObjects' as const, askPlayer: 'theo', text: 'Did you say Serra Angel?', about: attack.from };
    const result = resolveTimeline(newGame(), { entries: [attack], questions: [own] });
    expect(result.questions).toEqual([own]);
  });
});

describe('resolveTimeline with tapped entries (ADR 0065)', () => {
  const tap = (step: TimelineEntry['step'], delta: number, afterStatements: number) => ({
    entry: { step, playerId: 'melissa', gameAction: { type: 'life' as const, playerId: 'melissa', delta }, from: [] },
    afterStatements,
  });
  const at = (id: string, step: TimelineEntry['step'], action: InterpretedGameAction): TimelineEntry => ({ step, player: 'theo', action, from: [id] });
  const ids = ['s1', 's2', 's3'];
  const kinds = (r: ReturnType<typeof resolveTimeline>) => r.timeline.map((e) => (e.gameAction.type === 'life' ? `life ${e.gameAction.delta}` : e.gameAction.type));

  it('keeps a tap that nobody mentions', () => {
    const r = resolveTimeline(newGame(), timeline(), { pinned: [tap('main1', -3, 0)], statementIds: [] });
    expect(kinds(r)).toEqual(['life -3']);
  });

  it('places a tap among the interpreted entries by when it was tapped, within its Step', () => {
    const r = resolveTimeline(
      newGame(),
      timeline(at('s1', 'main1', { type: 'playLand', card: 'Plains' }), at('s3', 'main1', { type: 'cast', card: 'Grizzly Bears' })),
      { pinned: [tap('main1', -2, 2)], statementIds: ids },
    );
    expect(kinds(r)).toEqual(['playLand', 'life -2', 'cast']);
  });

  it('keeps each entry in its Step, whatever the tap order', () => {
    const r = resolveTimeline(
      newGame(),
      timeline(at('s1', 'upkeep', { type: 'life', player: 'theo', delta: -1 }), at('s2', 'main2', { type: 'playLand', card: 'Plains' })),
      { pinned: [tap('main1', -4, 2)], statementIds: ids },
    );
    expect(kinds(r)).toEqual(['life -1', 'life -4', 'playLand']);
  });

  it('replays to the right board: the tap and the reading both count', () => {
    const start = newGame();
    const r = resolveTimeline(start, timeline(at('s1', 'main1', { type: 'life', player: 'melissa', delta: -5 })), { pinned: [tap('main1', -3, 1)], statementIds: ids });
    expect(replayTurn(start, r.timeline, { currentStep: 'main1' }).state.players.melissa!.life).toBe(32);
  });
});

describe('players named instead of by id', () => {
  const seated = (...names: string[]) => createGame(names.map((name, i) => ({ id: `p${i + 1}`, name })), cards);

  it("reads a player's name as that player when only one player has it", () => {
    const { timeline: resolved, questions } = resolveTimeline(
      seated('Melissa', 'Theo'),
      timeline(
        said('main1', 'p1', { type: 'playLand', card: 'Plains' }),
        said('main1', 'p1', { type: 'tap', object: { card: 'Plains', controller: 'melissa' } }),
        said('main1', 'Melissa', { type: 'life', player: 'theo', delta: -3 }),
      ),
    );
    expect(questions).toEqual([]);
    expect(resolved.map((e) => [e.playerId, e.gameAction.type])).toEqual([
      ['p1', 'playLand'],
      ['p1', 'tap'],
      ['p1', 'life'],
    ]);
    expect(resolved[2]!.gameAction).toMatchObject({ playerId: 'p2', delta: -3 });
  });

  it('still asks when two players share the name', () => {
    const { questions } = resolveTimeline(seated('Sam', 'Sam'), timeline(said('main1', 'p1', { type: 'life', player: 'sam', delta: -3 })));
    expect(questions).toMatchObject([{ kind: 'choosePlayers', text: 'Who is "sam"?' }]);
  });
});

describe("card names in the game's Decks (ADR 0121)", () => {
  const deckCards: Record<string, CardDefinition> = {
    "Akroma's Memorial": card("Akroma's Memorial", ['Artifact']),
    'Brightclimb Pathway // Grimclimb Pathway': {
      ...card('Brightclimb Pathway // Grimclimb Pathway', ['Land']),
      faces: [
        { name: 'Brightclimb Pathway', types: ['Land'] },
        { name: 'Grimclimb Pathway', types: ['Land'] },
      ],
    },
    'Delver of Secrets // Insectile Aberration': {
      ...card('Delver of Secrets // Insectile Aberration', ['Creature'], 1, 1),
      faces: [
        { name: 'Delver of Secrets', types: ['Creature'], power: 1, toughness: 1 },
        { name: 'Insectile Aberration', types: ['Creature'], power: 3, toughness: 2 },
      ],
    },
  };
  const game = () => createGame([{ id: 'theo', name: 'Theo' }, { id: 'melissa', name: 'Melissa' }], deckCards);

  it("records a cast or a land under the game's exact name, whatever the case or punctuation, or a face's name", () => {
    const { timeline: resolved } = resolveTimeline(
      game(),
      timeline(
        said('main1', 'theo', { type: 'cast', card: 'akromas memorial' }),
        said('main1', 'theo', { type: 'playLand', card: 'Grimclimb Pathway' }),
      ),
    );
    expect(resolved.map((e) => e.gameAction)).toEqual([
      { type: 'cast', card: "Akroma's Memorial" },
      { type: 'playLand', card: 'Brightclimb Pathway // Grimclimb Pathway' },
    ]);
  });

  it("finds a permanent by either face's name", () => {
    const { timeline: resolved, questions } = resolveTimeline(
      game(),
      timeline(
        said('main1', 'theo', { type: 'cast', card: 'Delver of Secrets' }),
        said('declareAttackers', 'theo', { type: 'attack', attacks: [{ attacker: { card: 'Insectile Aberration' }, target: 'melissa' }] }),
      ),
    );
    expect(questions).toEqual([]);
    expect(resolved[1]!.gameAction).toMatchObject({ type: 'attack', attacks: [{ attackerId: 'p1', target: 'melissa' }] });
  });

  it('keeps a name that matches no card in the game, for the engine to flag', () => {
    const { timeline: resolved } = resolveTimeline(game(), timeline(said('main1', 'theo', { type: 'cast', card: 'Black Lotus' })));
    expect(resolved[0]!.gameAction).toEqual({ type: 'cast', card: 'Black Lotus' });
  });
});
