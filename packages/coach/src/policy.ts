import { closeSync, openSync, readSync, statSync } from 'node:fs';

// Prize events (cash or Qualifier prizes) fall under Wizards' Play Policy, so they get no
// live tips, only the postgame review (ADR 0164). Every other queue gets tips.
const PRIZE_EVENT_RE = /arena_?open|arena_?direct|qualifier|championship/i;

const EVENT_RE = /"eventId"\s*:\s*"([^"]+)"/g;
const DECK_RE = /"deckMessage"\s*:\s*\{\s*"deckCards"\s*:\s*\[([0-9,\s]*)\]/g;

export function tipsAllowed(eventId: string | null | undefined): boolean {
  return Boolean(eventId) && !PRIZE_EVENT_RE.test(eventId ?? '');
}

export function latestEventId(data: string): string | null {
  return [...data.matchAll(EVENT_RE)].at(-1)?.[1] ?? null;
}

/** The player's own decklist, as Arena card ids, from the last game start in a log chunk. */
export function latestDeck(data: string): number[] | null {
  const list = [...data.matchAll(DECK_RE)].at(-1)?.[1];
  if (list === undefined) return null;
  return list
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);
}

export function readTail(path: string, bytes = 8_000_000): string {
  const size = statSync(path).size;
  const length = Math.min(size, bytes);
  const buffer = Buffer.alloc(length);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, buffer, 0, length, size - length);
  } finally {
    closeSync(fd);
  }
  return buffer.toString('utf8');
}
