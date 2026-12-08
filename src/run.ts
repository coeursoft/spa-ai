import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Reason, SpecType, STATE_FILE } from './constants.js';
import { codeFile, protectedPath, unsupported } from './custom-code.js';
import { FRAMEWORKS } from './frameworks.js';
import { dependencyNames } from './graph.js';
import { performanceRules } from './performance.js';
import { applyStep, planSteps } from './plan.js';
import { driftPrompt, retryPrompt, reviewPrompt, stepPrompt } from './prompt.js';
import { appReadme, README_MARKER } from './readme.js';
import { parseTheme, themeCss } from './style.js';
import type { AppServer, AppState, CommandResult, DriftReport, RunOptions, Step } from './types.js';

const IGNORED = ['node_modules', 'dist', '.angular', '.svelte-kit', 'target'];
const HEARTBEAT_MS = 30_000;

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

const fileHashes = (directory: string, prefix = ''): Record<string, string> => {
  const entries = readdirSync(directory, { withFileTypes: true }).filter(entry => !IGNORED.includes(entry.name));
  return Object.fromEntries(
    entries.flatMap(entry => {
      const path = join(directory, entry.name);
      const name = `${prefix}${entry.name}`;
      return entry.isDirectory()
        ? Object.entries(fileHashes(path, `${name}/`))
        : [[name, createHash('sha256').update(readFileSync(path)).digest('hex')]];
    }),
  );
};

// Files added, edited or removed.
const changedFiles = (before: Record<string, string>, after: Record<string, string>): Array<string> => {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return names.filter(name => before[name] !== after[name]).sort();
};

