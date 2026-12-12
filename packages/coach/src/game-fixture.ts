import type { GameState, Permanent, PlayerState, Side, StackItem } from './game.js';

// Builders for tests: a game state with only the parts a test cares about.
let nextId = 1000;

export function permanent(name: string, controller: Side, extra: Partial<Permanent> = {}): Permanent {
  const types = extra.types ?? ['Creature'];
  const power = extra.power ?? (types.includes('Creature') ? 2 : null);
  const toughness = extra.toughness ?? (types.includes('Creature') ? 2 : null);
  return {
    id: nextId++,
    grpId: 1,
    name,
    controller,
    owner: controller,
    token: false,
    types,
    subtypes: [],
    tapped: false,
    summoningSick: false,
    power,
    toughness,
    loyalty: null,
    keywords: [],
    counters: {},
    attachedTo: null,
    attacking: null,
    blocking: [],
    label: power !== null ? `${name} (${power}/${toughness})` : name,
    ...extra,
  };
}

export const land = (name: string, controller: Side, extra: Partial<Permanent> = {}) =>
  permanent(name, controller, { types: ['Land'], ...extra });

export function spell(name: string, controller: Side, extra: Partial<StackItem> = {}): StackItem {
  return { id: nextId++, grpId: 1, name, controller, kind: 'spell', sourceId: null, ...extra };
}

export function player(extra: Partial<PlayerState> = {}): PlayerState {
  return { life: 20, handCount: extra.hand?.length ?? 0, hand: [], library: 40, graveyard: [], exile: [], command: [], revealed: [], availableMana: null, ...extra };
}

export const cards = (...names: string[]) => names.map((name) => ({ id: nextId++, grpId: 1, name }));

export function game(extra: Partial<GameState> = {}): GameState {
  return {
    version: 1,
    matchId: 'match-1',
    game: 1,
    gameNumber: 1,
    eventId: 'Ladder',
    deck: [],
    turn: 5,
    phase: 'pre_combat_main',
    active: 'me',
    priority: 'me',
    players: { me: player(), opponent: player() },
    battlefield: [],
    stack: [],
    missedUpdateTurns: [],
    choice: null,
    result: null,
    ...extra,
  };
}
