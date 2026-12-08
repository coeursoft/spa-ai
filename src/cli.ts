import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createAgent } from './agents.js';
import { checkProject } from './check.js';
import { AgentName, Framework } from './constants.js';
import { runCommand, serveCommand } from './exec.js';
import { loadProject } from './load.js';
import { buildApp, driftApp, fixApp, openApp, reviewApp, updateApp } from './run.js';
import type { AgentId, Config, FrameworkName, RunOptions } from './types.js';

const USAGE =
  'Usage: spa <check|build|update|drift|review> [framework] [--dir path] [--agent name] [--performance] [--only names] [--all] [--fix] [--allow-dirty] [--no-open]';

const toAgent = (value: unknown): AgentId => {
  const agent = Object.values(AgentName).find(name => name === value);
  if (!agent) {
    throw new Error(`Unknown agent "${String(value)}"`);
  }
  return agent;
};

const toFramework = (value: unknown): FrameworkName => {
  const framework = Object.values(Framework).find(name => name === value);
  if (!framework) {
    throw new Error(`Unknown framework "${String(value)}"`);
  }
  return framework;
};

export const parseConfig = (value: unknown): Config => {
  const config = typeof value === 'object' && value !== null ? value : {};
  const command = 'customCommand' in config ? config.customCommand : undefined;
  return {
    agent: toAgent('agent' in config ? config.agent : AgentName.Claude),
    frameworks:
      'frameworks' in config && Array.isArray(config.frameworks)
        ? config.frameworks.map(toFramework)
        : [Framework.React],
    customCommand: Array.isArray(command) ? command.map(String) : undefined,
    performance: 'performance' in config && config.performance === true,
  };
};

const loadConfig = (root: string): Config => {
  const path = join(root, 'spa.config.json');
  return parseConfig(existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {});
};

export const main = async (argv: Array<string>, log: (line: string) => void): Promise<number> => {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      dir: { type: 'string' },
      agent: { type: 'string' },
      'allow-dirty': { type: 'boolean' },
      'no-open': { type: 'boolean' },
      performance: { type: 'boolean' },
      fix: { type: 'boolean' },
      only: { type: 'string' },
      all: { type: 'boolean' },
    },
  });
  const [command, target] = positionals;
  if (!['check', 'build', 'update', 'drift', 'review'].includes(command)) {
    log(USAGE);
    return 1;
  }
  const root = resolve(values.dir ?? '.');
  if (!existsSync(join(root, 'spec'))) {
    log(`No spec folder in ${root}. Pass --dir with the folder that holds it, such as --dir examples/tasks`);
    return 1;
  }
  const project = loadProject(root);
  const errors = checkProject(project);
  if (errors.length) {
    // forEach would also hand log the index and the array.
    errors.forEach(error => log(error));
    return 1;
  }
  if (command === 'check') {
    log(`${project.specs.length} specs are valid`);
    return 0;
  }
  const config = loadConfig(root);
  const agent = createAgent(values.agent ? toAgent(values.agent) : config.agent, config, runCommand);
  // Without a framework, the command runs for every one in the config, one after another.
  const frameworks = target ? [toFramework(target)] : config.frameworks;
  const performance = values.performance ?? config.performance;
  const names = project.specs.map(spec => spec.name);
  const only = values.only?.split(',').map(name => name.trim()) ?? [];
  const unknown = only.filter(name => !names.includes(name));
  if (unknown.length) {
    log(`Unknown spec "${unknown.join('", "')}". Choose from: ${names.join(', ')}`);
    return 1;
  }
  if ((values.all || only.length) && command !== 'update') {
    log('--only and --all work with update');
    return 1;
  }
  const rerun = values.all ? names : only;
  const exitCode = await frameworks.reduce<Promise<number>>(async (previous, framework) => {
    const code = await previous;
    const options: RunOptions = { project, framework, agent, exec: runCommand, log, performance, rerun };
    if (command === 'build') {
      await buildApp(options);
      return code;
    }
    if (command === 'update') {
      await updateApp(options, values['allow-dirty'] ?? false);
      return code;
    }
    if (command === 'review' && values.fix) {
      await fixApp(options, values['allow-dirty'] ?? false);
      return code;
    }
    const result = command === 'review' ? await reviewApp(options) : await driftApp(options);
    log(result.report);
    if (result.filesChanged) {
      log(`Warning: the agent changed files in apps/${framework}. Review them with git.`);
      return 1;
    }
    return code;
  }, Promise.resolve(0));
  // A dev server runs until stopped, so only the first framework opens, after every build.
  if (command === 'build' && !values['no-open']) {
    await openApp({ project, framework: frameworks[0], agent, exec: runCommand, log }, serveCommand);
  }
  return exitCode;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2), console.log)
    .then(code => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });
}
