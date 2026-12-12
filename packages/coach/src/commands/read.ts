import { existsSync } from 'node:fs';
import { Command } from 'commander';
import { CardReference } from '../cards.js';
import { decisionPoint } from '../decisions.js';
import { readGame, withOracleIds } from '../game.js';
import { dataDir, liveGameFile } from '../paths.js';
import { latestDeck, readTail } from '../policy.js';
import { pastPractice, playOrDraw, transcript } from '../transcript.js';
import { describeGame } from '../watch.js';
import { resolvePaths, withPathOptions, type PathOptions } from './options.js';

export const stateCommand = withPathOptions(new Command('state'))
  .description("Print the current game, its facts and its cards' rules text (needs `watch` running)")
  .option('--json', 'print the structured snapshot instead')
  .action(async (options: PathOptions & { json?: boolean }) => {
    const game = readGame(liveGameFile());
    if (!game) throw new Error('No game yet. Start `watch` and play a game.');
    const { carddb } = resolvePaths(options);
    const cards = await CardReference.load(carddb);
    if (options.json) {
      console.log(JSON.stringify(withOracleIds(game, (grpId) => cards.oracleIdOf(grpId)), null, 1));
      return;
    }
    console.log(describeGame(game, cards));
    const kind = decisionPoint(game);
    console.log(`Decision point: ${kind ? `${kind} (turn ${game.turn})` : 'none'}`);
  });

export const deckCommand = withPathOptions(new Command('deck'))
  .description("Print the deck of the game being watched (or the last one queued), with each card's rules text")
  .action(async (options: PathOptions) => {
    const { log, carddb } = resolvePaths(options);
    const watched = readGame(liveGameFile())?.deck;
    const deck = watched?.length ? watched : existsSync(log) ? latestDeck(readTail(log)) : null;
    if (!deck?.length) throw new Error('No deck yet. Queue up for a game first.');
    const cards = await CardReference.load(carddb);
    console.log(`<decklist cards="${deck.length}">\n${cards.decklist(deck)}\n</decklist>`);
  });

export const transcriptCommand = withPathOptions(new Command('transcript'))
  .description("Print a finished game's turn-by-turn transcript and its cards' rules text")
  .option('--game <n>', '1 = most recent game, 2 = the one before, ...', '1')
  .action(async (options: PathOptions & { game: string }) => {
    const { log, carddb } = resolvePaths(options);
    const [text, cards] = await Promise.all([transcript(log, carddb, Number(options.game)), CardReference.load(carddb)]);
    console.log(`<transcript>\n${text.trim()}\n</transcript>`);
    const order = playOrDraw(text);
    if (order) console.log(`She was on the ${order}.`);
    const reference = cards.linesFor(cards.namesIn(text));
    if (reference) console.log(`<card_reference>\n${reference}\n</card_reference>`);
  });

export const practiceCommand = new Command('practice')
  .description('Print the practice focuses from your last few reviews')
  .option('--limit <n>', 'how many', '5')
  .action((options: { limit: string }) => {
    const focuses = pastPractice(dataDir(), Number(options.limit));
    console.log(focuses.length ? focuses.map((f) => `- ${f}`).join('\n') : 'No practice focuses yet.');
  });
