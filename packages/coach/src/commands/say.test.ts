import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isStale } from './say.js';

describe('isStale', () => {
  it('is stale once watch has printed a newer event', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'coach-say-')), 'latest_event.txt');
    expect(isStale(3, file)).toBe(false);
    writeFileSync(file, '3');
    expect(isStale(3, file)).toBe(false);
    writeFileSync(file, '4');
    expect(isStale(3, file)).toBe(true);
  });
});
