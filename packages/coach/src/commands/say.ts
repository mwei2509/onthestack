import { Command } from 'commander';
import { ensureDataDir } from '../paths.js';
import { speak } from '../speak.js';

export const sayCommand = new Command('say')
  .description('Read text aloud with macOS `say` without waiting for it to finish; stops anything still being read')
  .argument('<text...>')
  .option('--voice <name>', 'a macOS voice, e.g. Samantha (default: $ARENA_COACH_VOICE or the system voice)')
  .option('--rate <wpm>', 'words per minute (default: $ARENA_COACH_RATE)')
  .action((words: string[], options: { voice?: string; rate?: string }) => {
    const voice = options.voice ?? process.env.ARENA_COACH_VOICE;
    const rate = options.rate ?? process.env.ARENA_COACH_RATE;
    const spoke = speak(ensureDataDir(), words.join(' '), { voice, rate: rate ? Number(rate) : undefined });
    if (!spoke) console.log("Reading aloud needs macOS's `say` command.");
  });
