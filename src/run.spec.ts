import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SpecType, STATE_FILE } from './constants.js';
import { parseSpec } from './parse.js';
import { buildApp, driftApp, fixApp, openApp, reviewApp, updateApp } from './run.js';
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

  it('says what is being built and which files changed', async () => {
    const lines: Array<string> = [];
    const { options, appDir } = setup([true], { log: line => lines.push(line) });
    await buildApp({
      ...options,
      agent: async () => {
        writeFileSync(join(appDir, 'task.ts'), 'x');
        return { ok: true, output: '' };
      },
    });
    expect(lines).toEqual([
      '1 step to run for react',
      '  1. Writing entity Task',
      '[1/1] Writing entity Task',
      '  from t.md',
      '  agent is working...',
      '  changed: task.ts',
      '  verifying...',
      '  done in 0s',
      'Finished react in 0s',
    ]);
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

describe('performance', () => {
  it('adds the rules to a step only when turned on', async () => {
    const off = setup([true]);
    await buildApp(off.options);
    expect(off.prompts[0]).not.toContain('Performance rules');
    const on = setup([true], { performance: true });
    await buildApp(on.options);
    expect(on.prompts[0]).toContain('Performance rules');
    expect(on.prompts[0]).toContain('React:');
  });

  it('reviews a built app without editing', async () => {
    const { options, appDir, prompts } = setup([]);
    writeFileSync(join(appDir, STATE_FILE), '{"specs":{}}');
    expect(await reviewApp(options)).toEqual({ report: 'No drift', filesChanged: false });
    expect(prompts[0]).toContain('Do not edit any file');
  });

  it('fixes, verifies and retries', async () => {
    const { options, appDir, prompts } = setup([false, true]);
    writeFileSync(join(appDir, STATE_FILE), '{"specs":{}}');
    await fixApp(options, true);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain('Fix the performance problems');
  });

  it('needs a built app', async () => {
    await expect(reviewApp(setup([]).options)).rejects.toThrow('Run "build react" first');
  });
});

describe('app README', () => {
  const readme = (appDir: string): string => readFileSync(join(appDir, 'README.md'), 'utf8');

  it('replaces the starter README with how to run the app', async () => {
    const { options, appDir } = setup([true]);
    writeFileSync(join(appDir, 'README.md'), '# React + TypeScript + Vite\n');
    writeFileSync(join(options.project.root, 'db.json'), '{}');
    await buildApp(options);
    expect(readme(appDir)).toContain('pnpm run dev --open');
    expect(readme(appDir)).toContain('npx json-server ../../db.json');
  });

  it('keeps a README someone wrote', async () => {
    const { options, appDir } = setup([true]);
    writeFileSync(join(appDir, 'README.md'), '# Mine\n');
    await buildApp(options);
    expect(readme(appDir)).toBe('# Mine\n');
  });
});

describe('theme', () => {
  const style = '## Colors\n| T | L | D |\n| - | - | - |\n| primary | #000000 | #ffffff |\n';

  it('writes the theme and restores it after the agent', async () => {
    const { options, appDir } = setup([true]);
    const themed = { ...options, project: { ...options.project, style } };
    await buildApp({
      ...themed,
      agent: async () => {
        writeFileSync(join(appDir, 'src/theme.css'), 'edited');
        return { ok: true, output: '' };
      },
    });
    expect(readFileSync(join(appDir, 'src/theme.css'), 'utf8')).toContain('--color-primary: #000000;');
  });

  it('rewrites a changed color without running the agent', async () => {
    const { options, appDir, prompts } = setup([true]);
    await buildApp({ ...options, project: { ...options.project, style } });
    const changed = style.replace('#000000', '#111111');
    await updateApp({ ...options, project: { ...options.project, style: changed } }, true);
    expect(prompts).toHaveLength(1);
    expect(readFileSync(join(appDir, 'src/theme.css'), 'utf8')).toContain('#111111');
  });
});

describe('openApp', () => {
  it('starts the dev server in the app folder', async () => {
    const { options, appDir } = setup([]);
    const served: Array<string> = [];
    await openApp(options, async (command, cwd) => {
      served.push(command.join(' '), cwd);
    });
    expect(served).toEqual(['pnpm run dev --open', appDir]);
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

describe('dioxus', () => {
  it('removes an empty folder left by a failed attempt', async () => {
    const { options } = setup([]);
    const appDir = join(options.project.root, 'apps', 'dioxus');
    mkdirSync(appDir, { recursive: true });
    const existed: Array<boolean> = [];
    const failing: CommandRunner = async () => {
      existed.push(existsSync(appDir));
      return { ok: false, output: 'no' };
    };
    await expect(buildApp({ ...options, framework: 'dioxus', exec: failing })).rejects.toThrow('Creating the app');
    expect(existed).toEqual([false]);
  });

  it('verifies with cargo and writes the theme to assets', async () => {
    const { options } = setup([true]);
    const appDir = join(options.project.root, 'apps', 'dioxus');
    mkdirSync(appDir, { recursive: true });
    writeFileSync(join(appDir, 'Cargo.toml'), '');
    const commands: Array<string> = [];
    const style = '## Colors\n| token | light | dark |\n| --- | --- | --- |\n| primary | #000000 | #ffffff |';
    await buildApp({
      ...options,
      framework: 'dioxus',
      project: { ...options.project, style },
      exec: async command => {
        commands.push(command.join(' '));
        return { ok: true, output: '' };
      },
    });
    expect(commands).toEqual(['cargo fetch', 'cargo check --target wasm32-unknown-unknown']);
    expect(existsSync(join(appDir, 'assets/theme.css'))).toBe(true);
  });
});
