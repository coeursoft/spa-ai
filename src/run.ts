import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { STATE_FILE } from './constants.js';
import { FRAMEWORKS } from './frameworks.js';
import { applyStep, planSteps } from './plan.js';
import { driftPrompt, protectedPath, retryPrompt, stepPrompt } from './prompt.js';
import type { AppState, CommandResult, DriftReport, RunOptions, Step } from './types.js';

const IGNORED = ['node_modules', 'dist', '.angular', '.svelte-kit'];

const appDirectory = ({ project, framework }: RunOptions): string => {
  return join(project.root, 'apps', framework);
};

const isState = (value: unknown): value is AppState => {
  return typeof value === 'object' && value !== null && 'specs' in value && typeof value.specs === 'object';
};

const readState = (appDir: string): AppState => {
  const path = join(appDir, STATE_FILE);
  if (!existsSync(path)) {
    return { specs: {} };
  }
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isState(parsed)) {
    throw new Error(`${path} is not a state file`);
  }
  return parsed;
};

const copyCustomCode = (options: RunOptions): void => {
  options.project.specs.forEach(spec => {
    const target = protectedPath(spec);
    if (target && spec.code !== undefined) {
      const path = join(appDirectory(options), target);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, spec.code);
    }
  });
};

const must = async (result: Promise<CommandResult>, what: string): Promise<void> => {
  const { ok, output } = await result;
  if (!ok) {
    throw new Error(`${what} failed:\n${output}`);
  }
};

// Installs first, in case the agent added a dependency.
const verify = async (options: RunOptions): Promise<CommandResult> => {
  const definition = FRAMEWORKS[options.framework];
  const cwd = appDirectory(options);
  return [definition.install, ...definition.verify].reduce<Promise<CommandResult>>(
    async (previous, command) => {
      const result = await previous;
      return result.ok ? options.exec(command, { cwd }) : result;
    },
    Promise.resolve({ ok: true, output: '' }),
  );
};

const attempt = async (options: RunOptions, prompt: string): Promise<CommandResult> => {
  await must(options.agent(prompt, { cwd: appDirectory(options), readOnly: false }), 'The agent');
  // Restores protected files in case the agent edited them.
  copyCustomCode(options);
  return verify(options);
};

const runStep = async (options: RunOptions, step: Step): Promise<void> => {
  const notes = FRAMEWORKS[options.framework].notes;
  const prompt = stepPrompt(step, options.project, options.framework, notes);
  options.log(`${step.reason}: ${step.type} ${step.name}`);
  const first = await attempt(options, prompt);
  if (first.ok) {
    return;
  }
  options.log(`retrying ${step.name}`);
  const second = await attempt(options, retryPrompt(prompt, first.output));
  if (!second.ok) {
    throw new Error(`${step.name} failed verification:\n${second.output}`);
  }
};

const runSteps = async (options: RunOptions): Promise<void> => {
  const appDir = appDirectory(options);
  const state = readState(appDir);
  const steps = planSteps(options.project, state, options.framework);
  if (!steps.length) {
    options.log('Nothing to do');
    return;
  }
  copyCustomCode(options);
  await steps.reduce<Promise<AppState>>(async (previous, step) => {
    const current = await previous;
    await runStep(options, step);
    const next = applyStep(current, step);
    writeFileSync(join(appDir, STATE_FILE), `${JSON.stringify(next, null, 2)}\n`);
    return next;
  }, Promise.resolve(state));
};

const scaffold = async (options: RunOptions): Promise<void> => {
  const appDir = appDirectory(options);
  if (existsSync(join(appDir, 'package.json'))) {
    return;
  }
  const definition = FRAMEWORKS[options.framework];
  const apps = dirname(appDir);
  mkdirSync(apps, { recursive: true });
  await must(options.exec([...definition.scaffold, options.framework], { cwd: apps }), 'Creating the app');
  await must(options.exec(definition.install, { cwd: appDir }), 'Installing');
};

export const buildApp = async (options: RunOptions): Promise<void> => {
  await scaffold(options);
  await runSteps(options);
};

export const updateApp = async (options: RunOptions, allowDirty: boolean): Promise<void> => {
  const appDir = appDirectory(options);
  if (!existsSync(join(appDir, STATE_FILE))) {
    throw new Error(`Run "build ${options.framework}" first`);
  }
  if (!allowDirty) {
    const status = await options.exec(['git', 'status', '--porcelain', '--', '.'], { cwd: appDir });
    if (!status.ok || status.output.trim()) {
      throw new Error(`${appDir} has uncommitted files or is not in git. Commit them or pass --allow-dirty.`);
    }
  }
  await runSteps(options);
};

const snapshot = (directory: string): string => {
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => !IGNORED.includes(entry.name))
    .map(entry => {
      const path = join(directory, entry.name);
      const content = entry.isDirectory()
        ? snapshot(path)
        : createHash('sha256').update(readFileSync(path)).digest('hex');
      return `${entry.name}:${content}`;
    })
    .sort()
    .join(';');
};

export const driftApp = async (options: RunOptions): Promise<DriftReport> => {
  const appDir = appDirectory(options);
  const before = snapshot(appDir);
  const result = await options.agent(driftPrompt(options.project), { cwd: appDir, readOnly: true });
  if (!result.ok) {
    throw new Error(`The agent failed:\n${result.output}`);
  }
  return { report: result.output, filesChanged: before !== snapshot(appDir) };
};
