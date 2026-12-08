import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { AppServer, CommandRunner } from './types.js';

export const runCommand: CommandRunner = (command, options) => {
  return new Promise(resolve => {
    const [file, ...args] = command;
    const child = spawn(file, args, { cwd: options.cwd });
    const chunks: Array<Buffer> = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
    [child.stdout, child.stderr].forEach(stream => {
      createInterface({ input: stream }).on('line', line => options.onLine?.(line));
    });
    child.on('error', error => {
      resolve({ ok: false, output: error.message });
    });
    child.on('close', code => {
      resolve({ ok: code === 0, output: Buffer.concat(chunks).toString('utf8') });
    });
    child.stdin.end(options.input ?? '');
  });
};

// Shares the terminal, so the server's address and errors show and Ctrl+C stops it.
export const serveCommand: AppServer = ([file, ...args], cwd) => {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd, stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', () => {
      resolve();
    });
  });
};
