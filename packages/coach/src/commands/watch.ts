import { Command } from 'commander';
import { defaultCarddb } from '../paths.js';
import { runWatch } from '../watch.js';
import { resolvePaths, withPathOptions, type PathOptions } from './options.js';

export const watchCommand = withPathOptions(new Command('watch'))
  .description('Follow your games and print a line per queue, game start, decision point (outside prize events) and game end')
  .action(async (options: PathOptions) => {
    const { log, carddb } = resolvePaths(options);
    const controller = new AbortController();
    process.once('SIGINT', () => controller.abort());
    process.once('SIGTERM', () => controller.abort());
    await runWatch(log, carddb, {
      findCarddb: options.carddb ? undefined : defaultCarddb,
      refreshScryfall: true,
      signal: controller.signal,
    });
  });
