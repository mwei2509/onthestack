import { spawn, type ChildProcess } from 'node:child_process';

export function pythonCommand(): string {
  return process.env.ARENA_COACH_PYTHON ?? 'python3';
}

export interface PythonResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

// -I keeps the user's site-packages and current directory out of the vendored parser's imports.
export function spawnPython(args: string[]): ChildProcess {
  return spawn(pythonCommand(), ['-I', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
}

export function runPython(args: string[]): Promise<PythonResult> {
  return new Promise((resolve, reject) => {
    const child = spawnPython(args);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout?.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => err.push(chunk));
    child.on('error', reject);
    child.on('close', (code) =>
      resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }),
    );
  });
}
