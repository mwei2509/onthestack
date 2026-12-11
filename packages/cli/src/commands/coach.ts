import { Command } from 'commander';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitOut } from '../utils/git.js';

const COACH_ENTRY = 'packages/coach/dist/index.js';

/** The checkout `stx` was called from when it has a coach build, else the one this CLI was built in. */
function coachEntry(): string {
  const here = gitOut(['rev-parse', '--show-toplevel']);
  if (here && existsSync(join(here, COACH_ENTRY))) return join(here, COACH_ENTRY);
  return join(resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), COACH_ENTRY);
}

export const coachCommand = new Command('coach')
  .description('Commands for the arena coach skill, reading MTG Arena logs (ADR 0165). `stx coach --help` for its commands')
  .helpOption(false)
  .allowUnknownOption()
  .allowExcessArguments()
  .action((_options: unknown, command: Command) => {
    const entry = coachEntry();
    if (!existsSync(entry)) {
      console.error(`No coach build at ${entry}. Run \`pnpm --filter @onthestack/coach build\` first.`);
      process.exit(1);
    }
    const r = spawnSync(process.execPath, [entry, ...command.args], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  });
