import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURES } from './paths.js';
import { pastPractice, playOrDraw, saveReview, transcript } from './transcript.js';

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'coach-home-'));
  mkdirSync(join(home, 'reviews'));
  process.env.ARENA_COACH_HOME = home;
});
afterEach(() => {
  delete process.env.ARENA_COACH_HOME;
});

describe('pastPractice', () => {
  it('reads the last few practice focuses', () => {
    writeFileSync(join(home, 'practice.md'), ['- a', 'noise', '- b', '- c'].join('\n'));
    expect(pastPractice(home, 2)).toEqual(['b', 'c']);
    expect(pastPractice(join(home, 'missing'))).toEqual([]);
  });
});

describe('playOrDraw', () => {
  it('reads who took turn 1', () => {
    expect(playOrDraw('===== GAME 1 =====\n=== Turn 1: Me ===\n=== Turn 2: Opponent ===')).toBe('play');
    expect(playOrDraw('=== Turn 1: Opponent ===\n=== Turn 2: Me ===')).toBe('draw');
    expect(playOrDraw('no turns')).toBeNull();
  });
});

describe('saveReview', () => {
  it('saves the review with its transcript and remembers the practice focus', () => {
    const game = '===== GAME 1: MATCH 202d2b4e-725b =====\nTurn 1';
    const path = saveReview(home, '## Summary\nYou won.\n\nPRACTICE: count attackers before blocking', game, new Date(2026, 11, 10, 9, 5));
    expect(path).toBe(join(home, 'reviews', '2026-12-10_0905_202d2b4e.md'));
    expect(readFileSync(path, 'utf8')).toContain('<summary>Transcript</summary>');
    expect(readFileSync(join(home, 'practice.md'), 'utf8')).toBe('- 2026-12-10: count attackers before blocking\n');
  });
});

const LOG = join(FIXTURES, 'tabi-cat-room.log');

describe.skipIf(!existsSync(LOG))('transcript on a saved game (pnpm fixtures)', () => {
  it('prints the last game turn by turn, with the opponent unnamed', async () => {
    const text = await transcript(LOG, join(FIXTURES, 'stub.mtga'));
    expect(text).toMatch(/^===== GAME 1: MATCH /);
    expect(text).toContain("Opponent's hand: 7 unknown cards");
  });
});
