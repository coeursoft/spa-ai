import { Framework } from './constants.js';
import type { FrameworkDefinition, FrameworkName } from './types.js';

const TYPESCRIPT = {
  language: 'TypeScript',
  manifest: 'package.json',
  themePath: 'src/theme.css',
  codeExtension: '.ts',
  unavailableStorage: [],
};

const vite = (
  template: string,
  starterReadme: string,
  notes: string,
  verify = [['pnpm', 'run', 'build']],
): FrameworkDefinition => {
  return {
    ...TYPESCRIPT,
    scaffold: ['pnpm', 'create', 'vite@latest', '--template', template, '--no-interactive'],
    install: ['pnpm', 'install', '--ignore-workspace'],
    verify,
    dev: ['pnpm', 'run', 'dev', '--open'],
    notes,
    starterReadme,
  };
};

export const FRAMEWORKS: Record<FrameworkName, FrameworkDefinition> = {
  [Framework.React]: vite(
    'react-ts',
    '# React + TypeScript + Vite',
    'Use function components and hooks. Use react-router for routes.',
  ),
  [Framework.Solid]: vite('solid-ts', '## Usage', 'Use signals and stores. Use @solidjs/router for routes.'),
  [Framework.Svelte]: vite('svelte-ts', '# Svelte + TS + Vite', 'Use Svelte 5 runes. Do not use SvelteKit.', [
    ['pnpm', 'run', 'check'],
    ['pnpm', 'run', 'build'],
  ]),
  [Framework.Angular]: {
    ...TYPESCRIPT,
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
    starterReadme: '# Angular',
  },
};
