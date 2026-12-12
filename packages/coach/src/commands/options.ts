import { existsSync } from 'node:fs';
import type { Command } from 'commander';
import { defaultCarddb, defaultPlayerLog, expandHome } from '../paths.js';

export interface PathOptions {
  log?: string;
  carddb?: string;
}

export function withPathOptions(command: Command): Command {
  return command
    .option('--log <path>', "Player.log (default: Arena's usual location, or $LOG)")
    .option('--carddb <path>', 'Raw_CardDatabase_*.mtga (default: the newest in Arena\'s folder, or $CARDDB)');
}

export function resolvePaths(options: PathOptions): { log: string; carddb: string } {
  const log = options.log ? expandHome(options.log) : defaultPlayerLog();
  const carddb = options.carddb ? expandHome(options.carddb) : defaultCarddb();
  if (!carddb || !existsSync(carddb)) {
    throw new Error("Couldn't find Arena's card database (Raw_CardDatabase_*.mtga). Pass --carddb or set CARDDB.");
  }
  return { log, carddb };
}
