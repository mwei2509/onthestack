import type { DeckDetail, DraftResult } from './api.js';

/**
 * Asks the server for batches of a Deck's missing Translations (ADR 0150) until none remain, the day's cap is reached,
 * a batch writes nothing (the model couldn't be reached) or `signal` aborts. Calls `onBatch` after each batch that
 * wrote something. A failed request ends it quietly: the next visit tries again.
 */
export async function draftUntilDone(draft: () => Promise<DraftResult>, onBatch: () => void, signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    let result: DraftResult;
    try {
      result = await draft();
    } catch {
      return;
    }
    if (signal.aborted) return;
    if (result.drafted > 0) onBatch();
    if (result.remaining === 0 || result.capped || result.drafted === 0) return;
  }
}

/** Takes each card's `known` from a fresh copy of the Deck, leaving anything else on screen as it is. */
export function withKnown(deck: DeckDetail, fresh: DeckDetail): DeckDetail {
  const known = new Map(fresh.cards.map((c) => [c.oracleId, c.known]));
  return { ...deck, cards: deck.cards.map((c) => ({ ...c, known: known.get(c.oracleId) ?? c.known })) };
}
