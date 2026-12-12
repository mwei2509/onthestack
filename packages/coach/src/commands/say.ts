import { Command } from 'commander';
import { existsSync, readFileSync } from 'node:fs';
import { ensureDataDir, latestEventFile } from '../paths.js';
import { speak } from '../speak.js';

export const sayCommand = new Command('say')
  .description('Read text aloud with macOS `say` without waiting for it to finish; stops anything still being read')
  .argument('<text...>')
  .option('--voice <name>', 'a macOS voice, e.g. Samantha (default: $ARENA_COACH_VOICE or the system voice)')
  .option('--rate <wpm>', 'words per minute (default: $ARENA_COACH_RATE)')
  .option('--if-current <event>', "say nothing if `watch` has printed a newer event than this one (ADR 0169)")
  .action((words: string[], options: { voice?: string; rate?: string; ifCurrent?: string }) => {
    if (options.ifCurrent && isStale(Number(options.ifCurrent))) {
      console.log(`Not spoken: the game has moved on since event ${options.ifCurrent}.`);
      return;
    }
    const voice = options.voice ?? process.env.ARENA_COACH_VOICE;
    const rate = options.rate ?? process.env.ARENA_COACH_RATE;
    const spoke = speak(ensureDataDir(), words.join(' '), { voice, rate: rate ? Number(rate) : undefined });
    if (!spoke) console.log("Reading aloud needs macOS's `say` command.");
  });

export function isStale(event: number, file = latestEventFile()): boolean {
  if (!existsSync(file)) return false;
  return Number(readFileSync(file, 'utf8')) > event;
}
