import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Both src/*.ts (under vitest) and the built dist/index.js sit one level below the package root.
const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const EXTRACTOR = join(PACKAGE_ROOT, 'vendor', 'mtga_extract_games.py');
export const CARD_METADATA_SCRIPT = join(PACKAGE_ROOT, 'python', 'card_metadata.py');
export const FIXTURES = join(PACKAGE_ROOT, 'fixtures');

const MAC_PLAYER_LOG = join(homedir(), 'Library/Logs/Wizards Of The Coast/MTGA/Player.log');
const WIN_PLAYER_LOG = join(homedir(), 'AppData/LocalLow/Wizards Of The Coast/MTGA/Player.log');
const MAC_CARDDB_DIR = join(homedir(), 'Library/Application Support/com.wizards.mtga/Downloads/Raw');

export function expandHome(path: string): string {
  return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path;
}

export function dataDir(): string {
  return expandHome(process.env.ARENA_COACH_HOME ?? join(homedir(), '.arena-coach'));
}

export function ensureDataDir(): string {
  const dir = dataDir();
  mkdirSync(join(dir, 'reviews'), { recursive: true });
  return dir;
}

/** The current game as JSON, kept up to date by `watch` through the vendored parser. */
export function liveGameFile(): string {
  return join(dataDir(), 'live_game.json');
}

/** The number of the newest event `watch` printed, so stale advice can be dropped (ADR 0169). */
export function latestEventFile(): string {
  return join(dataDir(), 'latest_event.txt');
}

/** Scryfall's Arena printings, trimmed (ADR 0170). */
export function scryfallCacheFile(): string {
  return join(dataDir(), 'scryfall-cards.json');
}

/** Every event the current `watch` printed, one JSON object per line, for the MCP server. */
export function eventLogFile(): string {
  return join(dataDir(), 'events.jsonl');
}

export function defaultPlayerLog(): string {
  if (process.env.LOG) return expandHome(process.env.LOG);
  return process.platform === 'win32' ? WIN_PLAYER_LOG : MAC_PLAYER_LOG;
}

export function defaultCarddb(): string | null {
  if (process.env.CARDDB) return expandHome(process.env.CARDDB);
  if (!existsSync(MAC_CARDDB_DIR)) return null;
  const newest = readdirSync(MAC_CARDDB_DIR)
    .filter((name) => /^Raw_CardDatabase_.*\.mtga$/.test(name))
    .map((name) => join(MAC_CARDDB_DIR, name))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)
    .at(-1);
  return newest ?? null;
}
