# Dioxus Target Implementation Plan

> **For agentic workers:** use superpowers:executing-plans to implement this plan task by task.

**Goal:** `spa build dioxus` creates and updates a Dioxus 0.7 web app (Rust) from the same specs.

**Architecture:** Everything that assumes TypeScript moves into `FrameworkDefinition` (language, manifest, theme path,
code file extension, unavailable storage). A new `custom-code.ts` picks the hand-written file for each language.

**Tech Stack:** TypeScript tool; generated apps use Rust, Dioxus 0.7, dioxus-router, `dx` 0.7.11.

**Decisions**

- Web only.
- A storage `code` header takes one file or a list; the file with the framework's extension is used. With no matching
  file, the agent writes the storage from `## Behavior`.
- `preferences` storage is not available for Dioxus; the run stops and says so.
- Steps are verified with `cargo check` for wasm, which is faster than a full `dx build`. Problems that only show when
  assets are bundled are caught when the app is served, not during the build.
- Dioxus is not added to the example's `spa.config.json`, so running without a framework never requires `dx`.

Work on branch `feat/dioxus`, created from `feat/page-loading` (pull request 1 is not merged). Never on `main`.
Commit and push after each task.

---

### Task 1: Install the tools and confirm the commands

This installs software on the machine. Nothing in the repository changes unless a command below proves wrong; the
flags were read from the `dx` 0.7.11 source and have not been run.

- [ ] **Step 1:** `rustup target add wasm32-unknown-unknown`
- [ ] **Step 2:** `cargo install dioxus-cli --version 0.7.11 --locked` (can take about 10 minutes; run in background)
- [ ] **Step 3:** In an empty scratch folder:
  `dx new --yes --subtemplate Bare-Bones -o is_router=true -o is_fullstack=false -o is_tailwind=false
  -o is_prompt=false -o default_platform=web --vcs none --name spa-app dioxus`
  Expected: `dioxus/Cargo.toml` and `dioxus/README.md` starting with `# Development`, and no `.git`.
- [ ] **Step 4:** In `dioxus/`: `cargo fetch`, then `cargo check --target wasm32-unknown-unknown`. Expected: success.
- [ ] **Step 5:** `dx serve --web --open`. Expected: the starter opens in the browser. Stop it.
- [ ] **Step 6:** Copy `session_copy.rs` from Task 4 into `src/custom/`, declare it (`mod custom;` in `main.rs`,
  `pub mod session_copy;` in `src/custom/mod.rs`), run `cargo add web-sys --features Window,Storage`, and check again.
  Expected: success.
- [ ] **Step 7:** If any command differed, correct it in this plan before continuing.

### Task 2: Move language assumptions into the framework definitions

**Files:** `src/types.ts`, `src/frameworks.ts`, `src/style.ts`, `src/prompt.ts`, `src/run.ts`, `src/readme.ts`,
`src/prompt.spec.ts`

No behavior changes for the four existing frameworks.

- [ ] **Step 1: Failing test** in `src/prompt.spec.ts`:

```ts
  it('names the language of the app', () => {
    expect(prompt('tasksStore')).toContain('existing react TypeScript app');
  });
```

(Passes already; it guards the wording through this task.)

- [ ] **Step 2:** In `src/types.ts` add to `FrameworkDefinition`:

```ts
  language: string;
  // The file whose presence means the app was created.
  manifest: string;
  themePath: string;
  // Extension of hand-written files this framework can use.
  codeExtension: string;
  unavailableStorage: Array<string>;
  // Tools the user installs first, for the app's README.
  requires?: string;
```

- [ ] **Step 3:** In `src/frameworks.ts` add above `vite`, and spread `...TYPESCRIPT,` as the first property of the
  object `vite` returns and of the Angular definition:

```ts
const TYPESCRIPT = {
  language: 'TypeScript',
  manifest: 'package.json',
  themePath: 'src/theme.css',
  codeExtension: '.ts',
  unavailableStorage: [],
};
```

