import { Command } from 'commander';
import { coachCommand } from './commands/coach.js';
import { gameCommand } from './commands/game.js';
import { reportsCommand } from './commands/reports.js';
import { seedCommand } from './commands/seed.js';
import { startCommand } from './commands/start.js';

const program = new Command()
  .name('stx')
  .description('On The Stack repo CLI')
  .version('0.1.0');

program.addCommand(startCommand);
program.addCommand(gameCommand);
program.addCommand(reportsCommand);
program.addCommand(seedCommand);
program.addCommand(coachCommand);

program.parseAsync(process.argv).catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
