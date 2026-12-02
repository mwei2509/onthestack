import type { AbilityDefinition } from '@onthestack/engine';
import { abilitySlug, type CardText } from './translate.js';

const COLOURED = String.raw`(?:\{[WUBRGC]\})+`;
const ANY_COLOUR = String.raw`one mana of any color(?: in your commander's color identity)?`;
const MANA_LINE = new RegExp(String.raw`^\{T\}: Add (?:${COLOURED}(?:,? or ${COLOURED}|, ${COLOURED})*|${ANY_COLOUR})\.$`);

/**
 * "Flying, vigilance", "Ward {2}", "Annihilator 2", "Protection from red": every item is one of the card's keywords,
 * alone or followed by only a cost, a number or "from ...". Scryfall also lists ability words like Landfall as
 * keywords, so "Landfall — Whenever ..." must not count.
 */
function keywordLine(line: string, keywords: string[]): boolean {
  const items = line.split(/[,;]/).map((i) => i.trim().toLowerCase());
  return items.every((item) =>
    keywords.some((k) => {
      const kw = k.toLowerCase();
      if (item === kw) return true;
      if (!item.startsWith(`${kw} `)) return false;
      const rest = item.slice(kw.length + 1);
      return kw.endsWith(' from') ? /^[a-z ]+$/.test(rest) : /^(?:(?:\{[^}]+\})+|\d+|from [a-z ]+)$/.test(rest);
    }),
  );
}

/** A double-faced card's text labels each face's first line with its name ("Front: ..."), as `fetchCardText` writes it. */
function withoutFaceLabel(line: string, faceNames: string[]): string {
  const face = faceNames.find((f) => line.startsWith(`${f}: `));
  return face ? line.slice(face.length + 2) : line;
}

/**
 * The Translation of a card with nothing to translate (ADR 0149): no rules text, keywords only, or only plain mana
 * abilities ("{T}: Add {G}.", a basic land's "({T}: Add {W}.)"). Returns null for any card with anything else on it,
 * which goes to the model. Deliberately narrow: it matches whole lines against these shapes and never reads a trigger
 * sentence, because a hand-written Oracle parser is what ADR 0005 rejected.
 */
export function ruleTranslation(card: CardText, keywords: string[]): AbilityDefinition[] | null {
  const slug = abilitySlug(card.name);
  const faceNames = card.name.includes(' // ') ? card.name.split(' // ') : [];
  const abilities: AbilityDefinition[] = [];
  for (const raw of card.oracleText.split('\n')) {
    let line = withoutFaceLabel(raw.trim(), faceNames);
    const wholeReminder = /^\((.*)\)$/.exec(line);
    if (wholeReminder && MANA_LINE.test(wholeReminder[1]!)) line = wholeReminder[1]!;
    line = line.replace(/\s*\([^)]*\)/g, '').trim();
    if (line === '') continue;
    if (MANA_LINE.test(line)) abilities.push({ id: `${slug}#${abilities.length + 1}`, kind: 'mana', note: line });
    else if (!keywordLine(line, keywords)) return null;
  }
  return abilities;
}
