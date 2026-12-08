import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
    const lines: Array<string> = [];
    const empty = mkdtempSync(join(tmpdir(), 'spa-'));
    expect(await main(['check', '--dir', empty], line => lines.push(line))).toBe(1);
    expect(lines).toEqual(['spec/app.md is missing']);
  });

  it('shows usage for an unknown command', async () => {
    const lines: Array<string> = [];
    expect(await main(['dance'], line => lines.push(line))).toBe(1);
    expect(lines[0]).toContain('Usage');
  });
});
