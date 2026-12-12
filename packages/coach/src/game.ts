import { existsSync, readFileSync } from 'node:fs';

/**
 * The vendored parser's --live-state-json snapshot (ADR 0168). It describes a game of Magic
 * rather than of Arena (ADR 0170): Arena's ids and queue are optional, and players are
 * keyed by side, with room for more seats.
 */
export type Side = 'me' | 'opponent';

export interface CardRef {
  id: number;
  /** Arena's card id; null when the card is face down to the player. */
  grpId: number | null;
  name: string;
  /** Scryfall's Oracle ID, added by the coach when its card cache knows the card (ADR 0170). */
  oracleId?: string;
}

export interface Permanent extends CardRef {
  controller: Side | null;
  owner: Side | null;
  token: boolean;
  types: string[];
  subtypes: string[];
  tapped: boolean;
  summoningSick: boolean;
  power: number | null;
  toughness: number | null;
  loyalty: number | null;
  keywords: string[];
  counters: Record<string, number>;
  attachedTo: number | null;
  attacking: { player: Side | null } | { id: number } | null;
  blocking: number[];
  /** The parser's own readable description, with counters, effects and attachments. */
  label: string;
}

export interface StackItem extends CardRef {
  controller: Side | null;
  kind: 'spell' | 'ability';
  sourceId: number | null;
}

export interface PlayerState {
  life: number | null;
  handCount: number;
  hand: CardRef[];
  library: number | null;
  graveyard: CardRef[];
  exile: CardRef[];
  command: CardRef[];
  /** Hidden cards of this player's that she has seen, such as a card they tutored. */
  revealed: CardRef[];
  availableMana: string | null;
}

export interface GameState {
  version: 1;
  matchId: string;
  game: number;
  gameNumber: number | null;
  eventId: string | null;
  deck: number[];
  turn: number;
  phase: string;
  active: Side | null;
  priority: Side | null;
  players: Partial<Record<Side, PlayerState>>;
  battlefield: Permanent[];
  stack: StackItem[];
  missedUpdateTurns: number[];
  /** A choice between cards Arena is waiting for her to make, e.g. for Extrapolate the Impossible. */
  choice: { source: string; min: number; max: number; options: CardRef[] } | null;
  result: { winner: Side | null; reason: string | null } | null;
}

export function readGame(path: string): GameState | null {
  if (!existsSync(path)) return null;
  try {
    const game = JSON.parse(readFileSync(path, 'utf8')) as GameState;
    return game.version === 1 ? game : null;
  } catch {
    // The parser replaces the file atomically, but a half-written file from an older run can linger.
    return null;
  }
}

/** One key per game; a best-of-three's games share a match id. */
export function gameKey(game: GameState): string {
  return `${game.matchId}/${game.gameNumber ?? game.game}`;
}

export const isCreature = (p: Permanent) => p.types.includes('Creature');
export const isLand = (p: Permanent) => p.types.includes('Land');
export const permanentsOf = (game: GameState, side: Side) => game.battlefield.filter((p) => p.controller === side);

/**
 * The snapshot with each card's Scryfall Oracle ID where it's known, the key the companion
 * uses for cards (ADR 0170). Arena's ids stay alongside.
 */
export function withOracleIds(game: GameState, oracleIdOf: (grpId: number) => string | undefined): GameState {
  const tag = <T extends CardRef>(card: T): T & { oracleId?: string } => {
    const oracleId = card.grpId === null ? undefined : oracleIdOf(card.grpId);
    return oracleId ? { ...card, oracleId } : card;
  };
  const players: GameState['players'] = {};
  for (const [side, p] of Object.entries(game.players) as [Side, PlayerState][]) {
    players[side] = { ...p, hand: p.hand.map(tag), graveyard: p.graveyard.map(tag), exile: p.exile.map(tag), command: p.command.map(tag), revealed: p.revealed.map(tag) };
  }
  return {
    ...game,
    players,
    battlefield: game.battlefield.map(tag),
    stack: game.stack.map(tag),
    choice: game.choice ? { ...game.choice, options: game.choice.options.map(tag) } : null,
  };
}
