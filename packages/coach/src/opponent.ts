import { isLand, type GameState } from './game.js';

/**
 * Names what the opponent just played, tracked by Arena's object ids: each spell when it
 * appears on the stack, and any nonland, nontoken permanent that arrived without being seen
 * there. A spell keeps its id when it resolves, so it isn't named again when it lands.
 */
export class OpponentTracker {
  private seen: Set<number> | null = null;

  reset(): void {
    this.seen = null;
  }

  update(game: GameState): string[] {
    const spells = game.stack.filter((s) => s.controller === 'opponent' && s.kind === 'spell');
    const permanents = game.battlefield.filter((p) => p.controller === 'opponent' && !isLand(p) && !p.token);
    if (this.seen === null) {
      this.seen = new Set([...spells, ...permanents].map((c) => c.id));
      return [];
    }
    const played: string[] = [];
    for (const card of [...spells, ...permanents]) {
      if (this.seen.has(card.id)) continue;
      this.seen.add(card.id);
      played.push(card.name);
    }
    return played;
  }
}
