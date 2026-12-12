import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { createGunzip } from 'node:zlib';
import { arenaCardsFromBulk, type ArenaCardData } from '@onthestack/cards';
import { scryfallCacheFile } from './paths.js';

const BULK_URL = 'https://api.scryfall.com/bulk-data/default_cards';
// Scryfall asks for a User-Agent naming the client and an Accept header.
const HEADERS = { 'User-Agent': 'arena-coach/0.1', Accept: 'application/json' };
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface ScryfallCache {
  fetchedAt: string;
  cards: ArenaCardData[];
}

export function readScryfallCache(file = scryfallCacheFile()): ScryfallCache | null {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as ScryfallCache;
  } catch {
    return null;
  }
}

export function scryfallCacheIsFresh(file = scryfallCacheFile(), now = Date.now()): boolean {
  return existsSync(file) && now - statSync(file).mtimeMs < MAX_AGE_MS;
}

/**
 * Downloads Scryfall's default_cards bulk data (about 80 MB, gzipped JSON lines) and keeps
 * its Arena printings, trimmed, in the cache file. Returns how many it kept.
 */
export async function refreshScryfallCache(file = scryfallCacheFile(), fetcher: typeof fetch = fetch): Promise<number> {
  const index = await fetcher(BULK_URL, { headers: HEADERS });
  if (!index.ok) throw new Error(`Scryfall's bulk data list answered ${index.status}`);
  const { jsonl_download_uri: url } = (await index.json()) as { jsonl_download_uri?: string };
  if (!url) throw new Error("Scryfall's bulk data list has no download link");
  const download = await fetcher(url, { headers: HEADERS });
  if (!download.ok || !download.body) throw new Error(`Scryfall's bulk data answered ${download.status}`);
  const lines = createInterface({ input: Readable.fromWeb(download.body as WebReadableStream).pipe(createGunzip()), crlfDelay: Infinity });
  const cards: ArenaCardData[] = [];
  for await (const card of arenaCardsFromBulk(lines)) cards.push(card);
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, JSON.stringify({ fetchedAt: new Date().toISOString(), cards } satisfies ScryfallCache));
  renameSync(temporary, file);
  return cards.length;
}
