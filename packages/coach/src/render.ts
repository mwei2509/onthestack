import type { CardReference } from './cards.js';
import { isCreature, isLand, permanentsOf, type CardRef, type GameState, type Permanent, type Side } from './game.js';

const PHASES: Record<string, string> = {
  setup: 'the start of the game',
  untap: 'untap step',
  upkeep: 'upkeep',
  draw: 'draw step',
  pre_combat_main: 'pre-combat main phase',
  beginning_of_combat: 'beginning of combat',
  declare_attackers: 'declare attackers step',
  declare_blockers: 'declare blockers step',
  first_strike_combat_damage: 'first-strike damage step',
  combat_damage: 'combat damage step',
  end_of_combat: 'end of combat',
  postcombat_main: 'post-combat main phase',
  end: 'end step',
  cleanup: 'cleanup',
};

const whose = (side: Side | null) => (side === 'me' ? 'your' : side === 'opponent' ? "the opponent's" : "someone's");

/** '2x Erode; Swamp', counting repeats; hidden cards as a count. */
function names(cards: CardRef[], cost?: (name: string) => string): string {
  if (!cards.length) return 'none';
  const counts = new Map<string, number>();
  for (const card of cards) counts.set(card.name, (counts.get(card.name) ?? 0) + 1);
  return [...counts]
    .map(([name, n]) => `${n > 1 ? `${n}x ` : ''}${name}${cost?.(name) ?? ''}`)
    .join('; ');
}

function permanent(p: Permanent, game: GameState): string {
  const notes: string[] = [];
  if (p.token && !p.label.startsWith('Token')) notes.push('token');
  if (p.tapped) notes.push('tapped');
  if (p.loyalty !== null) notes.push(`loyalty ${p.loyalty}`);
  if (p.attacking) {
    const target = 'id' in p.attacking ? game.battlefield.find((q) => q.id === (p.attacking as { id: number }).id)?.name : null;
    notes.push(`attacking ${target ?? ('player' in p.attacking && p.attacking.player === 'me' ? 'you' : 'the opponent')}`);
  }
  for (const id of p.blocking) notes.push(`blocking ${game.battlefield.find((q) => q.id === id)?.name ?? 'an attacker'}`);
  return `${p.label}${notes.length ? ` [${notes.join(', ')}]` : ''}`;
}

function battlefield(game: GameState, side: Side): string[] {
  const all = permanentsOf(game, side);
  const groups: [string, Permanent[]][] = [
    ['Lands', all.filter(isLand)],
    ['Creatures', all.filter((p) => isCreature(p) && !isLand(p))],
    ['Planeswalkers', all.filter((p) => p.types.includes('Planeswalker'))],
    ['Other', all.filter((p) => !isLand(p) && !isCreature(p) && !p.types.includes('Planeswalker'))],
  ];
  const lines = groups.filter(([, ps]) => ps.length).map(([title, ps]) => `  ${title}: ${ps.map((p) => permanent(p, game)).join('; ')}`);
  return lines.length ? lines : ['  none'];
}

/** The game as Claude reads it, written from the structured snapshot. */
export function renderGame(game: GameState, cards: CardReference): string {
  const me = game.players.me;
  const opp = game.players.opponent;
  const cost = (name: string) => {
    const raw = cards.costOf(name);
    return raw ? ` ${raw.split('o').filter(Boolean).map((p) => `{${p}}`).join('')}` : '';
  };
  const lines = [
    `Turn ${game.turn}, ${whose(game.active)} ${PHASES[game.phase] ?? game.phase.replace(/_/g, ' ')}. ${game.priority === 'me' ? 'You have priority.' : game.priority === 'opponent' ? 'The opponent has priority.' : ''}`.trim(),
  ];
  if (me) {
    lines.push(`You: ${me.life ?? '?'} life, ${me.library ?? '?'} cards in library. Hand (${me.handCount}): ${names(me.hand, cost)}.`);
    lines.push('Your battlefield:', ...battlefield(game, 'me'));
    lines.push(`Your graveyard: ${names(me.graveyard)}. Your exile: ${names(me.exile)}.`);
  }
  if (opp) {
    lines.push(`Opponent: ${opp.life ?? '?'} life, ${opp.library ?? '?'} cards in library, ${opp.handCount} cards in hand.`);
    lines.push("Opponent's battlefield:", ...battlefield(game, 'opponent'));
    lines.push(`Opponent's graveyard: ${names(opp.graveyard)}. Opponent's exile: ${names(opp.exile)}.`);
    if (opp.revealed.length) lines.push(`Opponent's hidden cards she has seen (usually in their hand): ${names(opp.revealed)}.`);
  }
  if (game.stack.length) {
    lines.push(`Stack, top first: ${game.stack.map((s) => `${whose(s.controller)} ${s.kind} ${s.name}`).join('; ')}.`);
  }
  if (game.choice) {
    const { min, max, source, options } = game.choice;
    lines.push(`Choice waiting on her, for ${source}: pick ${min === max ? min : `${min}-${max}`} of ${options.map((o) => o.name).join('; ')}.`);
  }
  if (game.missedUpdateTurns.length) {
    lines.push(
      `Missing: Arena left a large update out of its log on turn ${game.missedUpdateTurns.join(', ')}, so some cards' moves (deaths, mills, exiles) may not show. Trust the zone counts, and ask her if the board looks wrong.`,
    );
  }
  return lines.join('\n');
}

/** Every card the game names, for its rules text. */
export function namesInGame(game: GameState): string[] {
  const all: CardRef[] = [...game.battlefield, ...game.stack];
  for (const player of Object.values(game.players)) all.push(...player.hand, ...player.graveyard, ...player.exile, ...player.command, ...player.revealed);
  if (game.choice) all.push(...game.choice.options);
  return [...new Set(all.map((c) => c.name).filter((n) => n && n !== 'unknown card'))];
}
