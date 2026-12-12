import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXTRACTOR, FIXTURES } from './paths.js';
import { spawnPython } from './python.js';
import { cardNames, parse } from './state.js';

const LOG = join(FIXTURES, 'tabi-cat-room.log');
const CARDDB = join(FIXTURES, 'stub.mtga');

describe.skipIf(!existsSync(LOG))('vendored parser on a saved game (pnpm fixtures)', () => {
  it('writes a live snapshot the coach can read', async () => {
    const stateFile = join(mkdtempSync(join(tmpdir(), 'coach-live-')), 'live_state.txt');
    const child = spawnPython([EXTRACTOR, '--no-progress', '--no-archive-db', '--live-state-file', stateFile, LOG, CARDDB]);
    const deadline = Date.now() + 15_000;
    while (!existsSync(stateFile) || !readFileSync(stateFile, 'utf8').includes('turn=11')) {
      if (Date.now() > deadline) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    child.kill();
    const snap = parse(readFileSync(stateFile, 'utf8'));
    expect(snap?.turn).toBe(11);
    expect(snap?.text).not.toContain('Tabi_Cat');
    expect(cardNames(snap?.text ?? '')).toContain('Card 105178');
  });
});