- [ ] **Step 4:** Delete `export const THEME_PATH = 'src/theme.css';` from `src/style.ts`.

- [ ] **Step 5:** In `src/prompt.ts` import `FRAMEWORKS` from `./frameworks.js`, drop `THEME_PATH` from the
  `./style.js` import, and make the theme path an argument:

```ts
const styleRules = (project: Project, type: SpecTypeName, themePath: string): string => {
```

Replace both `${THEME_PATH}` inside it with `${themePath}`. In `stepPrompt`:

```ts
    `You are working in an existing ${framework} ${FRAMEWORKS[framework].language} app in the current directory. ${task}`,
```

```ts
    styleRules(project, step.type, FRAMEWORKS[framework].themePath),
```

- [ ] **Step 6:** In `src/run.ts` drop `THEME_PATH` from the `./style.js` import. Then:

```ts
const IGNORED = ['node_modules', 'dist', '.angular', '.svelte-kit', 'target'];
```

In `writeTheme`:

```ts
  const path = join(appDirectory(options), FRAMEWORKS[options.framework].themePath);
```

In `runSteps`:

```ts
    options.log(`Wrote ${FRAMEWORKS[options.framework].themePath} from spec/style.md`);
```

In `scaffold`:

```ts
  if (existsSync(join(appDir, FRAMEWORKS[options.framework].manifest))) {
```

- [ ] **Step 7:** In `src/readme.ts`:

```ts
  const { install, dev, verify, requires } = FRAMEWORKS[framework];
```

and add before `'## Run it locally',`:

```ts
    ...(requires ? ['## Before you start', requires] : []),
```

- [ ] **Step 8:** `pnpm test` and `pnpm check`. Expected: PASS.
- [ ] **Step 9:** Commit `refactor: keep language details in the framework definitions`.

### Task 3: Hand-written code per language

**Files:** create `src/custom-code.ts` and `src/custom-code.spec.ts`; modify `src/types.ts`, `src/parse.ts`,
`src/load.ts`, `src/check.ts`, `src/plan.ts`, `src/prompt.ts`, `src/run.ts`, `src/prompt.spec.ts`

- [ ] **Step 1: Failing test.** Create `src/custom-code.spec.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { SpecType } from './constants.js';
import { protectedPath, unsupported } from './custom-code.js';
import { parseSpec } from './parse.js';

const storage = (header: string, body = '') => {
  return parseSpec(SpecType.Storage, 'x.md', `---\nname: copy\n${header}\n---\n${body}`);
};

describe('protectedPath', () => {
  it('picks the file in the language of the framework', () => {
    expect(protectedPath(storage('code: [../copy.ts, ../copy.rs]'), 'react')).toBe('src/custom/copy.ts');
  });

  it('is empty when no file fits', () => {
    expect(protectedPath(storage('code: ../copy.rs'), 'react')).toBeUndefined();
  });
});

describe('unsupported', () => {
  const project = (spec: ReturnType<typeof storage>) => {
    return { root: '.', specs: [spec], notes: {} };
  };

  it('reports code with no matching file and nothing to write it from', () => {
    expect(unsupported(project(storage('code: ../copy.rs')), 'react')).toEqual([
      'x.md: no .ts code file and no "Behavior" for react',
    ]);
  });

  it('accepts a Behavior to write from', () => {
    expect(unsupported(project(storage('code: ../copy.rs', '## Behavior\nKeep.')), 'react')).toEqual([]);
  });
});
```

- [ ] **Step 2:** `pnpm test src/custom-code.spec.ts`. Expected: FAIL, module not found.

- [ ] **Step 3:** In `src/types.ts`, in `SpecMeta` replace `code?: string;` with `code: Array<string>;`, and in `Spec`
  replace the `code?: string;` line and its comment with:

```ts
  // Contents of each code file, by the path the header gives.
  code: Record<string, string>;
```

- [ ] **Step 4:** In `src/parse.ts`:

```ts
export const parseSpec = (
  type: SpecTypeName,
  path: string,
  source: string,
  code: Record<string, string> = {},
): Spec => {
```

