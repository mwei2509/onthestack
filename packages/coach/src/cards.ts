import { CARD_METADATA_SCRIPT, EXTRACTOR } from './paths.js';
import { runPython } from './python.js';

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
    .replace(/CARDNAME/g, name);
}

function describe(card: ArenaCard): string {
  const bits: string[] = [];
  if (card.manaCost) bits.push(manaSymbols(card.manaCost));
  if (card.power && card.toughness) bits.push(`${card.power}/${card.toughness}`);
  if (card.loyalty) bits.push(`Loyalty ${card.loyalty}`);
  const text = card.abilityTexts.map((t) => rulesText(t, card.name)).join(' ');
  if (text) bits.push(text);
  return bits.join(' | ');
}

/** Card rules text from Arena's own card database, so Claude doesn't guess at new cards. */
export class CardReference {
  private readonly byName = new Map<string, string>();
  private readonly nameByGrp = new Map<number, string>();

  constructor(cards: ArenaCard[] = []) {
    for (const card of cards) {
      if (!card.name) continue;
      this.nameByGrp.set(card.grpId, card.name);
      if (!this.byName.has(card.name)) this.byName.set(card.name, describe(card));
    }
  }

  static async load(carddb: string): Promise<CardReference> {
    const result = await runPython([CARD_METADATA_SCRIPT, EXTRACTOR, carddb]);
    if (result.code !== 0) {
      throw new Error(`Couldn't read Arena's card database:\n${result.stderr.slice(-2000)}`);
    }
    return new CardReference(JSON.parse(result.stdout) as ArenaCard[]);
  }

  get size(): number {
    return this.nameByGrp.size;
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
