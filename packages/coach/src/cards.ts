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
    .replace(/<\/?(?:i|b|nobr)>/g, '')
    .replace(/CARDNAME/g, name);
}

// Arena's card database has no reminder text, so recent mechanics would be explained from
// the model's memory. Evergreen keywords (flying, ward, lifelink...) are left to the model.
const KEYWORD_REMINDERS: [RegExp, string][] = [
  [/\bWarp \{/, 'Warp: you may cast this card from your hand for its warp cost. If you do, exile it at the beginning of the next end step; later, you may cast it from exile, but not on the turn it was exiled.'],
  [/\bOffspring \{/, 'Offspring: you may pay the offspring cost in addition as you cast it. If you do, when it enters, create a 1/1 token copy of it.'],
  [/\bStation\b/, 'Station: tap another untapped creature you control to put charge counters on this equal to that creature\'s power. Station only as a sorcery.'],
  [/\bPlot \{/, 'Plot: you may pay the plot cost and exile this card from your hand. Cast it as a sorcery on a later turn without paying its mana cost. Plot only as a sorcery.'],
  [/\bSaddle \d/, 'Saddle N: tap other untapped creatures you control with total power N or more; this Mount is saddled until end of turn. Saddle only as a sorcery.'],
  [/\bForage\b/, 'Forage: exile three cards from your graveyard or sacrifice a Food.'],
  [/\bBargain\b/, 'Bargain: you may sacrifice an artifact, enchantment or token as you cast this spell.'],
  [/\bDisguise \{/, 'Disguise: you may cast this card face down for {3} as a 2/2 creature with ward {2}, and turn it face up any time for its disguise cost.'],
];

function describe(card: ArenaCard): string {
  const bits: string[] = [];
  if (card.manaCost) bits.push(manaSymbols(card.manaCost));
  if (card.power && card.toughness) bits.push(`${card.power}/${card.toughness}`);
  if (card.loyalty) bits.push(`Loyalty ${card.loyalty}`);
  let text = card.abilityTexts.map((t) => rulesText(t, card.name)).join(' ');
  const reminders = KEYWORD_REMINDERS.filter(([pattern]) => pattern.test(text)).map(([, reminder]) => `(${reminder})`);
  if (reminders.length) text = [text, ...reminders].join(' ');
  if (text) bits.push(text);
  return bits.join(' | ');
}

/** Card rules text from Arena's own card database, so Claude doesn't guess at new cards. */
export class CardReference {
  private readonly byName = new Map<string, string>();
  private readonly nameByGrp = new Map<number, string>();
  private readonly costByName = new Map<string, string>();

  constructor(cards: ArenaCard[] = []) {
    for (const card of cards) {
      if (!card.name) continue;
      this.nameByGrp.set(card.grpId, card.name);
      if (!this.byName.has(card.name)) this.byName.set(card.name, describe(card));
      if (card.manaCost && !this.costByName.has(card.name)) this.costByName.set(card.name, card.manaCost);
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

  /** Arena's compact mana cost ('o1oW'), if the card has one. */
  costOf(name: string): string | undefined {
    return this.costByName.get(name);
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
