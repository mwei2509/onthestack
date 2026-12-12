import { existsSync, readFileSync } from 'node:fs';

/** The vendored parser's --live-state-json snapshot (ADR 0166). */
export type Side = 'me' | 'opponent';

export interface CardRef {
  id: number;
  /** null when the card is face down to the player. */
  grpId: number | null;
  name: string;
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
