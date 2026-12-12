import { Command } from 'commander';
import { cardsCommand } from './commands/cards.js';
import { checkCommand } from './commands/check.js';
import { mcpCommand } from './commands/mcp.js';
import { deckCommand, practiceCommand, stateCommand, transcriptCommand } from './commands/read.js';
import { replayCommand } from './commands/replay.js';
import { saveReviewCommand } from './commands/save-review.js';
import { sayCommand } from './commands/say.js';
import { watchCommand } from './commands/watch.js';

const program = new Command()
  .name('arena-coach')
  .description("Arena's game state for the arena-coach skill: Claude Code coaches, these commands read the log (ADR 0165)")
  .version('0.1.0');

program.addCommand(watchCommand);
program.addCommand(stateCommand);
program.addCommand(deckCommand);
program.addCommand(transcriptCommand);
program.addCommand(practiceCommand);
program.addCommand(saveReviewCommand);
program.addCommand(sayCommand);
program.addCommand(replayCommand);
program.addCommand(mcpCommand);
program.addCommand(cardsCommand);
program.addCommand(checkCommand);

program.parseAsync(process.argv).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
