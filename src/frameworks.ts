import { Framework } from './constants.js';
import type { FrameworkDefinition, FrameworkName } from './types.js';

const vite = (template: string, notes: string, verify = [['pnpm', 'run', 'build']]): FrameworkDefinition => {
  return {
    scaffold: ['pnpm', 'create', 'vite@latest', '--template', template, '--no-interactive'],
    install: ['pnpm', 'install', '--ignore-workspace'],
    verify,
    dev: ['pnpm', 'run', 'dev', '--open'],
    notes,
  };
};

export const FRAMEWORKS: Record<FrameworkName, FrameworkDefinition> = {
  [Framework.React]: vite('react-ts', 'Use function components and hooks. Use react-router for routes.'),
  [Framework.Solid]: vite('solid-ts', 'Use signals and stores. Use @solidjs/router for routes.'),
  [Framework.Svelte]: vite('svelte-ts', 'Use Svelte 5 runes. Do not use SvelteKit.', [
    ['pnpm', 'run', 'check'],
    ['pnpm', 'run', 'build'],
  ]),
  [Framework.Angular]: {
    scaffold: [
      'pnpm',
      'dlx',
      '@angular/cli@latest',
      'new',
      '--defaults',
      '--skip-git',
      '--skip-install',
      '--package-manager',
      'pnpm',
    ],
    install: ['pnpm', 'install', '--ignore-workspace'],
    verify: [['pnpm', 'run', 'build']],
    dev: ['pnpm', 'run', 'start', '--open'],
    notes: 'Use standalone components and signals. Use the Angular router.',
  },
};
