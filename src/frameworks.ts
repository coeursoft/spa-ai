import { BuiltInStorage, Framework } from './constants.js';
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
  [Framework.Dioxus]: {
    language: 'Rust',
    manifest: 'Cargo.toml',
    themePath: 'assets/theme.css',
    codeExtension: '.rs',
    unavailableStorage: [BuiltInStorage.Preferences],
    requires:
      'Rust, `rustup target add wasm32-unknown-unknown`, and `cargo install dioxus-cli --version 0.7.11 --locked`.',
    // The app folder is called "dioxus", which cannot also be the crate's name.
    scaffold: [
      'dx',
      'new',
      '--yes',
      '--subtemplate',
      'Bare-Bones',
      '-o',
      'is_router=true',
      '-o',
      'is_fullstack=false',
      '-o',
      'is_tailwind=false',
      '-o',
      'is_prompt=false',
      '-o',
      'default_platform=web',
      '--vcs',
      'none',
      '--name',
      'spa-app',
    ],
    install: ['cargo', 'fetch'],
    verify: [['cargo', 'check', '--target', 'wasm32-unknown-unknown']],
    dev: ['dx', 'serve', '--web', '--open'],
    starterReadme: '# Development',
    notes: `Use Dioxus 0.7 for the web: function components, signals, use_memo and use_resource. Use the Dioxus router
with a Routable enum; query params are "?:name" and an empty value means absent. Link stylesheets with the asset!
macro. Where a spec names an environment variable, read it with option_env!. Add any crate you need to Cargo.toml,
including those a file in src/custom/ imports, and declare that file as a module.`,
  },
};
