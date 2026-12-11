import type { ChildProcess } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { EXTRACTOR, ensureDataDir, liveStateFile } from './paths.js';
import { latestDeck, latestEventId, readTail, tipsAllowed } from './policy.js';
import { spawnPython } from './python.js';
import { decisionKey, decisionPoint, parse, type Snapshot } from './state.js';

const GAME_COMPLETE = 'MatchState_GameComplete';

/** Follows Player.log for the queue, the player's deck and finished games. */
export class LogWatcher {
  eventId: string | null = null;
  deck: number[] | null = null;
  gamesCompleted = 0;
  /** A game was under way in the log when watching started. */
  readonly inGameAtStart: boolean = false;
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
    }
    if (size === this.offset) return;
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
  maxGames?: number;
  signal?: AbortSignal;
}

/**
 * Follows Arena's log and prints one line per event the coach acts on: the queue, a game
 * starting, a decision point and a game ending. Decision points are never printed in prize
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
  const extractor: ChildProcess = spawnPython([
    EXTRACTOR,
    '--no-progress',
    '--live-state-file',
    stateFile,
    '--archive-db',
    join(dataDir, 'games.sqlite3'),
    playerLog,
    carddb,
  ]);
  let extractorErr = '';
  extractor.stderr?.on('data', (chunk: Buffer) => {
    extractorErr = (extractorErr + chunk.toString('utf8')).slice(-4000);
  });

  let lastMtime = 0;
  let current: Snapshot | null = null;
  let changedAt = 0;
  // A game already under way gets no catch-up decision for the moment watching started.
  let resuming = watcher.inGameAtStart;
  const announced = new Set<string>();
  let ended = watcher.gamesCompleted;
  let announcedEvent: string | null | undefined;

  try {
    while (!signal?.aborted) {
      if (extractor.exitCode !== null) {
        emit(`error: the log reader stopped: ${extractorErr.trim().split('\n').at(-1) ?? 'no message'}`);
        throw new Error(`The log reader stopped:\n${extractorErr.slice(-2000)}`);
      }
      watcher.poll();

      const eventId = watcher.eventId;
      const tips = tipsAllowed(eventId);
      if (eventId !== announcedEvent) {
        announcedEvent = eventId;
        const off = eventId ? 'off (prize event)' : 'off until a queue is known';
        emit(`queue ${eventId ?? 'unknown'}: live tips ${tips ? 'on' : off}`);
      }

      if (watcher.gamesCompleted > ended) {
        ended = watcher.gamesCompleted;
        // Arena keeps writing the game's last messages for a moment after it ends.
        await sleep(gameOverDelayMs, undefined, { signal });
        emit('game over');
        announced.clear();
        current = null;
        if (maxGames && ended >= maxGames) return;
      }

      const mtime = existsSync(stateFile) ? statSync(stateFile).mtimeMs : 0;
      if (mtime && mtime !== lastMtime) {
        lastMtime = mtime;
        const snap = parse(readFileSync(stateFile, 'utf8'));
        if (snap && snap.text !== current?.text) {
          if (!current || snap.game !== current.game) {
            emit(resuming ? `game in progress (turn ${snap.turn})` : 'game started');
          }
          if (resuming) {
            const kind = decisionPoint(snap);
            if (kind) announced.add(decisionKey(snap, kind));
            resuming = false;
          }
          current = snap;
          changedAt = Date.now();
        }
      }

      if (tips && current && Date.now() - changedAt >= debounceMs) {
        const kind = decisionPoint(current);
        const key = kind ? decisionKey(current, kind) : null;
        if (kind && key && !announced.has(key)) {
          announced.add(key);
          emit(`decision turn ${current.turn}: ${kind}`);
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
