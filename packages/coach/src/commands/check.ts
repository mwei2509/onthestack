import { existsSync } from 'node:fs';
import { Command } from 'commander';
import { latestEventId, readTail, tipsAllowed } from '../policy.js';
import { pythonCommand, runPython } from '../python.js';
import { scryfallStatus } from './cards.js';
import { resolvePaths, withPathOptions, type PathOptions } from './options.js';

export const checkCommand = withPathOptions(new Command('check'))
  .description('Check that Arena\'s log, its card database and Python are found')
  .action(async (options: PathOptions) => {
    const { log, carddb } = resolvePaths(options);
    console.log(`Player.log:     ${log} (${existsSync(log) ? 'found' : 'NOT FOUND'})`);
    console.log(`Card database:  ${carddb}`);
    if (existsSync(log)) {
      const tail = readTail(log);
      const detailed = tail.includes('GreToClientEvent') || tail.includes('greToClientEvent');
      console.log(
        `Detailed logs:  ${detailed ? 'on' : 'no game events yet; turn on Detailed Logs (Plugin Support) and play a game'}`,
      );
      const event = latestEventId(tail);
      console.log(`Last queue:     ${event ?? '-'} (live tips ${tipsAllowed(event) ? 'on' : 'off'})`);
    }
    const python = await runPython(['--version']).catch(() => null);
    const version = python ? (python.stdout || python.stderr).trim() : 'NOT FOUND';
    console.log(`Python:         ${pythonCommand()} (${version}; set ARENA_COACH_PYTHON to use another)`);
    console.log(`Scryfall cards: ${scryfallStatus()}`);
  });
