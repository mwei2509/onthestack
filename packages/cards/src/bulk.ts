import { oracleIdOf, trimCard, type CardData, type ScryfallCard } from './scryfall.js';

/** A printing on MTG Arena: its Arena id and Oracle ID, and the trimmed card (ADR 0070). */
export interface ArenaCardData extends CardData {
  arena_id: number;
  oracle_id?: string;
}

/**
 * The Arena printings in Scryfall's bulk data, one JSON card per line (`jsonl_download_uri`),
 * trimmed. Lines that aren't a card, or are a card Arena doesn't have, are skipped.
 */
export async function* arenaCardsFromBulk(lines: AsyncIterable<string>): AsyncGenerator<ArenaCardData> {
  for await (const line of lines) {
    const text = line.trim().replace(/,$/, '');
    if (!text.startsWith('{')) continue;
    let card: ScryfallCard;
    try {
      card = JSON.parse(text) as ScryfallCard;
    } catch {
      continue;
    }
    if (typeof card.arena_id !== 'number') continue;
    const oracleId = oracleIdOf(card);
    yield { ...trimCard(card), arena_id: card.arena_id, ...(oracleId ? { oracle_id: oracleId } : {}) };
  }
}

/**
 * The parenthesised reminder text in a card's Oracle text, such as warp's
 * "(You may cast this card from your hand for its warp cost. …)".
 */
export function reminderTexts(card: CardData): string[] {
  const texts = [card.oracle_text, ...(card.card_faces ?? []).map((face) => face.oracle_text)];
  return texts.flatMap((text) => [...(text ?? '').matchAll(/\(([^()]+)\)/g)].map((m) => m[1] ?? ''));
}
