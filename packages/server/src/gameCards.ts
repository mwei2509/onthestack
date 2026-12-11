import type { AbilityDefinition, CardDefinition, CardName, GameState } from '@onthestack/engine';
import { cardDefinition, cardText } from './cards/definition.js';
import type { CardData } from './cards/scryfall.js';
import { TRANSLATION_SCHEMA_VERSION } from './cards/translations.js';

/** Every card in a game's Deck versions (ADR 0119): the engine's definitions, and the text kept beside them (ADR 0120). */
export interface GameCards {
  definitions: Record<CardName, CardDefinition>;
  text: Record<CardName, { typeLine: string; oracleText: string }>;
}

export const NO_CARDS: GameCards = { definitions: {}, text: {} };

// A flagged Translation isn't used (ADR 0153): the card plays as one with none, as cards did before Translations.
const SELECT_CARDS = `
  SELECT DISTINCT c.name, c.data, t.abilities FROM deck_version_cards dc JOIN cards c ON c.oracle_id = dc.oracle_id
  LEFT JOIN translations t ON t.oracle_id = c.oracle_id AND t.schema_version = ?2 AND t.status != 'flagged'
  WHERE dc.version_id IN (SELECT value FROM json_each(?1))`;

/** One query for every seat's Deck version, with each card's Translation (ADR 0148), so a waking game makes a single D1 read. */
export async function loadGameCards(db: D1Database, versionIds: string[]): Promise<GameCards> {
  if (versionIds.length === 0) return NO_CARDS;
  const { results } = await db.prepare(SELECT_CARDS).bind(JSON.stringify(versionIds), TRANSLATION_SCHEMA_VERSION).all<{ name: string; data: string; abilities: string | null }>();
  const cards: GameCards = { definitions: {}, text: {} };
  for (const row of results) {
    const data = { ...(JSON.parse(row.data) as CardData), name: row.name };
    const abilities = row.abilities ? (JSON.parse(row.abilities) as AbilityDefinition[]) : [];
    cards.definitions[row.name] = { ...cardDefinition(data), abilities };
    cards.text[row.name] = cardText(data);
  }
  return cards;
}

/** Whether any card's definition, its Translation included, differs between two loads. */
export function cardsChanged(before: GameCards, after: GameCards): boolean {
  return JSON.stringify(before.definitions) !== JSON.stringify(after.definitions);
}

/** The state with the Decks' cards added to the engine's list, as replays need. */
export function withCards(state: GameState, cards: GameCards): GameState {
  return { ...state, cards: { ...state.cards, ...cards.definitions } };
}

/**
 * The state with the Decks' cards taken out again, so saved and sealed turns don't carry them (ADR 0119). Tokens
 * made during the game aren't on any Deck, so they stay.
 */
export function withoutDeckCards(state: GameState, cards: GameCards): GameState {
  const kept = Object.fromEntries(Object.entries(state.cards).filter(([name]) => !(name in cards.definitions)));
  return { ...state, cards: kept };
}
