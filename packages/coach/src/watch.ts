import type { ChildProcess } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CardReference } from './cards.js';
import { boardFacts } from './facts.js';
import { OpponentTracker } from './opponent.js';
import { EXTRACTOR, ensureDataDir, liveStateFile } from './paths.js';
import { latestDeck, latestEventId, readTail, tipsAllowed } from './policy.js';
import { spawnPython } from './python.js';
import { cardNames, decisionKey, decisionPoint, parse, type Snapshot } from './state.js';

const GAME_COMPLETE = 'MatchState_GameComplete';

/** Follows Player.log for the queue, the player's deck and finished games. */
export class LogWatcher {
  eventId: string | null = null;
  deck: number[] | null = null;
  gamesCompleted = 0;
  /** A game was under way in the log when watching started. */
  readonly inGameAtStart: boolean = false;
  /** Times Arena truncated the log, which it does when it relaunches. */
  restarts = 0;
  /** The log has grown since watching started. */
  grown = false;
  private offset = 0;
  private carry = '';

  constructor(private readonly path: string) {
    if (existsSync(path)) {
      const tail = readTail(path);
      this.eventId = latestEventId(tail);
      this.deck = latestDeck(tail);
      this.inGameAtStart = tail.lastIndexOf('greToClientEvent') > tail.lastIndexOf(GAME_COMPLETE);
      this.offset = statSync(path).size;
    }
  }

  poll(): void {
    if (!existsSync(this.path)) return;
    const size = statSync(this.path).size;
    if (size < this.offset) {
      // Arena truncates the log when it restarts.
      this.offset = 0;
      this.carry = '';
      this.restarts += 1;
    }
    if (size === this.offset) return;
    this.grown = true;
    const buffer = Buffer.alloc(size - this.offset);
    const fd = openSync(this.path, 'r');
    try {
      readSync(fd, buffer, 0, buffer.length, this.offset);
    } finally {
      closeSync(fd);
    }
    this.offset = size;
    const data = this.carry + buffer.toString('utf8');
    const cut = data.lastIndexOf('\n') + 1;
    const complete = data.slice(0, cut);
    this.carry = data.slice(cut);
    this.eventId = latestEventId(complete) ?? this.eventId;
    this.deck = latestDeck(complete) ?? this.deck;
    this.gamesCompleted += complete.split('\n').filter((line) => line.includes(GAME_COMPLETE)).length;
  }
}

export interface WatchOptions {
  emit?: (line: string) => void;
  debounceMs?: number;
  pollMs?: number;
  gameOverDelayMs?: number;
  /** Finds the card database again when Arena relaunches, since an update replaces it. */
  findCarddb?: () => string | null;
  /** Stop after this many games end. */
  maxGames?: number;
  signal?: AbortSignal;
}

/**
 * Follows Arena's log and prints one line per event the coach acts on: the queue, a game
 * starting, a decision point, a card the opponent played, the opponent's end step and a game
 * ending. All but the queue and game lines are followed by the board and its cards' rules
 * text, so the coach can speak without asking for them. Decision points are never printed in prize
 * events (ADR 0164), so live tips stay out of them whatever the coach is told.
 */
