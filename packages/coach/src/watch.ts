import type { ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CardReference } from './cards.js';
import { decisionKey, decisionPoint } from './decisions.js';
import { boardFacts, combatTotals, lethalOnBoard } from './facts.js';
import { gameKey, type GameState } from './game.js';
import { OpponentTracker } from './opponent.js';
import { EXTRACTOR, ensureDataDir, eventLogFile, latestEventFile, liveGameFile } from './paths.js';
import { readTail, tipsAllowed } from './policy.js';
import { spawnPython } from './python.js';
import { refreshScryfallCache, scryfallCacheIsFresh } from './scryfall.js';
import { namesInGame, renderGame } from './render.js';

/** The vendored parser exits with this when Arena truncates Player.log on relaunch. */
const LOG_TRUNCATED = 75;

export interface WatchOptions {
  emit?: (line: string) => void;
  debounceMs?: number;
  pollMs?: number;
  gameOverDelayMs?: number;
  /** Finds the card database again when Arena relaunches, since an update replaces it. */
  findCarddb?: () => string | null;
  /** Stop after this many games end. */
  maxGames?: number;
  /** Download Scryfall's card data when the cache is missing or over a week old (ADR 0170). */
  refreshScryfall?: boolean;
  signal?: AbortSignal;
}

/** The game, its facts and its cards' rules text, as one event body. */
export function describeGame(game: GameState, cards: CardReference): string {
  const reference = cards.linesFor(namesInGame(game));
  const parts = [`<game>\n${renderGame(game, cards)}\n</game>`, `<facts>\n${boardFacts(game, cards).join('\n')}\n</facts>`];
  if (reference) parts.push(`<card_reference>\n${reference}\n</card_reference>`);
  return parts.join('\n');
}

/**
 * Follows the vendored parser's JSON snapshot of the current game and prints one event per
 * thing the coach acts on: the queue, a game starting, a decision point, a card the opponent
 * plays, the opponent's end step and a game ending. Everything but the queue and game lines
 * comes with the game, so the coach can speak without asking for it. Nothing is printed for a
 * prize event's decisions or plays (ADR 0164), whatever the coach is told.
 *
 * Each event that comes with the game is numbered (`[event N]`), and the newest number is
 * kept in a file, so `coach say --if-current N` can drop advice the game has moved past
 * (ADR 0169). Lethal on board for either side gets an event of its own, once per side per turn.
 */
