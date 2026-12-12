import type { ScryfallCard } from '@onthestack/cards';

// The card shape and trimming are shared with the arena coach (ADR 0170).
export { oracleIdOf, trimCard, type CardData, type ScryfallCard, type ScryfallFace } from '@onthestack/cards';

const COLLECTION_URL = 'https://api.scryfall.com/cards/collection';
const COLLECTION_BATCH = 75;
const COLLECTION_INTERVAL_MS = 500;

// Scryfall rejects requests without an accurate User-Agent and an Accept header.
export const SCRYFALL_HEADERS = {
  'User-Agent': 'OnTheStack/0.1 (+https://onthestack.gg)',
  Accept: 'application/json',
};

export type ScryfallIdentifier =
  | { id: string }
  | { set: string; collector_number: string }
  | { oracle_id: string }
  | { name: string };

export class ScryfallUnavailable extends Error {}

export type Sleep = (ms: number) => Promise<void>;

/** Looks up cards through `POST /cards/collection`, 75 identifiers per request and at most two requests a second. */
export async function fetchCollection(
  identifiers: ScryfallIdentifier[],
  fetchImpl: typeof fetch,
  sleep: Sleep,
): Promise<ScryfallCard[]> {
  const cards: ScryfallCard[] = [];
  for (let i = 0; i < identifiers.length; i += COLLECTION_BATCH) {
    if (i > 0) await sleep(COLLECTION_INTERVAL_MS);
    const res = await fetchImpl(COLLECTION_URL, {
      method: 'POST',
      headers: { ...SCRYFALL_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: identifiers.slice(i, i + COLLECTION_BATCH) }),
    });
    if (!res.ok) throw new ScryfallUnavailable(`Scryfall answered ${res.status}`);
    const body = (await res.json()) as { data: ScryfallCard[] };
    cards.push(...body.data);
  }
  return cards;
}

export interface Printing {
  scryfallId: string;
  oracleId: string;
  setCode: string;
  collectorNumber: string;
  imageUrl: string | null;
  backImageUrl: string | null;
}

/** A double-faced card has an image per face; any other card has one image on the card itself (ADR 0073). */
export function printingOf(card: ScryfallCard, oracleId: string): Printing {
  const faces = card.card_faces ?? [];
  const front = card.image_uris?.grid ?? faces[0]?.image_uris?.grid ?? null;
  const back = card.image_uris ? null : (faces[1]?.image_uris?.grid ?? null);
  return {
    scryfallId: card.id,
    oracleId,
    setCode: card.set,
    collectorNumber: card.collector_number,
    imageUrl: front,
    backImageUrl: back,
  };
}
