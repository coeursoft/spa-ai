import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SpecType, STATE_FILE } from './constants.js';
import { parseSpec } from './parse.js';
import { buildApp, driftApp, updateApp } from './run.js';
import type { CommandRunner, RunOptions } from './types.js';

const task = parseSpec(SpecType.Entity, 't.md', '---\nname: Task\n---\n## Fields\n- `id`: string');

const setup = (verify: Array<boolean>, overrides: Partial<RunOptions> = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'spa-'));
  const appDir = join(root, 'apps', 'react');
  mkdirSync(appDir, { recursive: true });
  writeFileSync(join(appDir, 'package.json'), '{}');
  const prompts: Array<string> = [];
  const results = [...verify];
  const exec: CommandRunner = async command => {
    const isVerify = command.join(' ') === 'pnpm run build';
    return { ok: isVerify ? (results.shift() ?? true) : true, output: isVerify ? 'type error' : '' };
  };
  const options: RunOptions = {
    project: { root, specs: [task], notes: {} },
    framework: 'react',
    agent: async prompt => {
      prompts.push(prompt);
      return { ok: true, output: 'No drift' };
    },
    exec,
    log: () => {},
    ...overrides,
  };
  return { options, appDir, prompts };
};

describe('buildApp', () => {
  it('runs one step per spec and saves state', async () => {
    const { options, appDir, prompts } = setup([true]);
    await buildApp(options);
    expect(prompts).toHaveLength(1);
    expect(readFileSync(join(appDir, STATE_FILE), 'utf8')).toContain('"Task"');
  });

  it('retries once with the errors', async () => {
    const { options, prompts } = setup([false, true]);
    await buildApp(options);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('type error');
  });

  it('stops after a second failure without saving the step', async () => {
    const { options, appDir } = setup([false, false]);
    await expect(buildApp(options)).rejects.toThrow('Task failed verification');
    expect(existsSync(join(appDir, STATE_FILE))).toBe(false);
  });
});

describe('updateApp', () => {
  it('needs an app that was built', async () => {
    const { options } = setup([]);
    await expect(updateApp(options, false)).rejects.toThrow('Run "build react" first');
  });

  it('needs committed files', async () => {
    const { options, appDir } = setup([]);
    writeFileSync(join(appDir, STATE_FILE), '{"specs":{}}');
    const dirty: CommandRunner = async () => ({ ok: true, output: ' M src/App.tsx' });
    await expect(updateApp({ ...options, exec: dirty }, false)).rejects.toThrow('uncommitted');
  });
});

describe('driftApp', () => {
  it('flags files the agent changed', async () => {
    const { options, appDir } = setup([]);
    const result = await driftApp({
      ...options,
      agent: async () => {
        writeFileSync(join(appDir, 'new.ts'), 'x');
        return { ok: true, output: 'report' };
      },
    });
    expect(result).toEqual({ report: 'report', filesChanged: true });
  });
});
