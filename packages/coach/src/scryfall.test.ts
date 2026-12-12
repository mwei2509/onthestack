import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readScryfallCache, refreshScryfallCache, scryfallCacheIsFresh } from './scryfall.js';

const card = (name: string, arena_id?: number) =>
  JSON.stringify({ id: name, oracle_id: `o-${name}`, name, set: 'eoe', collector_number: '1', layout: 'normal', arena_id, type_line: 'Creature' });

describe('the Scryfall cache', () => {
  it("downloads the bulk data and keeps only Arena's printings", async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'coach-scryfall-')), 'scryfall-cards.json');
    const fake: typeof fetch = async (url) => {
      if (String(url).endsWith('/bulk-data/default_cards')) {
        return new Response(JSON.stringify({ jsonl_download_uri: 'https://data.example/default.jsonl.gz' }));
      }
      return new Response(gzipSync(`${card('Haliya', 96593)}\n${card('Paper only')}\n`));
    };
    expect(await refreshScryfallCache(file, fake)).toBe(1);
    expect(readScryfallCache(file)?.cards.map((c) => [c.name, c.arena_id, c.oracle_id])).toEqual([['Haliya', 96593, 'o-Haliya']]);
    expect(scryfallCacheIsFresh(file)).toBe(true);
  });

  it('is stale after a week, and missing or unreadable is no cache', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'coach-scryfall-')), 'scryfall-cards.json');
    expect(readScryfallCache(file)).toBeNull();
    writeFileSync(file, 'not json');
    expect(readScryfallCache(file)).toBeNull();
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    utimesSync(file, eightDaysAgo, eightDaysAgo);
    expect(scryfallCacheIsFresh(file)).toBe(false);
  });
});