const duration = (since: number): string => {
  const seconds = Math.round((Date.now() - since) / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

// Logs the elapsed time while a long task is silent.
const withHeartbeat = async <T>(log: RunOptions['log'], task: Promise<T>): Promise<T> => {
  const started = Date.now();
  const timer = setInterval(() => log(`  still working (${duration(started)})`), HEARTBEAT_MS);
  try {
    return await task;
  } finally {
    clearInterval(timer);
  }
};

const describeItem = (options: RunOptions, step: Step): string => {
  if (step.type === SpecType.App) {
    return 'shared setup (layout, routing, styling, API client)';
  }
  const spec = options.project.specs.find(item => item.name === step.name);
  const pattern = spec?.meta.pattern ? `${spec.meta.pattern} ` : '';
  const route = spec?.meta.route ? ` at ${spec.meta.route}` : '';
  return `${pattern}${step.type} ${step.name}${route}`;
};

const describeSource = (options: RunOptions, step: Step): string => {
  const spec = options.project.specs.find(item => item.name === step.name);
  if (!spec) {
    return '  its spec was deleted';
  }
  const uses = dependencyNames(spec, options.project.specs);
  return `  from ${spec.path}${uses.length ? `, uses ${uses.join(', ')}` : ''}`;
};

const verbFor = (step: Step): string => {
  if (step.reason === Reason.Removed) {
    return 'Removing';
  }
  return step.reason === Reason.Added ? 'Writing' : 'Updating';
};

const copyCustomCode = (options: RunOptions): void => {
  options.project.specs.forEach(spec => {
    const target = protectedPath(spec, options.framework);
    const source = spec.code[codeFile(spec, options.framework) ?? ''];
    if (target && source !== undefined) {
      const path = join(appDirectory(options), target);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, source);
    }
  });
};

const requireSupported = (options: RunOptions): void => {
  const errors = unsupported(options.project, options.framework);
  if (errors.length) {
    throw new Error(errors.join('\n'));
  }
};

// Returns whether the theme file changed.
const writeTheme = (options: RunOptions): boolean => {
  const { style } = options.project;
  if (style === undefined) {
    return false;
  }
  const path = join(appDirectory(options), FRAMEWORKS[options.framework].themePath);
  const css = themeCss(parseTheme(style));
  if (existsSync(path) && readFileSync(path, 'utf8') === css) {
    return false;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, css);
  return true;
};

// Replaces the starter's README, or one written earlier. A README someone made their own is left alone.
const writeReadme = (options: RunOptions): void => {
  const path = join(appDirectory(options), 'README.md');
  const current = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const starter = FRAMEWORKS[options.framework].starterReadme;
  if (current && !current.startsWith(README_MARKER) && !current.startsWith(starter)) {
    return;
  }
  const hasDataFile = existsSync(join(options.project.root, 'db.json'));
  writeFileSync(path, appReadme(options.project, options.framework, hasDataFile));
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
  const appDir = appDirectory(options);
  const before = fileHashes(appDir);
  options.log('  agent is working...');
  const task = options.agent(prompt, { cwd: appDir, readOnly: false, onActivity: line => options.log(`  ${line}`) });
  await must(withHeartbeat(options.log, task), 'The agent');
  // Restores protected files in case the agent edited them.
  copyCustomCode(options);
  writeTheme(options);
  const changed = changedFiles(before, fileHashes(appDir));
  options.log(changed.length ? `  changed: ${changed.join(', ')}` : '  no files changed');
  options.log('  verifying...');
  return withHeartbeat(options.log, verify(options));
};

// Retries once with the errors when verification fails.
const attemptTwice = async (options: RunOptions, prompt: string, what: string): Promise<void> => {
  const first = await attempt(options, prompt);
  if (first.ok) {
    return;
  }
  options.log('  verification failed, retrying with the errors');
  const second = await attempt(options, retryPrompt(prompt, first.output));
  if (!second.ok) {
    throw new Error(`${what} failed verification:\n${second.output}`);
  }
};

const runStep = async (options: RunOptions, step: Step, position: string): Promise<void> => {
  const rules = options.performance ? performanceRules(options.framework) : '';
  const notes = [FRAMEWORKS[options.framework].notes, rules].filter(Boolean).join('\n\n');
  const prompt = stepPrompt(step, options.project, options.framework, notes);
  const started = Date.now();
  options.log(`[${position}] ${verbFor(step)} ${describeItem(options, step)}`);
  options.log(describeSource(options, step));
  await attemptTwice(options, prompt, step.name);
  options.log(`  done in ${duration(started)}`);
};

const runSteps = async (options: RunOptions): Promise<void> => {
  const appDir = appDirectory(options);
  const state = readState(appDir);
  const steps = planSteps(options.project, state, options.framework, options.rerun);
  writeReadme(options);
  if (writeTheme(options)) {
    options.log(`Wrote ${FRAMEWORKS[options.framework].themePath} from spec/style.md`);
  }
  if (!steps.length) {
    options.log('Nothing for the agent to do');
    return;
  }
  const started = Date.now();
  options.log(`${steps.length} ${steps.length === 1 ? 'step' : 'steps'} to run for ${options.framework}`);
  steps.forEach((step, index) => options.log(`  ${index + 1}. ${verbFor(step)} ${describeItem(options, step)}`));
  copyCustomCode(options);
  await steps.reduce<Promise<AppState>>(async (previous, step, index) => {
    const current = await previous;
    await runStep(options, step, `${index + 1}/${steps.length}`);
    const next = applyStep(current, step);
    writeFileSync(join(appDir, STATE_FILE), `${JSON.stringify(next, null, 2)}\n`);
    return next;
  }, Promise.resolve(state));
  options.log(`Finished ${options.framework} in ${duration(started)}`);
};

const scaffold = async (options: RunOptions): Promise<void> => {
  const appDir = appDirectory(options);
  if (existsSync(join(appDir, FRAMEWORKS[options.framework].manifest))) {
    return;
  }
  const definition = FRAMEWORKS[options.framework];
  const apps = dirname(appDir);
  mkdirSync(apps, { recursive: true });
  // A failed attempt can leave an empty folder, which some scaffolds refuse to write into.
  if (existsSync(appDir) && !readdirSync(appDir).length) {
    rmdirSync(appDir);
  }
  options.log(`Creating the ${options.framework} app...`);
  const create = options.exec([...definition.scaffold, options.framework], { cwd: apps });
  await must(withHeartbeat(options.log, create), 'Creating the app');
  options.log('Installing dependencies...');
  await must(withHeartbeat(options.log, options.exec(definition.install, { cwd: appDir })), 'Installing');
};

export const buildApp = async (options: RunOptions): Promise<void> => {
  requireSupported(options);
  await scaffold(options);
  await runSteps(options);
};

export const openApp = async (options: RunOptions, serve: AppServer): Promise<void> => {
  options.log(`Opening the ${options.framework} app. Press Ctrl+C to stop it.`);
  await serve(FRAMEWORKS[options.framework].dev, appDirectory(options));
};

const requireBuilt = (options: RunOptions): void => {
  if (!existsSync(join(appDirectory(options), STATE_FILE))) {
    throw new Error(`Run "build ${options.framework}" first`);
  }
};

// Keeps the agent's changes reviewable as a diff.
const requireClean = async (options: RunOptions, allowDirty: boolean): Promise<void> => {
  if (allowDirty) {
    return;
  }
  const appDir = appDirectory(options);
  const status = await options.exec(['git', 'status', '--porcelain', '--', '.'], { cwd: appDir });
  if (!status.ok || status.output.trim()) {
    throw new Error(`${appDir} has uncommitted files or is not in git. Commit them or pass --allow-dirty.`);
  }
};

export const updateApp = async (options: RunOptions, allowDirty: boolean): Promise<void> => {
  requireBuilt(options);
  requireSupported(options);
  await requireClean(options, allowDirty);
  await runSteps(options);
};

// Runs an agent that is told not to edit, and notes whether it did.
const inspect = async (options: RunOptions, prompt: string): Promise<DriftReport> => {
  const appDir = appDirectory(options);
  const before = fileHashes(appDir);
  const task = options.agent(prompt, { cwd: appDir, readOnly: true, onActivity: line => options.log(`  ${line}`) });
  const result = await withHeartbeat(options.log, task);
  if (!result.ok) {
    throw new Error(`The agent failed:\n${result.output}`);
  }
  return { report: result.output, filesChanged: changedFiles(before, fileHashes(appDir)).length > 0 };
};

export const driftApp = async (options: RunOptions): Promise<DriftReport> => {
  options.log(`Comparing apps/${options.framework} with the specs...`);
  return inspect(options, driftPrompt(options.project));
};

const performancePrompt = (options: RunOptions, fix: boolean): string => {
  return reviewPrompt(options.project, options.framework, performanceRules(options.framework), fix);
};

export const reviewApp = async (options: RunOptions): Promise<DriftReport> => {
  requireBuilt(options);
  options.log(`Reviewing apps/${options.framework} for performance problems...`);
  return inspect(options, performancePrompt(options, false));
};

export const fixApp = async (options: RunOptions, allowDirty: boolean): Promise<void> => {
  requireBuilt(options);
  await requireClean(options, allowDirty);
  options.log(`Fixing performance problems in apps/${options.framework}...`);
  await attemptTwice(options, performancePrompt(options, true), 'The performance fix');
};