export async function runWatch(
  playerLog: string,
  carddb: string,
  {
    emit = (line) => console.log(line),
    debounceMs = 1000,
    pollMs = 250,
    gameOverDelayMs = 3000,
    findCarddb,
    maxGames,
    signal,
  }: WatchOptions = {},
): Promise<void> {
  const dataDir = ensureDataDir();
  const stateFile = liveStateFile();
  rmSync(stateFile, { force: true });
  if (!existsSync(playerLog)) emit(`waiting for ${playerLog} (is Arena running with Detailed Logs on?)`);
  while (!existsSync(playerLog)) await sleep(2000, undefined, { signal });

  const watcher = new LogWatcher(playerLog);
  let extractorErr = '';
  const startExtractor = (cards: string): ChildProcess => {
    rmSync(stateFile, { force: true });
    extractorErr = '';
    const child = spawnPython([
      EXTRACTOR,
      '--no-progress',
      '--live-state-file',
      stateFile,
      '--archive-db',
      join(dataDir, 'games.sqlite3'),
      playerLog,
      cards,
    ]);
    child.stderr?.on('data', (chunk: Buffer) => {
      extractorErr = (extractorErr + chunk.toString('utf8')).slice(-4000);
    });
    return child;
  };
  let extractor = startExtractor(carddb);
  let cards = await CardReference.load(carddb);
  let restarts = watcher.restarts;

  let lastMtime = 0;
  let current: Snapshot | null = null;
  // The parser also writes a snapshot of the log's last game when that game finished in an
  // earlier session. Such a snapshot is noted but not announced, and gets no decisions.
  let currentIsStale = false;
  // The parser rewrites the snapshot of a game after it ends; that isn't a new game. The
  // snapshot's game number counts matches, so the next game of a best-of-three shares it and
  // is told apart by its turn count starting again.
  let finished: { game: string; turn: number } | null = null;
  let changedAt = 0;
  // A game already under way gets no catch-up decision for the moment watching started.
  let resuming = watcher.inGameAtStart;
  let playing = watcher.inGameAtStart;
  const announced = new Set<string>();
  let ended = watcher.gamesCompleted;
  let gamesOver = 0;
  let announcedEvent: string | null | undefined;
  const opponent = new OpponentTracker();
  const endSteps = new Set<string>();
  const withBoard = (headline: string, snap: Snapshot) => {
    const reference = cards.linesFor(cardNames(snap.text));
    const lines = [headline, `<current_state>\n${snap.text}\n</current_state>`, `<facts>\n${boardFacts(snap, cards).join('\n')}\n</facts>`];
    if (reference) lines.push(`<card_reference>\n${reference}\n</card_reference>`);
    return lines.join('\n');
  };

  try {
    while (!signal?.aborted) {
      if (extractor.exitCode !== null) {
        emit(`error: the log reader stopped: ${extractorErr.trim().split('\n').at(-1) ?? 'no message'}`);
        throw new Error(`The log reader stopped:\n${extractorErr.slice(-2000)}`);
      }
      watcher.poll();
      if (watcher.restarts > restarts) {
        // The parser only follows the file it opened, so start it again on the new log.
        restarts = watcher.restarts;
        extractor.kill();
        const found = findCarddb?.() ?? carddb;
        if (found !== carddb) cards = await CardReference.load(found);
        carddb = found;
        extractor = startExtractor(carddb);
        lastMtime = 0;
        current = null;
        currentIsStale = false;
        resuming = false;
        playing = false;
        announced.clear();
        opponent.reset();
      }

      const eventId = watcher.eventId;
      const tips = tipsAllowed(eventId);
      if (eventId !== announcedEvent) {
        announcedEvent = eventId;
        const off = eventId ? 'off (prize event)' : 'off until a queue is known';
        emit(`queue ${eventId ?? 'unknown'}: live tips ${tips ? 'on' : off}`);
      }

      // Arena can log a game's end more than once (best-of-three logs do), so a game is only
      // over once per game that was under way.
      if (watcher.gamesCompleted > ended && !playing) ended = watcher.gamesCompleted;
      if (watcher.gamesCompleted > ended) {
        ended = watcher.gamesCompleted;
        playing = false;
        // Arena keeps writing the game's last messages for a moment after it ends.
        await sleep(gameOverDelayMs, undefined, { signal });
        emit('game over');
        announced.clear();
        opponent.reset();
        if (current) finished = { game: current.game, turn: current.turn };
        current = null;
        gamesOver += 1;
        if (maxGames && gamesOver >= maxGames) return;
      }

      const mtime = existsSync(stateFile) ? statSync(stateFile).mtimeMs : 0;
      if (mtime && mtime !== lastMtime) {
        lastMtime = mtime;
        const snap = parse(readFileSync(stateFile, 'utf8'));
        const afterTheEnd = finished !== null && snap?.game === finished.game && snap.turn >= finished.turn;
        if (snap && ((!resuming && !watcher.grown) || afterTheEnd)) {
          current = snap;
          currentIsStale = true;
        } else if (snap && snap.text !== current?.text) {
          if (!current || currentIsStale || snap.game !== current.game || snap.turn < current.turn) {
            emit(resuming ? `game in progress (turn ${snap.turn})` : 'game started');
            playing = true;
            opponent.reset();
          }
          const played = opponent.update(snap);
          if (tips && played.length && !resuming) {
            const respond = snap.priority === 'ME' && snap.stack ? ' (you can respond)' : '';
            emit(withBoard(`opponent played turn ${snap.turn}: ${played.join('; ')}${respond}`, snap));
          }
          const endKey = `${snap.game}/${snap.turn}`;
          if (tips && snap.active === 'OPP' && snap.phase === 'end' && !endSteps.has(endKey) && !resuming) {
            endSteps.add(endKey);
            emit(withBoard(`opponent end step turn ${snap.turn}`, snap));
          }
          currentIsStale = false;
          if (resuming) {
            const kind = decisionPoint(snap);
            if (kind) announced.add(decisionKey(snap, kind));
            resuming = false;
          }
          current = snap;
          changedAt = Date.now();
        }
      }

      if (tips && current && !currentIsStale && Date.now() - changedAt >= debounceMs) {
        const kind = decisionPoint(current);
        const key = kind ? decisionKey(current, kind) : null;
        // The opponent's spells are reported as they're played, so responding needs no event of its own.
        if (kind && kind !== 'respond' && key && !announced.has(key)) {
          announced.add(key);
          emit(withBoard(`decision turn ${current.turn}: ${kind}`, current));
        }
      }
      await sleep(pollMs, undefined, { signal });
    }
  } catch (err) {
    if (!signal?.aborted) throw err;
  } finally {
    extractor.kill();
  }
}
