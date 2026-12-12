import { gameKey, type GameState } from './game.js';

export type DecisionKind = 'mulligan' | 'main_phase' | 'blocks' | 'choice';

/** The moments the player has a real choice; the opponent's plays are reported separately. */
export function decisionPoint(game: GameState): DecisionKind | null {
  // Arena waits for her pick whoever holds priority, often in the middle of the opponent's spell.
  if (game.choice) return 'choice';
  if (game.turn === 0 && (game.players.me?.handCount ?? 0) > 0) return 'mulligan';
  if (game.priority !== 'me') return null;
  if (game.active === 'me' && game.phase === 'pre_combat_main' && game.stack.length === 0) return 'main_phase';
  if (game.active === 'opponent' && game.phase === 'declare_blockers') return 'blocks';
  return null;
}

export function decisionKey(game: GameState, kind: DecisionKind): string {
  const choice = kind === 'choice' && game.choice ? `/${game.choice.options.map((o) => o.id).join(',')}` : '';
  return `${gameKey(game)}/${game.turn}/${kind}${choice}`;
}
