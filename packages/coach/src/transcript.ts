import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXTRACTOR, ensureDataDir } from './paths.js';
import { runPython } from './python.js';

const HEADER_RE = /^===== GAME (\d+): MATCH (\S+) =====/m;
const PRACTICE_RE = /^PRACTICE:\s*(.+)$/gm;

export async function transcript(playerLog: string, carddb: string, nthFromEnd = 1): Promise<string> {
  const archive = join(ensureDataDir(), 'games.sqlite3');
  const args = [EXTRACTOR, '--no-progress', '--colour', 'never', '--nth-from-end', String(nthFromEnd), '--archive-db', archive];
  const result = await runPython([...args, playerLog, carddb]);
  const header = HEADER_RE.exec(result.stdout);
  if (result.code !== 0 || !header) {
    throw new Error(`Couldn't extract a game transcript.\n${(result.stderr || result.stdout).slice(-2000)}`);
  }
  return result.stdout.slice(header.index);
}

/** Whoever takes turn 1 is on the play. */
export function playOrDraw(text: string): 'play' | 'draw' | null {
  const first = /^=== Turn 1: (Me|Opponent) ===$/m.exec(text)?.[1];
  return first === 'Me' ? 'play' : first === 'Opponent' ? 'draw' : null;
}

export function matchId(text: string): string {
  return HEADER_RE.exec(text)?.[2]?.slice(0, 8) ?? 'game';
}

export function pastPractice(dataDir: string, limit = 5): string[] {
  const path = join(dataDir, 'practice.md');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim())
    .slice(-limit);
}

function stamp(now: Date): { day: string; minute: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return { day, minute: `${day}_${pad(now.getHours())}${pad(now.getMinutes())}` };
}

/** Saves a review as Markdown with its game's transcript; its PRACTICE line joins practice.md. */
export function saveReview(dataDir: string, review: string, gameTranscript: string, now = new Date()): string {
  const { day, minute } = stamp(now);
  const path = join(dataDir, 'reviews', `${minute}_${matchId(gameTranscript)}.md`);
  writeFileSync(path, `${review.trim()}\n\n<details><summary>Transcript</summary>\n\n\`\`\`\n${gameTranscript}\n\`\`\`\n</details>\n`);
  const practice = [...review.matchAll(PRACTICE_RE)].at(-1)?.[1]?.trim();
  if (practice) appendFileSync(join(dataDir, 'practice.md'), `- ${day}: ${practice}\n`);
  return path;
}
