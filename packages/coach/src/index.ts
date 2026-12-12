import { Command } from 'commander';
import { checkCommand } from './commands/check.js';

const program = new Command()
  .name('arena-coach')
  .description('Coaches your MTG Arena games from Arena\'s log (ADR 0164)')
  .version('0.1.0');

program.addCommand(checkCommand);

program.parseAsync(process.argv).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
