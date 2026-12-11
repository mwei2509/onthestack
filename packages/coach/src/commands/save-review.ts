import { readFileSync } from 'node:fs';
import { Command } from 'commander';
import { ensureDataDir } from '../paths.js';
import { saveReview, transcript } from '../transcript.js';
import { resolvePaths, withPathOptions, type PathOptions } from './options.js';

export const saveReviewCommand = withPathOptions(new Command('save-review'))
  .description('Save a review read from stdin, with its game\'s transcript; its PRACTICE line joins practice.md')
  .option('--game <n>', 'the game it reviews: 1 = most recent, 2 = the one before, ...', '1')
  .action(async (options: PathOptions & { game: string }) => {
    const review = readFileSync(0, 'utf8');
    if (!review.trim()) throw new Error('Pipe the review into stdin.');
    const { log, carddb } = resolvePaths(options);
    const game = await transcript(log, carddb, Number(options.game));
    console.log(`Saved to ${saveReview(ensureDataDir(), review, game)}`);
  });
