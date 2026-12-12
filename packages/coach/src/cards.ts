import { reminderTexts, type ArenaCardData } from '@onthestack/cards';
import { CARD_METADATA_SCRIPT, EXTRACTOR } from './paths.js';
import { runPython } from './python.js';
import { readScryfallCache } from './scryfall.js';

export interface ArenaCard {
  grpId: number;
  name: string;
  manaCost: string;
  power: string | null;
  toughness: string | null;
  loyalty?: string | null;
  abilityTexts: string[];
}

/** Arena stores costs like 'o2oWoW'; shows them as {2}{W}{W}. */
export function manaSymbols(cost: string): string {
  if (!cost.startsWith('o')) return cost;
  return cost
    .split('o')
    .filter(Boolean)
    .map((part) => `{${part}}`)
    .join('');
}

/** Rules text writes symbols the same way inside braces: '{oT}' is {T}, '{2oB}' is {2}{B}. */
function rulesText(text: string, name: string): string {
  return text
    .trim()
    .replace(/\{([0-9A-Zo/]*o[0-9A-Zo/]*)\}/g, (_, inner: string) => manaSymbols(inner.startsWith('o') ? inner : `o${inner}`))
    .replace(/<\/?(?:i|b|nobr)>/g, '')
    .replace(/CARDNAME/g, name);
}

/**
 * Arena's text is the card as Arena plays it, including rebalanced digital cards. Scryfall adds
 * what Arena's database lacks: the type line, and reminder text for keywords Arena prints bare,
 * such as "Warp {W}" (ADR 0170).
 */
function describe(card: ArenaCard, scryfall?: ArenaCardData): string {
  const bits: string[] = [];
  if (card.manaCost) bits.push(manaSymbols(card.manaCost));
  if (scryfall?.type_line) bits.push(scryfall.type_line);
  if (card.power && card.toughness) bits.push(`${card.power}/${card.toughness}`);
  if (card.loyalty) bits.push(`Loyalty ${card.loyalty}`);
  let text = card.abilityTexts.map((t) => rulesText(t, card.name)).join(' ');
  if (!text && scryfall?.oracle_text) text = scryfall.oracle_text.replace(/\n/g, ' ');
  const reminders = scryfall ? reminderTexts(scryfall).filter((r) => !text.includes(r)) : [];
  if (reminders.length) text = [text, ...reminders.map((r) => `(${r})`)].join(' ');
  if (text) bits.push(text);
  return bits.join(' | ');
}

/** Card rules text from Arena's own card database, so Claude doesn't guess at new cards. */
export class CardReference {
  private readonly byName = new Map<string, string>();
  private readonly nameByGrp = new Map<number, string>();
  private readonly costByName = new Map<string, string>();
  private readonly oracleIdByGrp = new Map<number, string>();
  private readonly withScryfall = new Set<string>();

  constructor(cards: ArenaCard[] = [], scryfall: ArenaCardData[] = []) {
    const scryfallByGrp = new Map(scryfall.map((c) => [c.arena_id, c]));
    for (const card of cards) {
      if (!card.name) continue;
      this.nameByGrp.set(card.grpId, card.name);
      const extra = scryfallByGrp.get(card.grpId);
      if (extra?.oracle_id) this.oracleIdByGrp.set(card.grpId, extra.oracle_id);
      if (!this.byName.has(card.name) || (extra && !this.withScryfall.has(card.name))) {
        this.byName.set(card.name, describe(card, extra));
        if (extra) this.withScryfall.add(card.name);
      }
      if (card.manaCost && !this.costByName.has(card.name)) this.costByName.set(card.name, card.manaCost);
    }
  }

  /** Arena's card database, joined with Scryfall's cached Arena printings when there are any. */
  static async load(carddb: string, scryfall = readScryfallCache()?.cards ?? []): Promise<CardReference> {
    const result = await runPython([CARD_METADATA_SCRIPT, EXTRACTOR, carddb]);
    if (result.code !== 0) {
      throw new Error(`Couldn't read Arena's card database:\n${result.stderr.slice(-2000)}`);
    }
    return new CardReference(JSON.parse(result.stdout) as ArenaCard[], scryfall);
  }

  get size(): number {
    return this.nameByGrp.size;
  }

  /** Arena's compact mana cost ('o1oW'), if the card has one. */
  costOf(name: string): string | undefined {
    return this.costByName.get(name);
  }

  /** Scryfall's Oracle ID for an Arena card, the key the companion uses (ADR 0170). */
  oracleIdOf(grpId: number): string | undefined {
    return this.oracleIdByGrp.get(grpId);
  }

  nameOf(grpId: number): string | undefined {
    return this.nameByGrp.get(grpId);
  }

  /** The card's cost, size and rules text as linesFor shows it. */
  textOf(name: string): string | undefined {
    return this.byName.get(name);
  }

  linesFor(names: Iterable<string>): string {
    const out: string[] = [];
    for (const name of names) {
      const description = this.byName.get(name);
      if (description) out.push(`- ${name}: ${description}`);
    }
    return out.join('\n');
  }

  /** '- 4x Name: rules text' lines for a deck given as Arena card ids. */
  decklist(grpIds: number[]): string {
    const counts = new Map<string, number>();
    for (const grpId of grpIds) {
      const name = this.nameByGrp.get(grpId) ?? `Unknown card ${grpId}`;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts]
      .map(([name, n]) => {
        const description = this.byName.get(name);
        return `- ${n}x ${name}${description ? `: ${description}` : ''}`;
      })
      .join('\n');
  }

  namesIn(text: string): string[] {
    return [...this.byName.keys()].filter((name) => name.length > 2 && text.includes(name));
  }
}
