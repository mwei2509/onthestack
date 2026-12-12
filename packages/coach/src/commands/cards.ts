import { Command } from 'commander';
import { readScryfallCache, refreshScryfallCache, scryfallCacheIsFresh } from '../scryfall.js';
import { ensureDataDir, scryfallCacheFile } from '../paths.js';

export function scryfallStatus(): string {
  const cache = readScryfallCache();
  if (!cache) return 'not downloaded yet (`coach cards --refresh`, or `watch` fetches it)';
  const age = scryfallCacheIsFresh() ? '' : ', over a week old';
  return `${cache.cards.length} Arena printings from ${cache.fetchedAt.slice(0, 10)}${age}`;
}

export const cardsCommand = new Command('cards')
  .description("Show or refresh the cached Scryfall card data joined to Arena's cards (ADR 0170)")
  .option('--refresh', "download Scryfall's bulk data now (about 80 MB)")
  .action(async (options: { refresh?: boolean }) => {
    if (options.refresh) {
      ensureDataDir();
      const kept = await refreshScryfallCache(scryfallCacheFile());
      console.log(`Kept ${kept} Arena printings in ${scryfallCacheFile()}`);
      return;
    }
    console.log(`Scryfall cards: ${scryfallStatus()}`);
  });
