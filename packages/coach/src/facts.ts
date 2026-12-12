import type { CardReference } from './cards.js';
import { isCreature, isLand, permanentsOf, type GameState, type Permanent } from './game.js';

const COLORS = ['W', 'U', 'B', 'R', 'G'];
const BASICS: Record<string, string> = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G', Wastes: 'C' };

/** The colours one land's mana abilities can make (C for colourless). */
export function landColors(name: string, cards: CardReference): string[] {
  const basic = BASICS[name];
  if (basic) return [basic];
  const text = cards.textOf(name) ?? '';
  const colors: string[] = [];
  for (const [, symbols = ''] of text.matchAll(/Add ((?:\{[WUBRGC]\}(?:,? (?:or )?)?)+)/g)) {
    for (const [, color = ''] of symbols.matchAll(/\{([WUBRGC])\}/g)) if (!colors.includes(color)) colors.push(color);
  }
  if (/Add one mana of any colou?r/.test(text)) for (const color of COLORS) if (!colors.includes(color)) colors.push(color);
  return colors;
}

export interface Cost {
  generic: number;
  colored: string[];
}

/** Arena's compact cost ('o2oWoB'); X counts as 0 and hybrid symbols as their first colour. */
export function parseCost(cost: string): Cost {
  let generic = 0;
  const colored: string[] = [];
  for (const part of cost.split('o').filter(Boolean)) {
    if (/^\d+$/.test(part)) generic += Number(part);
    else if (part !== 'X' && 'WUBRGC'.includes(part[0] ?? '')) colored.push(part[0] ?? '');
  }
  return { generic, colored };
}

/** Whether each source (one mana, from a set of colours) can be matched to the cost. */
export function canPay(cost: Cost, sources: string[][]): boolean {
  if (cost.generic + cost.colored.length > sources.length) return false;
  const assign = (i: number, used: boolean[]): boolean => {
    if (i === cost.colored.length) return true;
    for (let s = 0; s < sources.length; s += 1) {
      if (!used[s] && sources[s]?.includes(cost.colored[i] ?? '')) {
        used[s] = true;
        if (assign(i + 1, used)) return true;
        used[s] = false;
      }
    }
    return false;
  };
  return assign(0, sources.map(() => false));
}

const sum = (permanents: Permanent[]) => permanents.reduce((total, p) => total + (p.power ?? 0), 0);
const flies = (p: Permanent) => p.keywords.includes('flying');

export interface CombatTotals {
  myLife: number | null;
  theirLife: number | null;
  /** Power of her creatures that can attack now. */
  myPower: number;
  myFlying: number;
  blockers: number;
  airBlockers: number;
  /** Power of all their creatures, which untap for their turn. */
  theirPower: number;
  theirFlying: number;
}

export function combatTotals(game: GameState, cards: CardReference): CombatTotals {
  const mine = permanentsOf(game, 'me').filter(isCreature);
  const theirs = permanentsOf(game, 'opponent').filter(isCreature);
  const attackers = mine.filter((p) => !p.tapped && (!p.summoningSick || p.keywords.includes('haste')));
  const blockers = theirs.filter((p) => !p.tapped && !/can't block/.test(cards.textOf(p.name) ?? ''));
  return {
    myLife: game.players.me?.life ?? null,
    theirLife: game.players.opponent?.life ?? null,
    myPower: sum(attackers),
    myFlying: sum(attackers.filter(flies)),
    blockers: blockers.length,
    airBlockers: blockers.filter((p) => flies(p) || p.keywords.includes('reach')).length,
    theirPower: sum(theirs),
    theirFlying: sum(theirs.filter(flies)),
  };
}

/** Lethal on board if nothing is blocked: hers against their life, theirs against hers. */
export function lethalOnBoard(totals: CombatTotals): { mine: boolean; theirs: boolean } {
  return {
    mine: totals.theirLife !== null && totals.myPower > 0 && totals.myPower >= totals.theirLife,
    theirs: totals.myLife !== null && totals.theirPower > 0 && totals.theirPower >= totals.myLife,
  };
}

/**
 * Sums the model would otherwise do in its head: untapped mana, what it can cast, and each
 * side's attacking power against the other's life. It ignores tricks, activated abilities and
 * combat keywords other than flying and reach, so it's a floor to reason from, not the answer.
 */
export function boardFacts(game: GameState, cards: CardReference): string[] {
  const facts: string[] = [];
  const lands = permanentsOf(game, 'me').filter((p) => isLand(p) && !p.tapped);
  const sources = lands.map((land) => landColors(land.name, cards));
  const described = lands.map((land, i) => `${land.name}: ${sources[i]?.join('/') || '?'}`);
  facts.push(`Your untapped mana: ${sources.length}${described.length ? ` (${described.join('; ')})` : ''}.`);

  const castable = new Set<string>();
  const notCastable = new Map<string, string>();
  for (const card of game.players.me?.hand ?? []) {
    const cost = cards.costOf(card.name);
    if (!cost) continue;
    if (canPay(parseCost(cost), sources)) castable.add(card.name);
    else notCastable.set(card.name, cost.split('o').filter(Boolean).map((p) => `{${p}}`).join(''));
  }
  if (castable.size || notCastable.size) {
    const notText = notCastable.size ? ` Not castable: ${[...notCastable].map(([n, c]) => `${n} (${c})`).join(', ')}.` : '';
    facts.push(`Castable with it: ${castable.size ? [...castable].join(', ') : 'nothing'}.${notText}`);
  }

  const t = combatTotals(game, cards);
  const lethal = lethalOnBoard(t);
  facts.push(
    `Your creatures that can attack now: ${t.myPower} power (${t.myFlying} flying) against their ${t.theirLife ?? '?'} life${lethal.mine ? ': lethal if unblocked' : ''}. ` +
      `Their untapped creatures that could block: ${t.blockers} (${t.airBlockers} with flying or reach).`,
  );
  facts.push(
    `Their creatures: ${t.theirPower} power (${t.theirFlying} flying) against your ${t.myLife ?? '?'} life${lethal.theirs ? ': lethal next turn if none of it is blocked' : ''}.`,
  );

  const attacks = game.battlefield.filter((p) => p.controller === 'opponent' && p.attacking);
  if (attacks.length) {
    const targets = new Map<string, number>();
    for (const attacker of attacks) {
      const target = attacker.attacking && 'id' in attacker.attacking
        ? (game.battlefield.find((p) => p.id === (attacker.attacking as { id: number }).id)?.name ?? 'a permanent')
        : 'you';
      targets.set(target, (targets.get(target) ?? 0) + (attacker.power ?? 0));
    }
    facts.push(`Power attacking each target: ${[...targets].map(([t, p]) => `${p} at ${t}`).join('; ')}.`);
  }
  return facts;
}