```ts
      code: list(header.code),
```

- [ ] **Step 5:** In `src/load.ts` replace the end of `readSpec`, from `if (!spec.meta.code)`:

```ts
  const code = spec.meta.code.flatMap((file): Array<[string, string]> => {
    const contents = readOptional(resolve(dirname(path), file));
    return contents === undefined ? [] : [[file, contents]];
  });
  return { ...spec, code: Object.fromEntries(code) };
```

- [ ] **Step 6:** In `src/check.ts`, the storage branch of `requiredSections`:

```ts
    return spec.meta.code.length ? [] : ['Behavior'];
```

and in `headerErrors`, replace the `spec.meta.code` line:

```ts
    ...spec.meta.code.filter(file => spec.code[file] === undefined).map(file => `code file "${file}" does not exist`),
```

- [ ] **Step 7:** Create `src/custom-code.ts`:

```ts
import { basename, extname } from 'node:path';
import { SpecType } from './constants.js';
import { FRAMEWORKS } from './frameworks.js';
import { settings } from './parse.js';
import type { FrameworkName, Project, Spec } from './types.js';

export const codeFile = (spec: Spec, framework: FrameworkName): string | undefined => {
  return spec.meta.code.find(file => extname(file) === FRAMEWORKS[framework].codeExtension);
};

// Where the hand-written file lives in the app.
export const protectedPath = (spec: Spec, framework: FrameworkName): string | undefined => {
  const file = codeFile(spec, framework);
  return file ? `src/custom/${basename(file)}` : undefined;
};

// What these specs ask for that the framework cannot do.
export const unsupported = (project: Project, framework: FrameworkName): Array<string> => {
  const { codeExtension, unavailableStorage } = FRAMEWORKS[framework];
  return project.specs.flatMap(spec => {
    const storage = settings(spec.sections.Cache).storage;
    const noCode =
      spec.type === SpecType.Storage &&
      spec.meta.code.length > 0 &&
      !codeFile(spec, framework) &&
      spec.sections.Behavior === undefined;
    return [
      ...(noCode ? [`${spec.path}: no ${codeExtension} code file and no "Behavior" for ${framework}`] : []),
      ...(storage && unavailableStorage.includes(storage)
        ? [`${spec.path}: storage "${storage}" is not available for ${framework}`]
        : []),
    ];
  });
};
```

- [ ] **Step 8:** In `src/plan.ts` import `codeFile` from `./custom-code.js`, and in `record`:

```ts
  const code = spec.code[codeFile(spec, framework) ?? ''] ?? '';
```

```ts
    raw: [spec.raw, code, notes, theme].filter(Boolean).join('\n'),
```

For TypeScript apps the record is the same as before, so nothing reruns.

- [ ] **Step 9:** In `src/prompt.ts` delete `protectedPath` and the `basename` import, import `protectedPath` from
  `./custom-code.js`, and replace the storage rule:

```ts
  storage: `Every storage offers asynchronous get, set, remove and clear. If a file for this storage is named above as
never to be edited, use it as it is. Otherwise write the storage from the Behavior section, in src/storage/.`,
```

In `stepPrompt`:

```ts
  const custom = project.specs.flatMap(item => protectedPath(item, framework) ?? []);
```

In `reviewPrompt`:

```ts
      .flatMap(spec => protectedPath(spec, framework) ?? [])
```

- [ ] **Step 10:** In `src/run.ts` import `codeFile, protectedPath, unsupported` from `./custom-code.js`, drop
  `protectedPath` from the `./prompt.js` import, and replace `copyCustomCode`:

```ts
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
```

Call `requireSupported(options);` as the first line of `buildApp` and, after `requireBuilt(options);`, in `updateApp`.

- [ ] **Step 11:** In `src/prompt.spec.ts` replace the `secure` fixture:

```ts
const secure = parseSpec(SpecType.Storage, 'x.md', '---\nname: secure\ncode: ../custom/secure.ts\n---\n', {
  '../custom/secure.ts': 'code',
});
```

