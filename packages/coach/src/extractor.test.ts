import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameState } from './game.js';
import { EXTRACTOR, FIXTURES } from './paths.js';
import { spawnPython } from './python.js';

const LOG = join(FIXTURES, 'tabi-cat-room.log');
const CARDDB = join(FIXTURES, 'stub.mtga');

describe.skipIf(!existsSync(LOG))('vendored parser on a saved game (pnpm fixtures)', () => {
  it('writes a JSON snapshot with the queue, deck and result, and no screen names', async () => {
    const gameFile = join(mkdtempSync(join(tmpdir(), 'coach-live-')), 'live_game.json');
    const child = spawnPython([EXTRACTOR, '--no-progress', '--no-archive-db', '--live-state-json', gameFile, LOG, CARDDB]);
    const deadline = Date.now() + 15_000;
    while (!existsSync(gameFile) || !readFileSync(gameFile, 'utf8').includes('"result": {')) {
      if (Date.now() > deadline) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    child.kill();
    const text = readFileSync(gameFile, 'utf8');
    const game = JSON.parse(text) as GameState;
    expect(game.eventId).toBe('Play');
    expect(game.deck).toHaveLength(60);
    expect(game.result).not.toBeNull();
    expect(game.players.me?.hand.length).toBe(game.players.me?.handCount);
    expect(text).not.toContain('Tabi_Cat');
    expect(text).not.toContain('Chasparos');
  });
});
