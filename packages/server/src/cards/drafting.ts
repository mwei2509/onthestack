import { draftTranslation, ruleTranslation, type CardText, type LlmProvider } from '@onthestack/interpreter';
import type { CardData } from './scryfall.js';
import { translationStatement, TRANSLATION_SCHEMA_VERSION, type StoredTranslation } from './translations.js';

export const DRAFT_PATH = /^\/api\/decks\/([A-Za-z0-9-]{1,64})\/translations$/;

/** Cards the model drafts in one request (ADR 0150). */
export const MODEL_BATCH = 10;
/** Rule Translations cost nothing, so a request writes more of them, within D1's 50 queries per invocation. */
export const RULE_BATCH = 30;
export const DEFAULT_DAILY_CAP = 300;

export interface DraftDeps {
  db: D1Database;
  /** Called only when a card needs the model; throws when no key is set, and then those cards wait. */
  provider: () => LlmProvider;
  now: () => Date;
  dailyCap: number;
}

export interface DraftResult {
  /** Translations written by this request. */
  drafted: number;
  /** Cards on the Deck still without a Translation. */
  remaining: number;
  /** The day's cap stopped the model drafting some of them. */
  capped: boolean;
  /** Cards the model couldn't be reached for; they stay missing and are tried again later. */
  failed: number;
}

/** A card's text as drafting reads it, each face of a double-faced card labelled with its name. */
export function cardText(data: CardData): CardText {
  if (!data.card_faces) return { name: data.name, typeLine: data.type_line ?? '', oracleText: data.oracle_text ?? '' };
  return {
    name: data.name,
    typeLine: data.type_line ?? data.card_faces.map((f) => f.type_line ?? '').join(' // '),
    oracleText: data.card_faces.map((f) => `${f.name}: ${f.oracle_text ?? ''}`.trim()).join('\n'),
  };
}

const MISSING = `
  SELECT c.oracle_id, c.data FROM decks d
  JOIN deck_version_cards dc ON dc.version_id = d.id || '.' || d.version
  JOIN cards c ON c.oracle_id = dc.oracle_id
  LEFT JOIN translations t ON t.oracle_id = c.oracle_id AND t.schema_version = ?2
  WHERE d.id = ?1 AND t.oracle_id IS NULL
  GROUP BY c.oracle_id ORDER BY min(dc.position)`;

const today = (now: Date) => now.toISOString().slice(0, 10);

/**
 * Writes Translations for a Deck's cards that have none (ADR 0150): the rule first (ADR 0149), then the model for up to
 * `MODEL_BATCH` of the rest, within the day's cap (ADR 0151). Returns null for a Deck that doesn't exist.
 */
export async function draftMissing(deps: DraftDeps, deckId: string): Promise<DraftResult | null> {
  const { db, now } = deps;
  const [deck, missingRows, usage] = await db.batch([
    db.prepare('SELECT 1 FROM decks WHERE id = ?').bind(deckId),
    db.prepare(MISSING).bind(deckId, TRANSLATION_SCHEMA_VERSION),
    db.prepare('SELECT cards FROM translation_drafts WHERE day = ?').bind(today(now())),
  ]);
  if (deck!.results.length === 0) return null;
  const missing = (missingRows!.results as { oracle_id: string; data: string }[]).map((r) => ({ oracleId: r.oracle_id, data: JSON.parse(r.data) as CardData }));
  const usedToday = (usage!.results[0] as { cards: number } | undefined)?.cards ?? 0;

  const written: StoredTranslation[] = [];
  const forModel: { oracleId: string; text: CardText }[] = [];
  for (const { oracleId, data } of missing) {
    const text = cardText(data);
    const ruled = ruleTranslation(text, data.keywords ?? []);
    if (ruled) {
      if (written.length < RULE_BATCH) written.push({ oracleId, abilities: ruled, status: 'drafted', source: 'rule' });
    } else forModel.push({ oracleId, text });
  }

  const allowed = Math.max(0, Math.min(MODEL_BATCH, deps.dailyCap - usedToday));
  const capped = allowed < MODEL_BATCH && forModel.length > allowed;
  let batch = forModel.slice(0, allowed);
  let failed = 0;
  if (batch.length > 0) {
    let provider: LlmProvider | null = null;
    try {
      provider = deps.provider();
    } catch (e) {
      console.error({ message: 'translation drafting unavailable', error: e instanceof Error ? e.message : String(e) });
    }
    if (provider) {
      const drafts = await Promise.all(batch.map(({ oracleId, text }) => draftOne(provider, oracleId, text)));
      for (const d of drafts) {
        if (d) written.push(d);
        else failed++;
      }
    } else {
      failed = batch.length;
      batch = [];
    }
  }

  const statements = written.map((t) => translationStatement(db, t, now()));
  if (batch.length > 0) {
    statements.push(
      db.prepare('INSERT INTO translation_drafts (day, cards) VALUES (?1, ?2) ON CONFLICT (day) DO UPDATE SET cards = cards + ?2').bind(today(now()), batch.length),
    );
  }
  if (statements.length > 0) await db.batch(statements);
  return { drafted: written.length, remaining: missing.length - written.length, capped, failed };
}

async function draftOne(provider: LlmProvider, oracleId: string, text: CardText): Promise<StoredTranslation | null> {
  try {
    const drafted = await draftTranslation(provider, text);
    console.log({
      message: 'translation drafted',
      card: text.name,
      provider: provider.id,
      usage: drafted.result?.usage,
      latencyMs: drafted.result?.latencyMs,
      problems: drafted.problems,
    });
    return { oracleId, abilities: drafted.abilities, status: 'drafted', source: provider.id };
  } catch (e) {
    console.error({ message: 'translation draft failed', card: text.name, provider: provider.id, error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

/** `POST /api/decks/:id/translations`: drafts the next batch of a Deck's missing Translations (ADR 0150). */
export async function handleDraft(request: Request, deckId: string, deps: DraftDeps): Promise<Response> {
  if (request.method !== 'POST') return new Response('Not found', { status: 404 });
  const result = await draftMissing(deps, deckId);
  return result ? Response.json(result) : Response.json({ error: 'No Deck with that id' }, { status: 404 });
}
