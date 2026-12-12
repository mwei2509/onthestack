import { copyFileSync, existsSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EXTRACTOR, FIXTURES } from './paths.js';
import { runPython } from './python.js';
import { transcript } from './transcript.js';

// Arena keeps the current Player.log, the previous session's Player-prev.log and dated
// copies of every session ("UTC_Log - …"), and the parser reads them all for the default
// Player.log. The dated copy of tonight's session already holds tonight's games.
let home: string;
let savedHome: string | undefined;
let logs: { current: string; previous: string; dated: string };

function at(path: string, isoDate: string) {
  const time = new Date(isoDate);
  utimesSync(path, time, time);
}

beforeEach(() => {
  savedHome = process.env.HOME;
  home = mkdtempSync(join(tmpdir(), 'coach-logs-'));
  process.env.HOME = home;
  process.env.ARENA_COACH_HOME = join(home, '.arena-coach');
  const playerDir = join(home, 'Library/Logs/Wizards Of The Coast/MTGA');
  const datedDir = join(home, 'Library/Application Support/com.wizards.mtga/Logs/Logs');
  mkdirSync(playerDir, { recursive: true });
  mkdirSync(datedDir, { recursive: true });
  logs = {
    current: join(playerDir, 'Player.log'),
    previous: join(playerDir, 'Player-prev.log'),
    dated: join(datedDir, 'UTC_Log - 12-11-2026 06.14.03.log'),
  };
});

afterEach(() => {
  process.env.HOME = savedHome;
  delete process.env.ARENA_COACH_HOME;
});

describe("the parser's log files", () => {
  it('are read oldest first, with Player.log last', async () => {
    for (const path of Object.values(logs)) writeFileSync(path, '');
    at(logs.previous, '2026-11-28T08:25:00Z');
    at(logs.dated, '2026-12-11T06:36:00Z');
    at(logs.current, '2026-12-11T06:32:00Z');
    const script = [
      'import sys, json',
      'from pathlib import Path',
      `sys.path.insert(0, ${JSON.stringify(join(EXTRACTOR, '..'))})`,
      'import mtga_extract_games as m',
      'print(json.dumps([p.name for p in m.player_log_paths_for_reading(Path(sys.argv[1]))]))',
    ].join('\n');
    const result = await runPython(['-c', script, logs.current]);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual(['Player-prev.log', 'UTC_Log - 12-11-2026 06.14.03.log', 'Player.log']);
  });
});

const TONIGHT = join(FIXTURES, 'tabi-cat-room.log');
const NOVEMBER = join(FIXTURES, 'multigame.log');

describe.skipIf(!existsSync(TONIGHT))('the latest game across log files (pnpm fixtures)', () => {
  it('is the one played last, not the one read last', async () => {
    copyFileSync(NOVEMBER, logs.previous);
    copyFileSync(TONIGHT, logs.dated);
    copyFileSync(TONIGHT, logs.current);
    at(logs.previous, '2026-11-28T08:25:00Z');
    at(logs.dated, '2026-12-11T06:36:00Z');
    at(logs.current, '2026-12-11T06:32:00Z');
    const carddb = join(FIXTURES, 'stub.mtga');
    expect(await transcript(logs.current, carddb, 1)).toMatch(/MATCH 202d2b4e-/);
    expect(await transcript(logs.current, carddb, 2)).toMatch(/MATCH 8f8dc28c-/);
  }, 60_000);
});
