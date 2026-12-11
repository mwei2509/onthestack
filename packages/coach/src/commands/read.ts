import { existsSync, readFileSync } from 'node:fs';
import { Command } from 'commander';
import { CardReference } from '../cards.js';
import { boardFacts } from '../facts.js';
import { dataDir, liveStateFile } from '../paths.js';
import { latestDeck, readTail } from '../policy.js';
import { cardNames, decisionPoint, parse } from '../state.js';
import { pastPractice, playOrDraw, transcript } from '../transcript.js';
import { resolvePaths, withPathOptions, type PathOptions } from './options.js';

export const stateCommand = withPathOptions(new Command('state'))
  .description("Print the current game's state and its cards' rules text (needs `watch` running)")
  .action(async (options: PathOptions) => {
    const { carddb } = resolvePaths(options);
    const file = liveStateFile();
    const snap = existsSync(file) ? parse(readFileSync(file, 'utf8')) : null;
    if (!snap) throw new Error('No game state yet. Start `watch` and play a game.');
    const kind = decisionPoint(snap);
    const cards = await CardReference.load(carddb);
    console.log(`<current_state>\n${snap.text}\n</current_state>`);
    console.log(`<facts>\n${boardFacts(snap, cards).join('\n')}\n</facts>`);
    console.log(`Decision point: ${kind ? `${kind} (turn ${snap.turn})` : 'none'}`);
    const reference = cards.linesFor(cardNames(snap.text));
    if (reference) console.log(`<card_reference>\n${reference}\n</card_reference>`);
  });

export const deckCommand = withPathOptions(new Command('deck'))
  .description('Print the deck you last queued with, with each card\'s rules text')
  .action(async (options: PathOptions) => {
    const { log, carddb } = resolvePaths(options);
    const deck = existsSync(log) ? latestDeck(readTail(log)) : null;
    if (!deck) throw new Error('No deck in the log yet. Queue up for a game first.');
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
