import { Command } from 'commander';
import { replay } from '../replay.js';

export const replayCommand = new Command('replay')
  .description('Write a saved log into a fake Player.log at game speed, to try live mode without playing')
  .argument('<source>', 'a saved Arena log')
  .requiredOption('--out <path>', 'the fake Player.log to write')
  .option('--seconds-per-event <s>', 'pause after each game-engine message', '1')
  .action(async (source: string, options: { out: string; secondsPerEvent: string }) => {
    await replay(source, options.out, { secondsPerEvent: Number(options.secondsPerEvent) });
  });
