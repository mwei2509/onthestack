import type { Snapshot } from './state.js';

export interface StackEntry {
  who: string;
  kind: 'spell' | 'ability';
  name: string;
}

const STACK_ENTRY_RE = /^(\S+) (spell|ability): (.+)$/;

/** Splits on ';' outside brackets, so '(2/1; flying)' stays with its card. */
export function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if ('([{'.includes(ch)) depth += 1;
    else if (')]}'.includes(ch)) depth -= 1;
    if (ch === ';' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function stackEntries(snap: Snapshot): StackEntry[] {
  const inner = snap.stack.trim().replace(/^\{/, '').replace(/\}$/, '');
  return splitTopLevel(inner).flatMap((part) => {
    const m = STACK_ENTRY_RE.exec(part);
    return m ? [{ who: m[1] ?? '?', kind: m[2] as StackEntry['kind'], name: m[3] ?? '' }] : [];
  });
}

export interface BoardEntry {
  tapped: boolean;
  count: number;
  name: string;
  /** The parenthesised details, e.g. '2/1; flying' and 'summoning sick'. */
  details: string[];
  token: boolean;
}

/** The entries of one group ('land', 'creature'...) of a 'ME board' or 'OPP board' line. */
export function boardEntries(snap: Snapshot, who: 'ME' | 'OPP', group: string): BoardEntry[] {
  const board = snap.text.split('\n').find((line) => line.startsWith(`${who} board `));
  if (!board) return [];
  const start = board.indexOf(` ${group}[`);
  if (start < 0) return [];
  let depth = 0;
  let end = start + group.length + 2;
  for (; end < board.length; end += 1) {
    const ch = board[end] ?? '';
    if ('([{'.includes(ch)) depth += 1;
    else if (')}'.includes(ch)) depth -= 1;
    else if (ch === ']' && depth === 0) break;
  }
  const inner = board.slice(start + group.length + 2, end);
  const entries: BoardEntry[] = [];
  for (const [, state = 'u', braced = ''] of inner.matchAll(/([ut])=\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
    for (const part of splitTopLevel(braced)) {
      const count = Number(/^(\d+)x /.exec(part)?.[1] ?? 1);
      const rest = part.replace(/^\d+x /, '');
      const name = rest.replace(/\s*\(.*$/, '').trim();
      const details = [...rest.matchAll(/\(([^()]*)\)/g)].map((m) => m[1] ?? '');
      if (name) entries.push({ tapped: state === 't', count, name: name.replace(/^Token /, ''), details, token: name.startsWith('Token ') });
    }
  }
  return entries;
}

/** One name per copy of the opponent's nonland permanents, tokens left out. */
export function opponentPermanents(snap: Snapshot): string[] {
  const names: string[] = [];
  for (const group of ['noncreature', 'creature', 'other']) {
    for (const entry of boardEntries(snap, 'OPP', group)) {
      // Tokens come from cards already named, so they'd only repeat them.
      if (entry.token) continue;
      for (let i = 0; i < entry.count; i += 1) names.push(entry.name);
    }
  }
  return names;
}

function countNames(names: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return counts;
}

/**
 * Names what the opponent just played: each spell when it appears on the stack, and any
 * nonland permanent that arrived without being seen there (a spell that resolved between
 * two snapshots, or a token). A permanent already named as a spell isn't named again.
 */
export class OpponentTracker {
  private seen = false;
  private stack = new Map<string, number>();
  private board = new Map<string, number>();
  private castNotLanded = new Map<string, number>();

  reset(): void {
    this.seen = false;
    this.stack.clear();
    this.board.clear();
    this.castNotLanded.clear();
  }

  update(snap: Snapshot): string[] {
    const spells = countNames(stackEntries(snap).filter((e) => e.who === 'OPP' && e.kind === 'spell').map((e) => e.name));
    const board = countNames(opponentPermanents(snap));
    const played: string[] = [];
    if (this.seen) {
      for (const [name, n] of spells) {
        for (let i = this.stack.get(name) ?? 0; i < n; i += 1) {
          played.push(name);
          this.castNotLanded.set(name, (this.castNotLanded.get(name) ?? 0) + 1);
        }
      }
      for (const [name, n] of board) {
        for (let i = this.board.get(name) ?? 0; i < n; i += 1) {
          const cast = this.castNotLanded.get(name) ?? 0;
          if (cast > 0) this.castNotLanded.set(name, cast - 1);
          else played.push(name);
        }
      }
    }
    this.seen = true;
    this.stack = spells;
    this.board = board;
    return played;
  }
}
