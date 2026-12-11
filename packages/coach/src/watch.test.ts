import { appendFileSync, copyFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURES } from './paths.js';
import { replay } from './replay.js';
import { LogWatcher, runWatch } from './watch.js';

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'coach-live-'));
  process.env.ARENA_COACH_HOME = home;
});
afterEach(() => {
  delete process.env.ARENA_COACH_HOME;
});

describe('LogWatcher', () => {
  it('picks up the queue, deck and finished games as the log grows', () => {
    const log = join(home, 'Player.log');
    writeFileSync(log, '{"eventId": "Ladder"}\n');
    const watcher = new LogWatcher(log);
    expect(watcher.eventId).toBe('Ladder');
    expect(watcher.inGameAtStart).toBe(false);

    appendFileSync(log, '{"eventId": "Play"}\n{"deckMessage": { "deckCards": [1, 2]}}\nMatchState_GameCompl');
    watcher.poll();
    expect([watcher.eventId, watcher.deck, watcher.gamesCompleted]).toEqual(['Play', [1, 2], 0]);

    appendFileSync(log, 'ete\n');
    watcher.poll();
    expect(watcher.gamesCompleted).toBe(1);
  });

  it('starts over when Arena truncates the log', () => {
    const log = join(home, 'Player.log');
    writeFileSync(log, `${'x'.repeat(100)}\n`);
    const watcher = new LogWatcher(log);
    writeFileSync(log, '{"eventId": "AIBotMatch"}\n');
    watcher.poll();
    expect(watcher.eventId).toBe('AIBotMatch');
  });
});


const SAVED = join(FIXTURES, 'tabi-cat-room.log');
const CARDDB = join(FIXTURES, 'stub.mtga');

describe.skipIf(!existsSync(SAVED))('runWatch on a replayed game (pnpm fixtures)', () => {
  it('prints the queue, the game, its decision points and the end, once each', async () => {
    const log = join(home, 'Player.log');
    writeFileSync(log, '');
    const lines: string[] = [];
    setTimeout(() => void replay(SAVED, log, { secondsPerEvent: 0.05, pauseAfterGame: 4 }), 500);
    await runWatch(log, CARDDB, { emit: (line) => lines.push(line), debounceMs: 150, gameOverDelayMs: 500, maxGames: 1 });
    expect(lines[0]).toBe('queue unknown: live tips off until a queue is known');
    expect(lines).toContain('game started');
    expect(lines.some((l) => /^queue \S+: live tips on$/.test(l))).toBe(true);
    const decision = lines.find((l) => /^decision turn \d+: main_phase\n/.test(l));
    expect(decision).toContain('<current_state>\nSTATE game=');
    expect(decision).toContain('<facts>\nYour untapped mana: ');
    const played = lines.filter((l) => l.startsWith('opponent played turn '));
    expect(played.length).toBeGreaterThan(0);
    expect(played[0]).toMatch(/^opponent played turn \d+: Card \d+.*\n<current_state>/);
    expect(lines.some((l) => /^decision turn \d+: respond/.test(l))).toBe(false);
    expect(lines.at(-1)).toBe('game over');
    expect(new Set(lines).size).toBe(lines.length);
  }, 60_000);

  it("doesn't announce the last session's finished game, and follows Arena when it restarts the log", async () => {
    const log = join(home, 'Player.log');
    copyFileSync(join(FIXTURES, 'multigame.log'), log);
    const lines: string[] = [];
    let carddbLookups = 0;
    // Arena truncates Player.log when it relaunches, and an update can replace the card database.
    setTimeout(() => void replay(SAVED, log, { secondsPerEvent: 0.05, pauseAfterGame: 4 }), 3000);
    await runWatch(log, CARDDB, {
      emit: (line) => lines.push(line),
      findCarddb: () => {
        carddbLookups += 1;
        return CARDDB;
      },
      debounceMs: 150,
      gameOverDelayMs: 500,
      maxGames: 1,
    });
    expect(lines.filter((l) => l === 'game started' || l.startsWith('game in progress'))).toEqual(['game started']);
    expect(lines.some((l) => /^decision turn \d+: main_phase\n/.test(l))).toBe(true);
    expect(lines.at(-1)).toBe('game over');
    expect(carddbLookups).toBe(1);
  }, 60_000);

  it('reports each game of a best-of-three once, and not the finished game again', async () => {
    const log = join(home, 'Player.log');
    writeFileSync(log, '');
    const lines: string[] = [];
    setTimeout(() => void replay(join(FIXTURES, 'multigame.log'), log, { secondsPerEvent: 0.01, pauseAfterGame: 3 }), 500);
    await runWatch(log, CARDDB, { emit: (line) => lines.push(line.split('\n')[0] ?? ''), debounceMs: 100, gameOverDelayMs: 500, maxGames: 2 });
    expect(lines.filter((l) => l === 'game started' || l === 'game over')).toEqual(['game started', 'game over', 'game started', 'game over']);
    const second = lines.slice(lines.indexOf('game over') + 1);
    expect(second.slice(0, second.indexOf('game started')).some((l) => l.startsWith('decision') || l.startsWith('opponent'))).toBe(false);
  }, 120_000);
});
