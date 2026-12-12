import { createReadStream, mkdirSync, openSync, writeSync, closeSync } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';

export interface ReplayOptions {
  secondsPerEvent?: number;
  pauseAfterGame?: number;
}

/** Copies a saved Arena log into a fake Player.log, pausing after each game-engine message like a real game. */
export async function replay(source: string, dest: string, { secondsPerEvent = 1, pauseAfterGame = 8 }: ReplayOptions = {}) {
  mkdirSync(dirname(dest), { recursive: true });
  const out = openSync(dest, 'w');
  try {
    for await (const line of createInterface({ input: createReadStream(source), crlfDelay: Infinity })) {
      writeSync(out, `${line}\n`);
      if (line.includes('MatchState_GameComplete')) await sleep(pauseAfterGame * 1000);
      else if (secondsPerEvent && line.startsWith('{') && line.includes('greToClientEvent')) await sleep(secondsPerEvent * 1000);
    }
  } finally {
    closeSync(out);
  }
}
