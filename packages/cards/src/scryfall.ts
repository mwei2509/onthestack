interface ImageUris {
  grid?: string;
}

export interface ScryfallFace {
  name: string;
  oracle_id?: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  image_uris?: ImageUris;
}

export interface ScryfallCard {
  id: string;
  oracle_id?: string;
  name: string;
  set: string;
  collector_number: string;
  layout: string;
  /** MTG Arena's id for this printing, which is Arena's own card id. */
  arena_id?: number;
  mana_cost?: string;
  cmc?: number;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  keywords?: string[];
  colors?: string[];
  color_identity?: string[];
  card_faces?: ScryfallFace[];
  image_uris?: ImageUris;
}

const CARD_FIELDS = [
  'name',
  'mana_cost',
  'cmc',
  'type_line',
  'oracle_text',
  'power',
  'toughness',
  'loyalty',
  'keywords',
  'colors',
  'color_identity',
  'layout',
] as const;

const FACE_FIELDS = ['name', 'mana_cost', 'type_line', 'oracle_text', 'power', 'toughness', 'loyalty'] as const;

function pick<T extends object, K extends keyof T>(from: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const key of keys) if (from[key] !== undefined) out[key] = from[key];
  return out;
}

export type CardData = Pick<ScryfallCard, (typeof CARD_FIELDS)[number]> & {
  card_faces?: Pick<ScryfallFace, (typeof FACE_FIELDS)[number]>[];
};

/** The fields a stored card keeps, under Scryfall's names (ADR 0070). */
export function trimCard(card: ScryfallCard): CardData {
  const data: CardData = pick(card, CARD_FIELDS);
  if (card.card_faces) data.card_faces = card.card_faces.map((face) => pick(face, FACE_FIELDS));
  return data;
}

/** Reversible cards carry their Oracle ID only on their faces, both faces sharing one. */
export function oracleIdOf(card: ScryfallCard): string | undefined {
  return card.oracle_id ?? card.card_faces?.[0]?.oracle_id;
}
