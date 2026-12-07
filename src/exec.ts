import { spawn } from 'node:child_process';
import type { CommandRunner } from './types.js';

export const runCommand: CommandRunner = (command, options) => {
  return new Promise(resolve => {
    const [file, ...args] = command;
    const child = spawn(file, args, { cwd: options.cwd });
    const chunks: Array<Buffer> = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.on('error', error => {
      resolve({ ok: false, output: error.message });
    });
    child.on('close', code => {
      resolve({ ok: code === 0, output: Buffer.concat(chunks).toString('utf8') });
    });
    child.stdin.end(options.input ?? '');
  });
};
