import type { CardReference } from './cards.js';
import { boardEntries, splitTopLevel, type BoardEntry } from './opponent.js';
import type { Snapshot } from './state.js';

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

/** The parser's compact cost ('2WB'); X counts as 0. */
export function parseCost(cost: string): Cost {
  const generic = Number(/^\d+/.exec(cost)?.[0] ?? 0);
  return { generic, colored: [...cost.replace(/^\d+/, '')].filter((c) => 'WUBRGC'.includes(c)) };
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

interface HandCard {
  name: string;
  cost: string | null;
}

function hand(snap: Snapshot): HandCard[] {
  const line = snap.text.split('\n').find((l) => l.startsWith('ME life='));
  const braced = /\{(.*)\}\s*$/.exec(line ?? '')?.[1] ?? '';
  return splitTopLevel(braced).flatMap((part) => {
    const name = part.replace(/^\d+x /, '').replace(/\s*\[.*$/, '').trim();
    const cost = /\[cost ([^\]]+)\]/.exec(part)?.[1] ?? null;
    return name && name !== '-' ? [{ name, cost }] : [];
  });
}

function power(entry: BoardEntry): number {
  return Number(/^(-?\d+)\//.exec(entry.details[0] ?? '')?.[1] ?? 0);
}

const has = (entry: BoardEntry, keyword: string) => entry.details.some((d) => d.split(/;\s*/).includes(keyword));
const total = (entries: BoardEntry[]) => entries.reduce((sum, e) => sum + power(e) * e.count, 0);
const count = (entries: BoardEntry[]) => entries.reduce((sum, e) => sum + e.count, 0);

function life(snap: Snapshot, who: 'ME' | 'OPP'): number | null {
  const value = Number(snap.life[who]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Sums the model would otherwise do in its head: untapped mana, what it can cast, and each
 * side's attacking power against the other's life. It ignores tricks, abilities and combat
 * keywords other than flying and reach, so it's a floor to reason from, not the answer.
 */
export function boardFacts(snap: Snapshot, cards: CardReference): string[] {
  const facts: string[] = [];
  const lands = boardEntries(snap, 'ME', 'land').filter((e) => !e.tapped);
  const sources: string[][] = [];
  const described: string[] = [];
  for (const land of lands) {
    const colors = landColors(land.name, cards);
    for (let i = 0; i < land.count; i += 1) sources.push(colors);
    described.push(`${land.count > 1 ? `${land.count}x ` : ''}${land.name}: ${colors.join('/') || '?'}`);
  }
  facts.push(`Your untapped mana: ${sources.length}${described.length ? ` (${described.join('; ')})` : ''}.`);

  const spells = hand(snap).filter((c) => c.cost);
  if (spells.length) {
    const castable = new Set<string>();
    const not = new Map<string, string>();
    for (const card of spells) {
      if (canPay(parseCost(card.cost ?? ''), sources)) castable.add(card.name);
      else not.set(card.name, card.cost ?? '');
    }
    const castText = castable.size ? [...castable].join(', ') : 'nothing';
    const notText = not.size ? ` Not castable: ${[...not].map(([name, cost]) => `${name} (${cost})`).join(', ')}.` : '';
    facts.push(`Castable with it: ${castText}.${notText}`);
  }

  const mine = boardEntries(snap, 'ME', 'creature');
  const theirs = boardEntries(snap, 'OPP', 'creature');
  const myLife = life(snap, 'ME');
  const theirLife = life(snap, 'OPP');
  const attackers = mine.filter((e) => !e.tapped && !e.details.includes('summoning sick'));
  const attackPower = total(attackers);
  const flying = total(attackers.filter((e) => has(e, 'flying')));
  const blockers = theirs.filter((e) => !e.tapped && !has(e, "can't block"));
  const airBlockers = blockers.filter((e) => has(e, 'flying') || has(e, 'reach'));
  const lethal = theirLife !== null && attackPower >= theirLife ? ': lethal if unblocked' : '';
  facts.push(
    `Your creatures that can attack now: ${attackPower} power (${flying} flying) against their ${theirLife ?? '?'} life${lethal}. ` +
      `Their untapped creatures that could block: ${count(blockers)} (${count(airBlockers)} with flying or reach).`,
  );
  const theirPower = total(theirs);
  const theirFlying = total(theirs.filter((e) => has(e, 'flying')));
  const danger = myLife !== null && theirPower >= myLife ? ': lethal next turn if none of it is blocked' : '';
  facts.push(`Their creatures: ${theirPower} power (${theirFlying} flying) against your ${myLife ?? '?'} life${danger}.`);
  return facts;
}
