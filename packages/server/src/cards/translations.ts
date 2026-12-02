import type { AbilityDefinition } from '@onthestack/engine';

/** The Translation schema the engine reads (ADR 0131). A stored row of an older version is drafted again. */
export const TRANSLATION_SCHEMA_VERSION = 2;

export type TranslationStatus = 'drafted' | 'flagged' | 'reviewed';

export interface StoredTranslation {
  oracleId: string;
  abilities: AbilityDefinition[];
  status: TranslationStatus;
  /** `rule` for a card with nothing to translate (ADR 0149), otherwise the model that drafted it. */
  source: string;
  note?: string;
}

interface TranslationRow {
  oracle_id: string;
  abilities: string;
  status: TranslationStatus;
  source: string;
  note: string | null;
}

/** Writes a card's Translation (ADR 0148), replacing any earlier one; a statement, so several can go in one batch. */
export function translationStatement(db: D1Database, t: StoredTranslation, now: Date): D1PreparedStatement {
  return db
    .prepare(
      `INSERT OR REPLACE INTO translations (oracle_id, abilities, schema_version, status, source, note, written_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
    )
    .bind(t.oracleId, JSON.stringify(t.abilities), TRANSLATION_SCHEMA_VERSION, t.status, t.source, t.note ?? null, now.toISOString());
}

export async function putTranslation(db: D1Database, t: StoredTranslation, now: Date): Promise<void> {
  await translationStatement(db, t, now).run();
}

/** The current-version Translations stored for these cards, flagged ones included; a card without one is missing. */
export async function getTranslations(db: D1Database, oracleIds: string[]): Promise<Map<string, StoredTranslation>> {
  if (oracleIds.length === 0) return new Map();
  const { results } = await db
    .prepare('SELECT oracle_id, abilities, status, source, note FROM translations WHERE schema_version = ?1 AND oracle_id IN (SELECT value FROM json_each(?2))')
    .bind(TRANSLATION_SCHEMA_VERSION, JSON.stringify(oracleIds))
    .all<TranslationRow>();
  return new Map(
    results.map((r) => [
      r.oracle_id,
      { oracleId: r.oracle_id, abilities: JSON.parse(r.abilities) as AbilityDefinition[], status: r.status, source: r.source, ...(r.note ? { note: r.note } : {}) },
    ]),
  );
}
