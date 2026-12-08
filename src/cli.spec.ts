import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { main, parseConfig } from './cli.js';

describe('parseConfig', () => {
  it('defaults to Claude and React', () => {
    expect(parseConfig({})).toEqual({
      agent: 'claude',
      frameworks: ['react'],
      customCommand: undefined,
      performance: false,
    });
    expect(parseConfig({ performance: true }).performance).toBe(true);
  });

  it('rejects unknown names', () => {
    expect(() => parseConfig({ agent: 'nope' })).toThrow('Unknown agent "nope"');
    expect(() => parseConfig({ frameworks: ['vue'] })).toThrow('Unknown framework "vue"');
  });
});

describe('main', () => {
  it('reports validation errors and fails', async () => {
    const calls: Array<Array<unknown>> = [];
    const empty = mkdtempSync(join(tmpdir(), 'spa-'));
    mkdirSync(join(empty, 'spec'));
    expect(await main(['check', '--dir', empty], (...args) => calls.push(args))).toBe(1);
    expect(calls).toEqual([['spec/app.md is missing']]);
  });

  it('asks for --dir when there is no spec folder', async () => {
    const lines: Array<string> = [];
    const empty = mkdtempSync(join(tmpdir(), 'spa-'));
    expect(await main(['update', 'react', '--dir', empty], line => lines.push(line))).toBe(1);
    expect(lines[0]).toContain('Pass --dir');
  });

  it('rejects an unknown name for --only', async () => {
    const lines: Array<string> = [];
    const example = fileURLToPath(new URL('../examples/tasks', import.meta.url));
    expect(await main(['update', '--dir', example, '--only', 'Nope'], line => lines.push(line))).toBe(1);
    expect(lines[0]).toContain('Unknown spec "Nope"');
  });

  it('shows usage for an unknown command', async () => {
    const lines: Array<string> = [];
    expect(await main(['dance'], line => lines.push(line))).toBe(1);
    expect(lines[0]).toContain('Usage');
  });
});