export async function runWatch(
  playerLog: string,
  carddb: string,
  { emit: print = (line) => console.log(line), debounceMs = 1000, pollMs = 250, gameOverDelayMs = 3000, findCarddb, maxGames, refreshScryfall = false, signal }: WatchOptions = {},
): Promise<void> {
  const dataDir = ensureDataDir();
  const gameFile = liveGameFile();
  const eventFile = latestEventFile();
  const eventLog = eventLogFile();
  writeFileSync(eventLog, '');
  let eventNumber = 0;
  const emit = (line: string) => {
    eventNumber += 1;
    writeFileSync(eventFile, String(eventNumber));
    appendFileSync(eventLog, `${JSON.stringify({ event: eventNumber, at: new Date().toISOString(), text: line })}\n`);
    print(line);
  };
  /** An event that comes with the game, numbered so stale advice about it can be dropped. */
  const emitWithGame = (headline: string, game: GameState) => {
    emit(`${headline} [event ${eventNumber + 1}]\n${describeGame(game, cards)}`);
  };
  if (!existsSync(playerLog)) emit(`waiting for ${playerLog} (is Arena running with Detailed Logs on?)`);
  while (!existsSync(playerLog)) await sleep(2000, undefined, { signal });

  // A game under way when watching starts is reported as in progress, with no catch-up tip.
  const tail = readTail(playerLog);
  const inGameAtStart = tail.lastIndexOf('greToClientEvent') > tail.lastIndexOf('MatchState_GameComplete');

  let parserErr = '';
  const startParser = (cardsFile: string): ChildProcess => {
    rmSync(gameFile, { force: true });
    parserErr = '';
    const child = spawnPython([EXTRACTOR, '--no-progress', '--live-state-json', gameFile, '--archive-db', join(dataDir, 'games.sqlite3'), playerLog, cardsFile]);
    child.stderr?.on('data', (chunk: Buffer) => {
      parserErr = (parserErr + chunk.toString('utf8')).slice(-4000);
    });
    return child;
  };
  let parser = startParser(carddb);
  let cards = await CardReference.load(carddb);
  if (refreshScryfall && !scryfallCacheIsFresh()) {
    // Scryfall's text, type lines and reminders arrive with the next event once downloaded.
    refreshScryfallCache()
      .then(async () => {
        cards = await CardReference.load(carddb);
      })
      .catch((err: unknown) => process.stderr.write(`Couldn't refresh Scryfall's card data: ${String(err)}\n`));
  }

  let lastMtime = 0;
  let lastText = '';
  let game: GameState | null = null;
  let changedAt = 0;
  let firstRead = true;
  let resuming = false;
  let currentKey: string | null = null;
  const finished = new Set<string>();
  const announced = new Set<string>();
  const opponent = new OpponentTracker();
  let announcedEvent: string | null | undefined;
  let gamesOver = 0;

  try {
    while (!signal?.aborted) {
      if (parser.exitCode !== null) {
        if (parser.exitCode !== LOG_TRUNCATED) {
          emit(`error: the log reader stopped: ${parserErr.trim().split('\n').at(-1) ?? 'no message'}`);
          throw new Error(`The log reader stopped:\n${parserErr.slice(-2000)}`);
        }
        const found = findCarddb?.() ?? carddb;
        if (found !== carddb) cards = await CardReference.load(found);
        carddb = found;
        parser = startParser(carddb);
        lastMtime = 0;
      }

      const mtime = existsSync(gameFile) ? statSync(gameFile).mtimeMs : 0;
      if (mtime && mtime !== lastMtime) {
        lastMtime = mtime;
        const text = readFileSync(gameFile, 'utf8');
        let next: GameState | null = null;
        try {
          next = JSON.parse(text) as GameState;
        } catch {
          next = null;
        }
        if (next && text !== lastText) {
          lastText = text;
          changedAt = Date.now();
          const key = gameKey(next);
          const tips = tipsAllowed(next.eventId);
          if (next.eventId !== announcedEvent) {
            announcedEvent = next.eventId;
            const off = next.eventId ? 'off (prize event)' : 'off until a queue is known';
            emit(`queue ${next.eventId ?? 'unknown'}: live tips ${tips ? 'on' : off}`);
          }
          if (key !== currentKey) {
            currentKey = key;
            announced.clear();
            opponent.reset();
            if (next.result) {
              // The log's last game had already ended when watching started.
              finished.add(key);
            } else {
              const midGame = firstRead && inGameAtStart;
              emit(midGame ? `game in progress (turn ${next.turn})` : 'game started');
              resuming = midGame;
            }
          }
          firstRead = false;
          game = next;
          if (!finished.has(key)) {
            const played = opponent.update(next);
            if (tips && played.length && !resuming) {
              const respond = next.priority === 'me' && next.stack.length ? ' (you can respond)' : '';
              emitWithGame(`opponent played turn ${next.turn}: ${played.join('; ')}${respond}`, next);
            }
            const endKey = `${key}/${next.turn}/end`;
            if (tips && next.active === 'opponent' && next.phase === 'end' && !announced.has(endKey) && !resuming) {
              announced.add(endKey);
              emitWithGame(`opponent end step turn ${next.turn}`, next);
            }
            if (tips && !resuming) {
              const lethal = lethalOnBoard(combatTotals(next, cards));
              const mineKey = `${key}/${next.turn}/lethal/me`;
              if (lethal.mine && next.active === 'me' && !announced.has(mineKey)) {
                announced.add(mineKey);
                emitWithGame(`lethal turn ${next.turn}: you have lethal on board if it's unblocked`, next);
              }
              const theirsKey = `${key}/${next.turn}/lethal/opponent`;
              if (lethal.theirs && !announced.has(theirsKey)) {
                announced.add(theirsKey);
                emitWithGame(`lethal turn ${next.turn}: the opponent has lethal on board if nothing is blocked`, next);
              }
            }
            if (resuming) {
              // No catch-up decision for the moment watching started.
              const kind = decisionPoint(next);
              if (kind) announced.add(decisionKey(next, kind));
              resuming = false;
            }
            if (next.result) {
              finished.add(key);
              // Arena keeps writing the game's last messages for a moment after it ends.
              await sleep(gameOverDelayMs, undefined, { signal });
              emit('game over');
              gamesOver += 1;
              if (maxGames && gamesOver >= maxGames) return;
            }
          }
        }
      }

      if (game && currentKey && !finished.has(currentKey) && tipsAllowed(game.eventId) && Date.now() - changedAt >= debounceMs) {
        const kind = decisionPoint(game);
        const key = kind ? decisionKey(game, kind) : null;
        if (kind && key && !announced.has(key)) {
          announced.add(key);
          emitWithGame(`decision turn ${game.turn}: ${kind}`, game);
        }
      }
      await sleep(pollMs, undefined, { signal });
    }
  } catch (err) {
    if (!signal?.aborted) throw err;
  } finally {
    parser.kill();
  }
}
