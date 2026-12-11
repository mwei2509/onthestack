const STATE_RE =
  /^STATE game=(?<game>\S+) turn=(?<turn>\d+) phase=(?<phase>\S+) active=(?<active>\S+) priority=(?<priority>\S+)/;
const OPP_LABEL_RE = /OPP\(([^)]*)\)/g;
const LIFE_RE = /^(ME|OPP) life=(\S+) hand=(\d+)/;

export type DecisionKind = 'mulligan' | 'main_phase' | 'blocks' | 'respond' | 'choice';

export interface Snapshot {
  text: string;
  game: string;
  turn: number;
  phase: string;
  active: string;
  priority: string;
  myHand: number;
  life: Record<string, string>;
  stack: string;
  /** A choice between cards waiting on her, from the parser's CHOICE line. */
  choice: string;
}

export function sanitize(text: string): string {
  const names = new Set([...text.matchAll(OPP_LABEL_RE)].map((m) => m[1] ?? ''));
  let out = text.replace(OPP_LABEL_RE, 'OPP');
  for (const name of names) {
    if (name) out = out.split(name).join('Opponent');
  }
  return out;
}

export function parse(raw: string): Snapshot | null {
  const text = sanitize(raw.trim());
  const lines = text.split('\n');
  if (!lines.at(-1)?.startsWith('END_STATE')) return null;
  const groups = STATE_RE.exec(lines[0] ?? '')?.groups;
  if (!groups) return null;
  const snap: Snapshot = {
    text,
    game: groups.game ?? '?',
    turn: Number(groups.turn),
    phase: groups.phase ?? 'setup',
    active: (groups.active ?? '-').split('(')[0] ?? '-',
    priority: (groups.priority ?? '-').split('(')[0] ?? '-',
    myHand: 0,
    life: {},
    stack: '',
    choice: '',
  };
  for (const line of lines.slice(1)) {
    const life = LIFE_RE.exec(line);
    if (life) {
      const [, who = '', total = '', hand = '0'] = life;
      snap.life[who] = total;
      if (who === 'ME') snap.myHand = Number(hand);
    } else if (line.startsWith('STACK ')) {
      snap.stack = line.slice('STACK '.length);
    } else if (line.startsWith('CHOICE ')) {
      snap.choice = line.slice('CHOICE '.length);
    }
  }
  return snap;
}

export function decisionPoint(snap: Snapshot): DecisionKind | null {
  const myPriority = snap.priority === 'ME';
  const myTurn = snap.active === 'ME';
  // Arena waits for her pick whoever holds priority, often mid-way through the opponent's spell.
  if (snap.choice) return 'choice';
  if (snap.turn === 0 && snap.myHand >= 1) return 'mulligan';
  if (!myPriority) return null;
  if (snap.stack && !myTurn) return 'respond';
  if (myTurn && snap.phase === 'pre_combat_main' && !snap.stack) return 'main_phase';
  if (!myTurn && snap.phase === 'declare_blockers') return 'blocks';
  return null;
}

export function decisionKey(snap: Snapshot, kind: DecisionKind): string {
  const detail = kind === 'respond' ? snap.stack : kind === 'choice' ? snap.choice : '';
  return JSON.stringify([snap.game, snap.turn, kind, detail]);
}

/** Splits '{2x Foo; Bar (1/1; deathtouch)}' into ['Foo', 'Bar'], ignoring ';' inside brackets. */
export function splitNames(braced: string): string[] {
  const inner = braced.trim().replace(/^\{+|\}+$/g, '');
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of inner) {
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ';' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  const names: string[] = [];
  for (const part of parts) {
    const name = part
      .trim()
      .replace(/\s*[([].*$/, '')
      .replace(/^\d+x\s+/, '')
      .replace(/^Token\s+/, '');
    if (name && name !== '-' && !/^\d+ unknown cards?$/.test(name)) names.push(name);
  }
  return names;
}

const WHO_PREFIX_RE = /^(?:ME|OPP|\?)(?: spell| ability)?: /;
const PLAYERS = new Set(['ME', 'OPP', '?']);

export function cardNames(text: string): string[] {
  const seen: string[] = [];
  for (const [braced] of text.matchAll(/\{[^{}]*\}/g)) {
    // Stack and COMBAT entries read 'OPP spell: Name' and 'OPP: Attacker -> Target'.
    for (const entry of splitNames(braced)) {
      for (const part of entry.replace(WHO_PREFIX_RE, '').split(' -> ')) {
        const name = part.trim();
        if (name && !name.includes('=') && !PLAYERS.has(name) && !seen.includes(name)) seen.push(name);
      }
    }
  }
  return seen;
}
