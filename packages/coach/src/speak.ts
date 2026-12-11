import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function cleanForSpeech(text: string): string {
  return text
    .replace(/[*_`#>]/g, '')
    .replace(/\{([^}]*)\}/g, '$1')
    .trim();
}

export interface SpeakOptions {
  voice?: string;
  rate?: number;
}

/**
 * Reads text aloud with macOS's `say` and returns at once, so the caller isn't held up for
 * the length of the speech. Newer advice cuts off older advice still being spoken.
 */
export function speak(dataDir: string, text: string, { voice, rate }: SpeakOptions = {}): boolean {
  if (spawnSync('which', ['say']).status !== 0) return false;
  const pidFile = join(dataDir, 'say.pid');
  if (existsSync(pidFile)) {
    try {
      process.kill(Number(readFileSync(pidFile, 'utf8')));
    } catch {
      // Already finished.
    }
    rmSync(pidFile, { force: true });
  }
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return true;
  const args: string[] = [];
  if (voice) args.push('-v', voice);
  if (rate) args.push('-r', String(rate));
  const child = spawn('say', [...args, cleaned], { stdio: 'ignore', detached: true });
  if (child.pid) writeFileSync(pidFile, String(child.pid));
  child.unref();
  return true;
}