- [ ] **Step 12:** `pnpm test` and `pnpm check`. Expected: PASS.
- [ ] **Step 13:** Commit `feat: pick hand-written code by language`.

### Task 4: Add the Dioxus target

**Files:** `src/constants.ts`, `src/frameworks.ts`, `src/performance.ts`, `src/run.spec.ts`,
`examples/tasks/custom/session_copy.rs`, `examples/tasks/spec/storage/session-storage.md`

- [ ] **Step 1: Failing test** at the end of `src/run.spec.ts`:

```ts
describe('dioxus', () => {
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
```

- [ ] **Step 2:** `pnpm test src/run.spec.ts`. Expected: FAIL.

- [ ] **Step 3:** In `src/constants.ts` add `Dioxus: 'dioxus',` to `Framework`, after `Angular`.

- [ ] **Step 4:** In `src/frameworks.ts` import `BuiltInStorage` with `Framework`, and add to `FRAMEWORKS`:

```ts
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
```

- [ ] **Step 5:** In `src/performance.ts` add to `BY_FRAMEWORK`:

```ts
  [Framework.Dioxus]: `Dioxus: use use_memo for computed values, never write a signal that the same effect or memo reads,
give list items a stable key, read signals as low in the tree as possible, and do not clone large data on each render.`,
```

- [ ] **Step 6:** Create `examples/tasks/custom/session_copy.rs`:

```rust
use web_sys::Storage;

fn storage() -> Option<Storage> {
    web_sys::window()?.session_storage().ok().flatten()
}

pub async fn get(key: &str) -> Option<String> {
    storage()?.get_item(key).ok().flatten()
}

pub async fn set(key: &str, value: &str) {
    if let Some(store) = storage() {
        let _ = store.set_item(key, value);
    }
}

pub async fn remove(key: &str) {
    if let Some(store) = storage() {
        let _ = store.remove_item(key);
    }
}

pub async fn clear() {
    if let Some(store) = storage() {
        let _ = store.clear();
    }
}
```

- [ ] **Step 7:** In `session-storage.md` replace the `code:` line:

```yaml
code: [../../custom/session-copy.ts, ../../custom/session_copy.rs]
```

This changes that spec's text, so an app already built reruns that one step.

- [ ] **Step 8:** `pnpm test`, `pnpm check`, `pnpm spa check --dir examples/tasks`. Expected: PASS, 16 specs valid.
- [ ] **Step 9:** Commit `feat: add a Dioxus target`.

### Task 5: Docs and manual test

**Files:** `README.md`, `docs/manual-tests.md`

- [ ] **Step 1:** In `README.md` change the first sentence to
  `Builds and updates Angular, React, Solid, Svelte and Dioxus apps from READMEs, using a coding agent.` and add
  before `## Example`:

```markdown
## Dioxus

Dioxus builds a Rust web app. Install Rust, then `rustup target add wasm32-unknown-unknown` and
`cargo install dioxus-cli --version 0.7.11 --locked`. Steps are checked with `cargo check`, and the first build takes
longer than the other targets. A storage `code` header can list one file per language. `preferences` storage is not
available.
```

- [ ] **Step 2:** In `docs/manual-tests.md` add the row `| S7 | Dioxus builds the same task app | never |` and:

```markdown

## S7: Dioxus builds the same task app

1. Run `pnpm spa build dioxus --dir examples/tasks`. Expected: every step passes and the app opens.
2. Repeat S1 step 3, S5 steps 1 and 2, and S6 in this app. Expected: the same results.
3. Open `examples/tasks/apps/dioxus/README.md` and follow it in a new terminal. Expected: the app starts.
4. Check `src/custom/session_copy.rs`. Expected: identical to the file in `examples/tasks/custom/`.
```

- [ ] **Step 3:** Commit `docs: describe the Dioxus target`.

### After the tasks

No agent has built a Dioxus app with this tool until S7 is run. That is a full 16-step build on your agent account,
so run it yourself or say to.
