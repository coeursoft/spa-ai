# SPA from READMEs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A command-line tool that builds and updates Angular, React, Solid and Svelte apps from READMEs, using a coding agent the user picks, shipped with a task management example.

**Architecture:** READMEs are parsed into specs, validated, and ordered by what they use. A planner compares them with each app's state file and yields one step per spec; a runner sends each step to the agent, verifies with the framework's build, and saves state after every success.

**Tech Stack:** TypeScript (ESM, Node 22), `tsx`, `vitest`, `yaml`.

## Decisions

- Spec types: `app`, `entity`, `storage`, `store`, `view`, `component`, `page`. Build order follows that list.
- Patterns for components and pages: `collection`, `detail`, `form`.
- Entity `key` defaults to `id`; a list means a composite key.
- `## Cache` on stores and views: `duration` in seconds (`0` default, or `forever`) and `storage` (`none` default, `localstorage`, `indexeddb`, `preferences`, or a custom storage spec).
- Views combine and slice store data, are read-only, and are invalidated by writes through the app.
- Hand edits survive: updates send the agent the before and after text of what changed.
- One agent run per spec. One retry when verification fails, then stop.
- Each app records, per spec, the text it was built from and the interface of what it used, so a stopped run resumes without losing dependent reruns.
- Agents: `claude`, `codex`, `custom`. The prompt is passed on standard input.
- Out of scope: READMEs from existing apps, test generation, backend code, OpenAPI, mock servers.

## Global Constraints

- Everything lives in `packages/spa-from-readmes/`.
- 2-space indent, arrow functions, braces on every `if`, `Array<T>`, `const` over `let`.
- No `as` type assertions (`as const` objects are used instead of enums).
- Object shapes are `interface`; every exported type is in `src/types.ts`.
- No loops that mutate arrays or maps; use `map`, `filter`, `reduce`.
- American English. Commit and push after each task on `feat/spa-from-readmes`.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/types.ts` | Every exported type |
| `src/constants.ts` | Spec types, frameworks, agents, built-in storage |
| `src/parse.ts` | One README to a `Spec`; reading sections |
| `src/load.ts` | A project folder to a `Project` |
| `src/graph.ts` | Dependencies and build order |
| `src/check.ts` | Validation |
| `src/plan.ts` | State comparison to steps |
| `src/prompt.ts` | Instructions sent to the agent |
| `src/exec.ts` | Running a command |
| `src/agents.ts` | Agent adapters |
| `src/frameworks.ts` | Scaffold and verify commands |
| `src/run.ts` | Build, update, drift |
| `src/cli.ts` | Arguments and config |
| `examples/tasks/` | Task management example |

---

### Task 1: Package, types and constants

**Files:**
- Create: `packages/spa-from-readmes/package.json`, `tsconfig.json`, `.gitignore`, `src/types.ts`, `src/constants.ts`

**Interfaces:**
- Produces: every type and constant the later tasks import.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "@coeursoft/spa-from-readmes",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "spa": "tsx src/cli.ts",
    "test": "vitest run",
    "check": "tsc -p tsconfig.json"
  },
  "dependencies": {
    "yaml": "^2.9.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsx": "^4.19.3",
    "typescript": "^5.3.3",
    "vitest": "^3.2.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json` and `.gitignore`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

```gitignore
node_modules
examples/*/apps/
```

- [ ] **Step 3: Create `src/constants.ts`**

```ts
// Listed in build order.
export const SpecType = {
  App: 'app',
  Entity: 'entity',
  Storage: 'storage',
  Store: 'store',
  View: 'view',
  Component: 'component',
  Page: 'page',
} as const;

export const Framework = {
  Angular: 'angular',
  React: 'react',
  Solid: 'solid',
  Svelte: 'svelte',
} as const;

export const AgentName = {
  Claude: 'claude',
  Codex: 'codex',
  Custom: 'custom',
} as const;

export const Pattern = {
  Collection: 'collection',
  Detail: 'detail',
  Form: 'form',
} as const;

export const BuiltInStorage = {
  None: 'none',
  LocalStorage: 'localstorage',
  IndexedDb: 'indexeddb',
  Preferences: 'preferences',
} as const;

export const Reason = {
  Added: 'added',
  Changed: 'changed',
  Dependency: 'dependency',
  Cache: 'cache',
  Removed: 'removed',
} as const;

export const SPEC_FOLDERS = [
  { folder: 'entities', type: SpecType.Entity },
  { folder: 'storage', type: SpecType.Storage },
  { folder: 'stores', type: SpecType.Store },
  { folder: 'views', type: SpecType.View },
  { folder: 'components', type: SpecType.Component },
  { folder: 'pages', type: SpecType.Page },
] as const;

export const STATE_FILE = '.spa-state.json';
```

- [ ] **Step 4: Create `src/types.ts`**

```ts
import type { AgentName, Framework, Reason, SpecType } from './constants.js';

export type SpecTypeName = (typeof SpecType)[keyof typeof SpecType];
export type FrameworkName = (typeof Framework)[keyof typeof Framework];
export type AgentId = (typeof AgentName)[keyof typeof AgentName];
export type ReasonName = (typeof Reason)[keyof typeof Reason];

export interface SpecMeta {
  uses: Array<string>;
  key: Array<string>;
  pattern?: string;
  store?: string;
  view?: string;
  code?: string;
  route?: string;
}

export interface Spec {
  type: SpecTypeName;
  declaredType?: string;
  name: string;
  path: string;
  meta: SpecMeta;
  sections: Record<string, string>;
  raw: string;
  // Contents of a custom storage's code file.
  code?: string;
}

export interface Operation {
  name: string;
  params: Array<string>;
}

export interface Project {
  root: string;
  specs: Array<Spec>;
  notes: Partial<Record<FrameworkName, string>>;
}

export interface SpecRecord {
  type: SpecTypeName;
  raw: string;
  // Interface hash of each dependency when this spec was built.
  deps: Record<string, string>;
  cacheVersion: string;
}

export interface AppState {
  specs: Record<string, SpecRecord>;
}

export interface Step {
  reason: ReasonName;
  name: string;
  type: SpecTypeName;
  before?: string;
  // Undefined when the spec was removed.
  record?: SpecRecord;
}

export interface CommandResult {
  ok: boolean;
  output: string;
}

export interface CommandOptions {
  cwd: string;
  input?: string;
}

export type CommandRunner = (command: Array<string>, options: CommandOptions) => Promise<CommandResult>;

export interface AgentOptions {
  cwd: string;
  readOnly: boolean;
}

export type Agent = (prompt: string, options: AgentOptions) => Promise<CommandResult>;

export interface Config {
  agent: AgentId;
  frameworks: Array<FrameworkName>;
  customCommand?: Array<string>;
}

export interface FrameworkDefinition {
  scaffold: Array<string>;
  install: Array<string>;
  verify: Array<Array<string>>;
  notes: string;
}

export interface RunOptions {
  project: Project;
  framework: FrameworkName;
  agent: Agent;
  exec: CommandRunner;
  log: (line: string) => void;
}

export interface DriftReport {
  report: string;
  filesChanged: boolean;
}
```

- [ ] **Step 5: Install and type-check**

Run: `pnpm install`
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add packages/spa-from-readmes pnpm-lock.yaml
git commit -m "feat(spa-from-readmes): add the package, types and constants"
```

Review the `pnpm-lock.yaml` diff before committing: it should add only this package's entries.

---

### Task 2: Parse and load READMEs

**Files:**
- Create: `src/parse.ts`, `src/load.ts`
- Test: `src/parse.spec.ts`

**Interfaces:**
- Produces: `parseSpec(type, path, text, code?): Spec`, `fieldNames(section?): Array<string>`, `operations(section?): Array<Operation>`, `settings(section?): Record<string, string>`, `loadProject(root): Project`.

- [ ] **Step 1: Write the failing test `src/parse.spec.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { SpecType } from './constants.js';
import { fieldNames, operations, parseSpec, settings } from './parse.js';

const entity = `---
type: entity
name: Task
uses: [Project]
---

## Fields
- \`id\`: string, read-only
- \`title\`, \`done\`: required

## Operations
- \`list()\`: GET /tasks
- \`update(id, changes)\`: PATCH /tasks/{id}
`;

describe('parseSpec', () => {
  it('reads the header and sections', () => {
    const spec = parseSpec(SpecType.Entity, 'spec/entities/task.md', entity);
    expect(spec.name).toBe('Task');
    expect(spec.meta.uses).toEqual(['Project']);
    expect(spec.meta.key).toEqual(['id']);
    expect(Object.keys(spec.sections)).toEqual(['Fields', 'Operations']);
  });

  it('reads a single and a composite key', () => {
    const single = parseSpec(SpecType.Entity, 'a.md', '---\nname: A\nkey: slug\n---\n');
    const composite = parseSpec(SpecType.Entity, 'b.md', '---\nname: B\nkey: [x, y]\n---\n');
    expect(single.meta.key).toEqual(['slug']);
    expect(composite.meta.key).toEqual(['x', 'y']);
  });

  it('names app.md without a header', () => {
    expect(parseSpec(SpecType.App, 'spec/app.md', '## Purpose\nTasks').name).toBe('app');
  });
});

describe('section readers', () => {
  const spec = parseSpec(SpecType.Entity, 'spec/entities/task.md', entity);

  it('lists field names, including several on one line', () => {
    expect(fieldNames(spec.sections.Fields)).toEqual(['id', 'title', 'done']);
  });

  it('lists operations with their parameters', () => {
    expect(operations(spec.sections.Operations)).toEqual([
      { name: 'list', params: [] },
      { name: 'update', params: ['id', 'changes'] },
    ]);
  });

  it('reads cache settings', () => {
    expect(settings('- duration: 600\n- storage: indexeddb')).toEqual({ duration: '600', storage: 'indexeddb' });
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./parse.js` cannot be found.

- [ ] **Step 3: Write `src/parse.ts`**

```ts
import { parse as parseYaml } from 'yaml';
import { SpecType } from './constants.js';
import type { Operation, Spec, SpecTypeName } from './types.js';

const HEADER = /^---\n([\s\S]*?)\n---\n?/;

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const text = (value: unknown): string | undefined => {
  return typeof value === 'string' ? value : undefined;
};

const list = (value: unknown): Array<string> => {
  if (typeof value === 'string') {
    return [value];
  }
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
};

const readSections = (body: string): Record<string, string> => {
  const parts = body.split(/^## /m).slice(1);
  return Object.fromEntries(
    parts.map((part) => {
      const [title, ...rest] = part.split('\n');
      return [title.trim(), rest.join('\n').trim()];
    }),
  );
};

export const parseSpec = (type: SpecTypeName, path: string, source: string, code?: string): Spec => {
  const raw = source.replaceAll('\r\n', '\n');
  const match = raw.match(HEADER);
  const parsed: unknown = match ? parseYaml(match[1]) : {};
  const header = isRecord(parsed) ? parsed : {};
  const key = list(header.key);
  return {
    type,
    declaredType: text(header.type),
    name: type === SpecType.App ? SpecType.App : (text(header.name) ?? ''),
    path,
    meta: {
      uses: list(header.uses),
      key: key.length ? key : ['id'],
      pattern: text(header.pattern),
      store: text(header.store),
      view: text(header.view),
      code: text(header.code),
      route: text(header.route),
    },
    sections: readSections(match ? raw.slice(match[0].length) : raw),
    raw,
    code,
  };
};

const items = (section = ''): Array<string> => {
  return section.split('\n').filter((line) => line.startsWith('- '));
};

// Names are the backticked words before the first colon of each item.
export const fieldNames = (section?: string): Array<string> => {
  return items(section).flatMap((line) => [...line.split(':')[0].matchAll(/`(\w+)`/g)].map((match) => match[1]));
};

export const operations = (section?: string): Array<Operation> => {
  return items(section).flatMap((line) => {
    const match = line.match(/^- `(\w+)\(([^)]*)\)`/);
    if (!match) {
      return [];
    }
    const params = match[2]
      .split(',')
      .map((param) => param.trim())
      .filter(Boolean);
    return [{ name: match[1], params }];
  });
};

export const settings = (section?: string): Record<string, string> => {
  return Object.fromEntries(
    items(section).flatMap((line) => {
      const match = line.match(/^- (\w+):\s*(.+)$/);
      return match ? [[match[1], match[2].trim()]] : [];
    }),
  );
};
```

- [ ] **Step 4: Write `src/load.ts`**

```ts
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { Framework, SPEC_FOLDERS, SpecType } from './constants.js';
import { parseSpec } from './parse.js';
import type { Project, Spec, SpecTypeName } from './types.js';

const readOptional = (path: string): string | undefined => {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
};

const readSpec = (root: string, type: SpecTypeName, path: string): Spec => {
  const source = readFileSync(path, 'utf8');
  const spec = parseSpec(type, relative(root, path), source);
  if (!spec.meta.code) {
    return spec;
  }
  return { ...spec, code: readOptional(resolve(dirname(path), spec.meta.code)) };
};

export const loadProject = (root: string): Project => {
  const specRoot = join(root, 'spec');
  const appPath = join(specRoot, 'app.md');
  const app = existsSync(appPath) ? [readSpec(root, SpecType.App, appPath)] : [];
  const others = SPEC_FOLDERS.flatMap(({ folder, type }) => {
    const directory = join(specRoot, folder);
    if (!existsSync(directory)) {
      return [];
    }
    return readdirSync(directory)
      .filter((file) => file.endsWith('.md'))
      .sort()
      .map((file) => readSpec(root, type, join(directory, file)));
  });
  const notes = Object.fromEntries(
    Object.values(Framework).flatMap((framework) => {
      const note = readOptional(join(specRoot, 'frameworks', `${framework}.md`));
      return note ? [[framework, note]] : [];
    }),
  );
  return { root, specs: [...app, ...others], notes };
};
```

- [ ] **Step 5: Run the tests and the type check**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add packages/spa-from-readmes/src
git commit -m "feat(spa-from-readmes): parse and load spec READMEs"
```

---

### Task 3: Dependencies and build order

**Files:**
- Create: `src/graph.ts`
- Test: `src/graph.spec.ts`

**Interfaces:**
- Consumes: `Spec`, `settings`.
- Produces: `dependencyNames(spec, specs): Array<string>`, `orderSpecs(specs): Array<Spec>` (throws on a cycle).

- [ ] **Step 1: Write the failing test `src/graph.spec.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { SpecType } from './constants.js';
import { dependencyNames, orderSpecs } from './graph.js';
import { parseSpec } from './parse.js';
import type { SpecTypeName } from './types.js';

const make = (type: SpecTypeName, header: string, body = '') => {
  return parseSpec(type, 'x.md', `---\n${header}\n---\n${body}`);
};

const project = make(SpecType.Entity, 'name: Project');
const task = make(SpecType.Entity, 'name: Task\nuses: [Project]');
const secure = make(SpecType.Storage, 'name: secure');
const projects = make(SpecType.Store, 'name: projectsStore\nuses: [Project]');
const tasks = make(SpecType.Store, 'name: tasksStore\nuses: [Task]', '## Cache\n- storage: secure');
const form = make(SpecType.Component, 'name: TaskForm\npattern: form\nstore: tasksStore');
const specs = [form, tasks, projects, secure, task, project];

describe('dependencyNames', () => {
  it('includes custom storage', () => {
    expect(dependencyNames(tasks, specs)).toEqual(['Task', 'secure']);
  });

  it('gives a form the stores that fill its relation pickers', () => {
    expect(dependencyNames(form, specs)).toEqual(['tasksStore', 'projectsStore']);
  });
});

describe('orderSpecs', () => {
  it('puts each spec after what it uses', () => {
    expect(orderSpecs(specs).map((spec) => spec.name)).toEqual([
      'Project',
      'Task',
      'secure',
      'projectsStore',
      'tasksStore',
      'TaskForm',
    ]);
  });

  it('rejects a cycle', () => {
    const a = make(SpecType.View, 'name: A\nuses: [B]');
    const b = make(SpecType.View, 'name: B\nuses: [A]');
    expect(() => orderSpecs([a, b])).toThrow('Circular uses: A -> B -> A');
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./graph.js` cannot be found.

- [ ] **Step 3: Write `src/graph.ts`**

```ts
import { BuiltInStorage, Pattern, SpecType } from './constants.js';
import { settings } from './parse.js';
import type { Spec } from './types.js';

const isBuiltIn = (name: string): boolean => {
  return Object.values(BuiltInStorage).some((value) => value === name);
};

const relationStores = (spec: Spec, specs: Array<Spec>): Array<string> => {
  if (spec.meta.pattern !== Pattern.Form) {
    return [];
  }
  const store = specs.find((other) => other.name === spec.meta.store);
  const entities = specs.filter((other) => store?.meta.uses.includes(other.name) && other.type === SpecType.Entity);
  const related = entities.flatMap((entity) => entity.meta.uses);
  return specs
    .filter((other) => other.type === SpecType.Store && other.meta.uses.some((name) => related.includes(name)))
    .map((other) => other.name);
};

export const dependencyNames = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const storage = settings(spec.sections.Cache).storage;
  const names = [
    ...spec.meta.uses,
    ...(spec.meta.store ? [spec.meta.store] : []),
    ...(spec.meta.view ? [spec.meta.view] : []),
    ...(storage && !isBuiltIn(storage) ? [storage] : []),
    ...relationStores(spec, specs),
  ];
  return [...new Set(names)].filter((name) => name !== spec.name);
};

const rank = (spec: Spec): number => {
  return Object.values(SpecType).indexOf(spec.type);
};

export const orderSpecs = (specs: Array<Spec>): Array<Spec> => {
  const sorted = [...specs].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const visit = (done: Array<Spec>, spec: Spec, trail: Array<string>): Array<Spec> => {
    if (trail.includes(spec.name)) {
      throw new Error(`Circular uses: ${[...trail, spec.name].join(' -> ')}`);
    }
    if (done.includes(spec)) {
      return done;
    }
    const names = dependencyNames(spec, specs);
    const after = sorted
      .filter((other) => names.includes(other.name))
      .reduce((acc, other) => visit(acc, other, [...trail, spec.name]), done);
    return [...after, spec];
  };
  return sorted.reduce<Array<Spec>>((done, spec) => visit(done, spec, []), []);
};
```

- [ ] **Step 4: Run the tests**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/spa-from-readmes/src/graph.ts packages/spa-from-readmes/src/graph.spec.ts
git commit -m "feat(spa-from-readmes): order specs by what they use"
```

---

### Task 4: Validation

**Files:**
- Create: `src/check.ts`
- Test: `src/check.spec.ts`

**Interfaces:**
- Consumes: `Project`, `dependencyNames`, `orderSpecs`, `fieldNames`, `operations`, `settings`.
- Produces: `checkProject(project): Array<string>` (empty when valid).

- [ ] **Step 1: Write the failing test `src/check.spec.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { checkProject } from './check.js';
import { SpecType } from './constants.js';
import { parseSpec } from './parse.js';
import type { SpecTypeName } from './types.js';

const make = (type: SpecTypeName, header: string, body: string) => {
  return parseSpec(type, `${type}.md`, `---\ntype: ${type}\n${header}\n---\n${body}`);
};

const app = parseSpec(SpecType.App, 'spec/app.md', '## Purpose\nTasks');
const task = make(SpecType.Entity, 'name: Task', '## Fields\n- `id`: string\n## Operations\n- `get(id)`: GET\n');
const check = (...specs: Array<ReturnType<typeof make>>) => {
  return checkProject({ root: '.', specs: [app, ...specs], notes: {} });
};

describe('checkProject', () => {
  it('accepts a valid project', () => {
    expect(check(task)).toEqual([]);
  });

  it('reports a missing section and an unknown reference', () => {
    const store = make(SpecType.Store, 'name: s\nuses: [Nope]', '## State\n');
    expect(check(task, store)).toEqual(['store.md: missing section "Actions"', 'store.md: unknown reference "Nope"']);
  });

  it('reports a key that is not a field or not accepted by get', () => {
    const entity = make(SpecType.Entity, 'name: A\nkey: slug', '## Fields\n- `id`: string\n## Operations\n- `get(id)`: x');
    expect(check(entity)).toEqual([
      'entity.md: key "slug" is not a field',
      'entity.md: operation "get" must accept "slug"',
    ]);
  });

  it('reports a bad duration and unknown storage', () => {
    const store = make(SpecType.Store, 'name: s', '## State\n## Actions\n## Cache\n- duration: 10m\n- storage: disk');
    expect(check(task, store)).toEqual([
      'store.md: duration must be a whole number of seconds or "forever"',
      'store.md: unknown storage "disk"',
    ]);
  });

  it('reports a call to an operation that does not exist', () => {
    const store = make(SpecType.Store, 'name: s\nuses: [Task]', '## State\n## Actions\n- `load()`: calls Task.list');
    expect(check(task, store)).toEqual(['store.md: Task has no field or operation "list"']);
  });

  it('requires a store for a form', () => {
    const form = make(SpecType.Component, 'name: F\npattern: form', '');
    expect(check(form)).toEqual(['component.md: a form needs a "store"']);
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./check.js` cannot be found.

- [ ] **Step 3: Write `src/check.ts`**

```ts
import { BuiltInStorage, Pattern, SpecType } from './constants.js';
import { dependencyNames, orderSpecs } from './graph.js';
import { fieldNames, operations, settings } from './parse.js';
import type { Project, Spec } from './types.js';

const requiredSections = (spec: Spec): Array<string> => {
  if (spec.type === SpecType.Entity) {
    return ['Fields', 'Operations'];
  }
  if (spec.type === SpecType.Store) {
    return ['State', 'Actions'];
  }
  if (spec.type === SpecType.View) {
    return ['Fields'];
  }
  if (spec.type === SpecType.Storage) {
    return spec.meta.code ? [] : ['Behavior'];
  }
  if (spec.type === SpecType.Component || spec.type === SpecType.Page) {
    return spec.meta.pattern ? [] : ['Behavior'];
  }
  return [];
};

const headerErrors = (spec: Spec): Array<string> => {
  if (spec.type === SpecType.App) {
    return [];
  }
  return [
    ...(spec.name ? [] : ['missing "name"']),
    ...(spec.declaredType === spec.type ? [] : [`"type" must be "${spec.type}"`]),
    ...(spec.type === SpecType.Page && !spec.meta.route ? ['a page needs a "route"'] : []),
    ...(spec.meta.code && spec.code === undefined ? [`code file "${spec.meta.code}" does not exist`] : []),
  ];
};

const patternErrors = (spec: Spec): Array<string> => {
  const { pattern, store, view } = spec.meta;
  if (!pattern) {
    return [];
  }
  if (!Object.values(Pattern).some((value) => value === pattern)) {
    return [`unknown pattern "${pattern}"`];
  }
  if (pattern === Pattern.Form) {
    return store ? [] : ['a form needs a "store"'];
  }
  return store || view ? [] : [`a ${pattern} needs a "store" or a "view"`];
};

const keyErrors = (spec: Spec): Array<string> => {
  if (spec.type !== SpecType.Entity && spec.type !== SpecType.View) {
    return [];
  }
  const fields = fieldNames(spec.sections.Fields);
  const missing = spec.meta.key.filter((key) => !fields.includes(key)).map((key) => `key "${key}" is not a field`);
  const unaccepted = operations(spec.sections.Operations)
    .filter((operation) => ['get', 'update', 'delete'].includes(operation.name))
    .flatMap((operation) =>
      spec.meta.key
        .filter((key) => !operation.params.includes(key))
        .map((key) => `operation "${operation.name}" must accept "${key}"`),
    );
  return [...missing, ...unaccepted];
};

const cacheErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const { duration, storage } = settings(spec.sections.Cache);
  const badDuration = duration !== undefined && !/^(\d+|forever)$/.test(duration);
  const knownStorage = [
    ...Object.values(BuiltInStorage),
    ...specs.filter((other) => other.type === SpecType.Storage).map((other) => other.name),
  ];
  return [
    ...(badDuration ? ['duration must be a whole number of seconds or "forever"'] : []),
    ...(storage && !knownStorage.some((name) => name === storage) ? [`unknown storage "${storage}"`] : []),
  ];
};

const referenceErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const names = specs.map((other) => other.name);
  const storage = settings(spec.sections.Cache).storage;
  // Unknown storage is reported by cacheErrors.
  return dependencyNames(spec, specs)
    .filter((name) => name !== storage && !names.includes(name))
    .map((name) => `unknown reference "${name}"`);
};

const memberErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const body = Object.values(spec.sections).join('\n');
  return specs
    .filter((other) => other.type === SpecType.Entity)
    .flatMap((entity) => {
      const known = [
        ...fieldNames(entity.sections.Fields),
        ...operations(entity.sections.Operations).map((operation) => operation.name),
      ];
      return [...body.matchAll(new RegExp(`\\b${entity.name}\\.(\\w+)`, 'g'))]
        .map((match) => match[1])
        .filter((member) => !known.includes(member))
        .map((member) => `${entity.name} has no field or operation "${member}"`);
    });
};

const cycleErrors = (specs: Array<Spec>): Array<string> => {
  try {
    orderSpecs(specs);
    return [];
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
};

export const checkProject = (project: Project): Array<string> => {
  const { specs } = project;
  const names = specs.map((spec) => spec.name);
  const duplicates = [...new Set(names.filter((name, index) => name && names.indexOf(name) !== index))];
  const perSpec = specs.flatMap((spec) =>
    [
      ...headerErrors(spec),
      ...requiredSections(spec)
        .filter((section) => spec.sections[section] === undefined)
        .map((section) => `missing section "${section}"`),
      ...patternErrors(spec),
      ...keyErrors(spec),
      ...referenceErrors(spec, specs),
      ...cacheErrors(spec, specs),
      ...memberErrors(spec, specs),
    ].map((error) => `${spec.path}: ${error}`),
  );
  return [
    ...(specs.some((spec) => spec.type === SpecType.App) ? [] : ['spec/app.md is missing']),
    ...duplicates.map((name) => `duplicate name "${name}"`),
    ...perSpec,
    ...cycleErrors(specs),
  ];
};
```

- [ ] **Step 4: Run the tests and the type check**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add packages/spa-from-readmes/src/check.ts packages/spa-from-readmes/src/check.spec.ts
git commit -m "feat(spa-from-readmes): validate specs"
```

---

### Task 5: Planner

**Files:**
- Create: `src/plan.ts`
- Test: `src/plan.spec.ts`

**Interfaces:**
- Consumes: `orderSpecs`, `dependencyNames`, `Project`, `AppState`.
- Produces: `planSteps(project, state, framework): Array<Step>`, `applyStep(state, step): AppState`.

- [ ] **Step 1: Write the failing test `src/plan.spec.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { Reason, SpecType } from './constants.js';
import { parseSpec } from './parse.js';
import { applyStep, planSteps } from './plan.js';
import type { AppState, Project, Step } from './types.js';

const entity = (fields: string, behavior = 'a') => {
  const body = `## Fields\n${fields}\n## Behavior\n${behavior}`;
  return parseSpec(SpecType.Entity, 'task.md', `---\nname: Task\n---\n${body}`);
};
const store = parseSpec(SpecType.Store, 's.md', '---\nname: tasksStore\nuses: [Task]\n---\n## State\n');
const view = parseSpec(SpecType.View, 'v.md', '---\nname: Open\nuses: [tasksStore]\n---\n## Fields\n');
const project = (task: ReturnType<typeof entity>): Project => {
  return { root: '.', specs: [task, store, view], notes: {} };
};
const built = (source: Project): AppState => {
  return planSteps(source, { specs: {} }, 'react').reduce(applyStep, { specs: {} });
};
const summary = (steps: Array<Step>) => {
  return steps.map((step) => `${step.name}:${step.reason}`);
};

describe('planSteps', () => {
  const state = built(project(entity('- `id`: string')));

  it('adds everything to a new app', () => {
    const steps = planSteps(project(entity('- `id`: string')), { specs: {} }, 'react');
    expect(summary(steps)).toEqual(['Task:added', 'tasksStore:added', 'Open:added']);
  });

  it('does nothing when nothing changed', () => {
    expect(planSteps(project(entity('- `id`: string')), state, 'react')).toEqual([]);
  });

  it('reruns only the spec when behavior changes', () => {
    const steps = planSteps(project(entity('- `id`: string', 'b')), state, 'react');
    expect(summary(steps)).toEqual(['Task:changed']);
  });

  it('reruns users and cached copies when fields change', () => {
    const steps = planSteps(project(entity('- `id`: number')), state, 'react');
    expect(summary(steps)).toEqual(['Task:changed', 'tasksStore:dependency', 'Open:cache']);
  });

  it('still reruns users after a stopped run', () => {
    const next = project(entity('- `id`: number'));
    const resumed = applyStep(state, planSteps(next, state, 'react')[0]);
    expect(summary(planSteps(next, resumed, 'react'))).toEqual(['tasksStore:dependency', 'Open:cache']);
  });

  it('removes deleted specs last', () => {
    const steps = planSteps({ root: '.', specs: [], notes: {} }, state, 'react');
    expect(steps.map((step) => step.reason)).toEqual([Reason.Removed, Reason.Removed, Reason.Removed]);
    expect(steps.map((step) => step.name)).toEqual(['Open', 'tasksStore', 'Task']);
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./plan.js` cannot be found.

- [ ] **Step 3: Write `src/plan.ts`**

```ts
import { createHash } from 'node:crypto';
import { Reason, SpecType } from './constants.js';
import { dependencyNames, orderSpecs } from './graph.js';
import type { AppState, FrameworkName, Project, ReasonName, Spec, SpecRecord, Step } from './types.js';

// A change to one of these reruns whatever uses the spec.
const INTERFACE_SECTIONS = ['Fields', 'Operations', 'Props', 'State', 'Actions', 'Events', 'Params'];

const hash = (value: string): string => {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
};

const interfaceHash = (spec: Spec): string => {
  const sections = INTERFACE_SECTIONS.map((name) => spec.sections[name] ?? '');
  return hash(JSON.stringify([spec.meta.key, spec.meta.route, sections]));
};

const allDependencies = (spec: Spec, specs: Array<Spec>): Array<Spec> => {
  const direct = specs.filter((other) => dependencyNames(spec, specs).includes(other.name));
  return [...new Set(direct.flatMap((other) => [other, ...allDependencies(other, specs)]))];
};

// Saved copies are discarded when this changes.
const cacheVersion = (spec: Spec, specs: Array<Spec>): string => {
  if (spec.type !== SpecType.Store && spec.type !== SpecType.View) {
    return '';
  }
  const fields = allDependencies(spec, specs)
    .filter((other) => other.type === SpecType.Entity)
    .map((other) => `${other.name}:${other.sections.Fields ?? ''}`)
    .sort();
  return hash(JSON.stringify([spec.type === SpecType.View ? spec.raw : '', fields]));
};

const record = (spec: Spec, project: Project, framework: FrameworkName): SpecRecord => {
  const names = dependencyNames(spec, project.specs);
  const deps = project.specs.filter((other) => names.includes(other.name));
  const notes = spec.type === SpecType.App ? (project.notes[framework] ?? '') : '';
  return {
    type: spec.type,
    raw: [spec.raw, spec.code ?? '', notes].filter(Boolean).join('\n'),
    deps: Object.fromEntries(deps.map((other) => [other.name, interfaceHash(other)])),
    cacheVersion: cacheVersion(spec, project.specs),
  };
};

const reasonFor = (next: SpecRecord, previous?: SpecRecord): ReasonName | undefined => {
  if (!previous) {
    return Reason.Added;
  }
  if (previous.raw !== next.raw) {
    return Reason.Changed;
  }
  if (JSON.stringify(previous.deps) !== JSON.stringify(next.deps)) {
    return Reason.Dependency;
  }
  return previous.cacheVersion === next.cacheVersion ? undefined : Reason.Cache;
};

export const planSteps = (project: Project, state: AppState, framework: FrameworkName): Array<Step> => {
  const updates = orderSpecs(project.specs).flatMap((spec): Array<Step> => {
    const previous = state.specs[spec.name];
    const next = record(spec, project, framework);
    const reason = reasonFor(next, previous);
    return reason ? [{ reason, name: spec.name, type: spec.type, before: previous?.raw, record: next }] : [];
  });
  const names = project.specs.map((spec) => spec.name);
  const order = Object.values(SpecType);
  const removals = Object.entries(state.specs)
    .filter(([name]) => !names.includes(name))
    .sort(([, a], [, b]) => order.indexOf(b.type) - order.indexOf(a.type))
    .map(([name, old]): Step => ({ reason: Reason.Removed, name, type: old.type, before: old.raw }));
  return [...updates, ...removals];
};

export const applyStep = (state: AppState, step: Step): AppState => {
  const others = Object.entries(state.specs).filter(([name]) => name !== step.name);
  const added: Array<[string, SpecRecord]> = step.record ? [[step.name, step.record]] : [];
  return { specs: Object.fromEntries([...others, ...added]) };
};
```

- [ ] **Step 4: Run the tests and the type check**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add packages/spa-from-readmes/src/plan.ts packages/spa-from-readmes/src/plan.spec.ts
git commit -m "feat(spa-from-readmes): plan the steps for an app"
```

---

### Task 6: Prompts

**Files:**
- Create: `src/prompt.ts`
- Test: `src/prompt.spec.ts`

**Interfaces:**
- Consumes: `Step`, `Project`, `dependencyNames`.
- Produces: `stepPrompt(step, project, framework, frameworkNotes): string`, `retryPrompt(prompt, errors): string`, `driftPrompt(project): string`, `protectedPath(spec): string | undefined`.

- [ ] **Step 1: Write the failing test `src/prompt.spec.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { SpecType } from './constants.js';
import { parseSpec } from './parse.js';
import { planSteps } from './plan.js';
import { stepPrompt } from './prompt.js';

const task = parseSpec(SpecType.Entity, 't.md', '---\nname: Task\n---\n## Fields\n- `id`: string');
const store = parseSpec(SpecType.Store, 's.md', '---\nname: tasksStore\nuses: [Task]\n---\n## State\n');
const secure = parseSpec(SpecType.Storage, 'x.md', '---\nname: secure\ncode: ../custom/secure.ts\n---\n', 'code');
const project = { root: '.', specs: [task, store, secure], notes: {} };
const steps = planSteps(project, { specs: {} }, 'react');
const prompt = (name: string) => {
  const step = steps.find((item) => item.name === name);
  return step ? stepPrompt(step, project, 'react', 'Use hooks.') : '';
};

describe('stepPrompt', () => {
  it('includes the spec, what it uses, the rules and the cache version', () => {
    const text = prompt('tasksStore');
    expect(text).toContain('Use hooks.');
    expect(text).toContain('## State');
    expect(text).toContain('- `id`: string');
    expect(text).toContain('duration');
    expect(text).toMatch(/Cache version: [0-9a-f]{12}/);
  });

  it('protects hand-written storage code', () => {
    expect(prompt('secure')).toContain('Never edit src/custom/secure.ts');
  });

  it('shows the previous text for a change', () => {
    const step = { ...steps[0], before: 'old text' };
    expect(stepPrompt(step, project, 'react', '')).toContain('old text');
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./prompt.js` cannot be found.

- [ ] **Step 3: Write `src/prompt.ts`**

```ts
import { basename } from 'node:path';
import { Reason, SpecType } from './constants.js';
import { dependencyNames } from './graph.js';
import type { FrameworkName, Project, Spec, SpecTypeName, Step } from './types.js';

const CACHE_RULES = `Cache section: "duration" is in seconds. 0 or absent means refetch every time, a positive number means reuse
until that old, "forever" means fetch once and refetch only on refresh. "storage" is none (default, memory only),
localstorage, indexeddb, preferences (@capacitor/preferences) or a custom storage by name. Save the cache version with
every saved copy and discard copies saved under another version. Cache each set of parameters separately.`;

const PATTERN_RULES = `Patterns. collection: list every item of the store or view, with loading, empty and error states, and
create, edit and delete actions only for operations the entity has. detail: show one item found by its key. form: one
component for create and update, with validation from the entity's field details, save errors shown, key fields
read-only when editing, read-only fields left out when creating, and relations as pickers filled from their stores.
Without a Show or Fields section, include every field except id.`;

const RULES: Record<SpecTypeName, string> = {
  app: 'Set up what the whole app shares: layout, routing, styling, and the API client from the Data section. Read secrets from environment variables.',
  entity: 'Create the entity type and one function per operation. The key identifies an item.',
  storage: `Every storage offers asynchronous get, set, remove and clear. If the header has "code", that file is
already in src/custom/: leave it as it is. Otherwise write the storage from the Behavior section, in src/storage/.`,
  store: `Create the store with its State and Actions. Find, replace and remove items by key. A write marks every view
that depends on the store as out of date. ${CACHE_RULES}`,
  view: `Create read-only derived data from the stores and views it uses, applying Slice and Params. It is loading until
all of them are ready and failed if one fails. A write through any underlying store marks it out of date; recompute at
once if it is on screen. ${CACHE_RULES}`,
  component: `Create the component with its Props, State, Events and Behavior. ${PATTERN_RULES}`,
  page: `Create the page and register its route. ${PATTERN_RULES}`,
};

export const protectedPath = (spec: Spec): string | undefined => {
  return spec.meta.code ? `src/custom/${basename(spec.meta.code)}` : undefined;
};

const block = (title: string, body: string): string => {
  return `<${title}>\n${body}\n</${title}>`;
};

export const stepPrompt = (step: Step, project: Project, framework: FrameworkName, frameworkNotes: string): string => {
  const spec = project.specs.find((item) => item.name === step.name);
  const app = project.specs.find((item) => item.type === SpecType.App);
  const names = spec ? dependencyNames(spec, project.specs) : [];
  const dependencies = project.specs.filter((item) => names.includes(item.name));
  const custom = project.specs.flatMap((item) => protectedPath(item) ?? []);
  const task =
    step.reason === Reason.Removed
      ? `The ${step.type} "${step.name}" was removed from the specs. Delete its code and every use of it.`
      : step.before === undefined
        ? `Implement the ${step.type} "${step.name}".`
        : `Update the existing code for the ${step.type} "${step.name}" (${step.reason}). Keep hand edits that the specs do not contradict.`;
  return [
    `You are working in an existing ${framework} TypeScript app in the current directory. ${task}`,
    'Change only what this task needs. Do not run commands.',
    ...custom.map((path) => `Never edit ${path}: its author maintains it.`),
    frameworkNotes,
    project.notes[framework] ?? '',
    RULES[step.type],
    app && app.name !== step.name ? block('app', app.raw) : '',
    step.before === undefined ? '' : block('previous-spec', step.before),
    step.record ? block('spec', step.record.raw) : '',
    ...dependencies.map((item) => block('used-spec', item.raw)),
    step.record?.cacheVersion ? `Cache version: ${step.record.cacheVersion}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
};

export const retryPrompt = (prompt: string, errors: string): string => {
  return `${prompt}\n\nYour previous attempt failed verification. Fix these errors:\n\n${block('errors', errors)}`;
};

export const driftPrompt = (project: Project): string => {
  return [
    'Compare the code in the current directory with these specs. Do not edit any file.',
    'List each disagreement as: spec name, what the spec says, what the code does. If there are none, say "No drift".',
    ...project.specs.map((spec) => block('spec', spec.raw)),
  ].join('\n\n');
};
```

- [ ] **Step 4: Run the tests and the type check**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add packages/spa-from-readmes/src/prompt.ts packages/spa-from-readmes/src/prompt.spec.ts
git commit -m "feat(spa-from-readmes): write the agent instructions"
```

---

### Task 7: Commands, agents and frameworks

**Files:**
- Create: `src/exec.ts`, `src/agents.ts`, `src/frameworks.ts`
- Test: `src/agents.spec.ts`

**Interfaces:**
- Produces: `runCommand: CommandRunner`, `createAgent(id, config, exec): Agent`, `FRAMEWORKS: Record<FrameworkName, FrameworkDefinition>`.

- [ ] **Step 1: Write the failing test `src/agents.spec.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { createAgent } from './agents.js';
import { AgentName } from './constants.js';
import type { Config, CommandRunner } from './types.js';

const config: Config = { agent: AgentName.Claude, frameworks: [], customCommand: ['my-agent', '--yes'] };
const echo: CommandRunner = async (command, options) => {
  return { ok: true, output: `${command.join(' ')} | ${options.input}` };
};

describe('createAgent', () => {
  it('confines Claude to file edits and passes the prompt on stdin', async () => {
    const result = await createAgent(AgentName.Claude, config, echo)('hi', { cwd: '.', readOnly: false });
    expect(result.output).toBe('claude -p --restricted --permission-prompts none --permission-mode acceptEdits | hi');
  });

  it('gives Claude only read tools for drift', async () => {
    const result = await createAgent(AgentName.Claude, config, echo)('hi', { cwd: '.', readOnly: true });
    expect(result.output).toContain('--tools Read,Glob,Grep');
    expect(result.output).not.toContain('acceptEdits');
  });

  it('sets the Codex sandbox', async () => {
    const result = await createAgent(AgentName.Codex, config, echo)('hi', { cwd: '.', readOnly: true });
    expect(result.output).toBe('codex exec --sandbox read-only - | hi');
  });

  it('runs a custom command', async () => {
    const result = await createAgent(AgentName.Custom, config, echo)('hi', { cwd: '.', readOnly: false });
    expect(result.output).toBe('my-agent --yes | hi');
  });

  it('rejects a custom agent without a command', () => {
    expect(() => createAgent(AgentName.Custom, { ...config, customCommand: undefined }, echo)).toThrow('customCommand');
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./agents.js` cannot be found.

- [ ] **Step 3: Write `src/exec.ts`**

```ts
import { spawn } from 'node:child_process';
import type { CommandRunner } from './types.js';

export const runCommand: CommandRunner = (command, options) => {
  return new Promise((resolve) => {
    const [file, ...args] = command;
    const child = spawn(file, args, { cwd: options.cwd });
    const chunks: Array<Buffer> = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.on('error', (error) => {
      resolve({ ok: false, output: error.message });
    });
    child.on('close', (code) => {
      resolve({ ok: code === 0, output: Buffer.concat(chunks).toString('utf8') });
    });
    child.stdin.end(options.input ?? '');
  });
};
```

- [ ] **Step 4: Write `src/agents.ts`**

```ts
import { AgentName } from './constants.js';
import type { Agent, AgentId, CommandRunner, Config } from './types.js';

const claude = (readOnly: boolean): Array<string> => {
  const access = readOnly ? ['--tools', 'Read,Glob,Grep'] : ['--permission-mode', 'acceptEdits'];
  return ['claude', '-p', '--restricted', '--permission-prompts', 'none', ...access];
};

const codex = (readOnly: boolean): Array<string> => {
  return ['codex', 'exec', '--sandbox', readOnly ? 'read-only' : 'workspace-write', '-'];
};

export const createAgent = (id: AgentId, config: Config, exec: CommandRunner): Agent => {
  const custom = config.customCommand;
  if (id === AgentName.Custom && !custom?.length) {
    throw new Error('The custom agent needs "customCommand" in spa.config.json');
  }
  return (prompt, options) => {
    const command =
      id === AgentName.Claude
        ? claude(options.readOnly)
        : id === AgentName.Codex
          ? codex(options.readOnly)
          : (custom ?? []);
    return exec(command, { cwd: options.cwd, input: prompt });
  };
};
```

- [ ] **Step 5: Write `src/frameworks.ts`**

The `scaffold` command gets the folder name appended and runs in the project's `apps/` folder.

```ts
import { Framework } from './constants.js';
import type { FrameworkDefinition, FrameworkName } from './types.js';

const vite = (template: string, notes: string, verify = [['pnpm', 'run', 'build']]): FrameworkDefinition => {
  return {
    scaffold: ['pnpm', 'create', 'vite@latest', '--template', template, '--no-interactive'],
    install: ['pnpm', 'install', '--ignore-workspace'],
    verify,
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
    scaffold: ['pnpm', 'dlx', '@angular/cli@latest', 'new', '--defaults', '--skip-git', '--skip-install', '--package-manager', 'pnpm'],
    install: ['pnpm', 'install', '--ignore-workspace'],
    verify: [['pnpm', 'run', 'build']],
    notes: 'Use standalone components and signals. Use the Angular router.',
  },
};
```

The agent cannot run commands, so a new dependency it adds to `package.json` is installed by the runner (Task 8) before verification.

- [ ] **Step 6: Check the real command flags**

Run in a new empty scratch folder: `pnpm create vite@latest --template react-ts --no-interactive demo`
Expected: a `demo/` folder and no prompt. Repeat for the Angular command with `demo-ng`. If either prompts or rejects a flag, fix `frameworks.ts`.

Run in a scratch folder: `echo "Create hello.txt containing hi" | claude -p --restricted --permission-prompts none --permission-mode acceptEdits`
Expected: `hello.txt` is created.

Codex is not installed on this machine, so its flags stay unverified; say so in the README (Task 10).

- [ ] **Step 7: Run the tests and the type check**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add packages/spa-from-readmes/src
git commit -m "feat(spa-from-readmes): add agent and framework adapters"
```

---

### Task 8: Runner

**Files:**
- Create: `src/run.ts`
- Test: `src/run.spec.ts`

**Interfaces:**
- Consumes: `planSteps`, `applyStep`, `stepPrompt`, `retryPrompt`, `driftPrompt`, `protectedPath`, `FRAMEWORKS`.
- Produces: `buildApp(options): Promise<void>`, `updateApp(options, allowDirty): Promise<void>`, `driftApp(options): Promise<DriftReport>`.

- [ ] **Step 1: Write the failing test `src/run.spec.ts`**

```ts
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
  const exec: CommandRunner = async (command) => {
    const isVerify = command.join(' ') === 'pnpm run build';
    return { ok: isVerify ? (results.shift() ?? true) : true, output: isVerify ? 'type error' : '' };
  };
  const options: RunOptions = {
    project: { root, specs: [task], notes: {} },
    framework: 'react',
    agent: async (prompt) => {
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
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./run.js` cannot be found.

- [ ] **Step 3: Write `src/run.ts`**

```ts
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
  options.project.specs.forEach((spec) => {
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
    .filter((entry) => !IGNORED.includes(entry.name))
    .map((entry) => {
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
```

- [ ] **Step 4: Run the tests and the type check**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add packages/spa-from-readmes/src/run.ts packages/spa-from-readmes/src/run.spec.ts
git commit -m "feat(spa-from-readmes): build, update and check drift"
```

---

### Task 9: Command line

**Files:**
- Create: `src/cli.ts`
- Test: `src/cli.spec.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: `parseConfig(value): Config`, `main(argv, log): Promise<number>`.

- [ ] **Step 1: Write the failing test `src/cli.spec.ts`**

```ts
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main, parseConfig } from './cli.js';

describe('parseConfig', () => {
  it('defaults to Claude and React', () => {
    expect(parseConfig({})).toEqual({ agent: 'claude', frameworks: ['react'], customCommand: undefined });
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
    expect(await main(['check', '--dir', empty], (line) => lines.push(line))).toBe(1);
    expect(lines).toEqual(['spec/app.md is missing']);
  });

  it('shows usage for an unknown command', async () => {
    const lines: Array<string> = [];
    expect(await main(['dance'], (line) => lines.push(line))).toBe(1);
    expect(lines[0]).toContain('Usage');
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `./cli.js` cannot be found.

- [ ] **Step 3: Write `src/cli.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createAgent } from './agents.js';
import { checkProject } from './check.js';
import { AgentName, Framework } from './constants.js';
import { runCommand } from './exec.js';
import { loadProject } from './load.js';
import { buildApp, driftApp, updateApp } from './run.js';
import type { AgentId, Config, FrameworkName, RunOptions } from './types.js';

const USAGE = 'Usage: spa <check|build|update|drift> [framework] [--dir path] [--agent name] [--allow-dirty]';

const toAgent = (value: unknown): AgentId => {
  const agent = Object.values(AgentName).find((name) => name === value);
  if (!agent) {
    throw new Error(`Unknown agent "${String(value)}"`);
  }
  return agent;
};

const toFramework = (value: unknown): FrameworkName => {
  const framework = Object.values(Framework).find((name) => name === value);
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
    options: { dir: { type: 'string' }, agent: { type: 'string' }, 'allow-dirty': { type: 'boolean' } },
  });
  const [command, target] = positionals;
  if (!['check', 'build', 'update', 'drift'].includes(command)) {
    log(USAGE);
    return 1;
  }
  const root = resolve(values.dir ?? '.');
  const project = loadProject(root);
  const errors = checkProject(project);
  if (errors.length) {
    errors.forEach(log);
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
  return frameworks.reduce<Promise<number>>(async (previous, framework) => {
    const code = await previous;
    const options: RunOptions = { project, framework, agent, exec: runCommand, log };
    if (command === 'build') {
      await buildApp(options);
      return code;
    }
    if (command === 'update') {
      await updateApp(options, values['allow-dirty'] ?? false);
      return code;
    }
    const drift = await driftApp(options);
    log(drift.report);
    if (drift.filesChanged) {
      log(`Warning: the agent changed files in apps/${framework}. Review them with git.`);
      return 1;
    }
    return code;
  }, Promise.resolve(0));
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2), console.log)
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });
}
```

- [ ] **Step 4: Run the tests and the type check**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS.
Run: `pnpm --filter @coeursoft/spa-from-readmes check`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add packages/spa-from-readmes/src/cli.ts packages/spa-from-readmes/src/cli.spec.ts
git commit -m "feat(spa-from-readmes): add the command line"
```

---

### Task 10: Task management example and docs

**Files:**
- Create: everything under `packages/spa-from-readmes/examples/tasks/`
- Create: `packages/spa-from-readmes/README.md`, `docs/manual-tests/spa-from-readmes.md`
- Modify: `docs/manual-tests/README.md` (add a table row)
- Test: `src/example.spec.ts`

**Interfaces:**
- Consumes: `loadProject`, `checkProject`.

- [ ] **Step 1: Write the failing test `src/example.spec.ts`**

```ts
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkProject } from './check.js';
import { SpecType } from './constants.js';
import { loadProject } from './load.js';

const project = loadProject(fileURLToPath(new URL('../examples/tasks', import.meta.url)));

describe('tasks example', () => {
  it('is valid', () => {
    expect(checkProject(project)).toEqual([]);
  });

  it('uses every spec type', () => {
    const types = new Set(project.specs.map((spec) => spec.type));
    expect([...types].sort()).toEqual(Object.values(SpecType).sort());
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: FAIL, `spec/app.md is missing`.

- [ ] **Step 3: Create the config, data and app spec in `examples/tasks/`**

`spa.config.json`:

```json
{
  "agent": "claude",
  "frameworks": ["react", "svelte"]
}
```

`db.json`:

```json
{
  "projects": [
    { "id": "p1", "name": "Home" },
    { "id": "p2", "name": "Work" }
  ],
  "tasks": [
    { "id": "t1", "title": "Fix the fence", "done": false, "project": "p1", "due": "2026-12-12" },
    { "id": "t2", "title": "Send the invoice", "done": false, "project": "p2", "due": "2026-12-09" },
    { "id": "t3", "title": "Book the dentist", "done": true, "project": "p1" }
  ]
}
```

`spec/app.md`:

```markdown
## Purpose
A task manager: tasks grouped into projects.

## Layout
A header with links to Tasks and Projects. Content below, one column on phones.

## Styling
Plain CSS, light theme, no UI library.

## Data
- Base URL: from the VITE_API_URL environment variable, default http://localhost:3001
- JSON requests and responses. No authentication.
- On a failed request, show the error where the action happened and keep the user's input.
```

- [ ] **Step 4: Create the entities and storage**

`spec/entities/project.md`:

```markdown
---
type: entity
name: Project
---

## Fields
- `id`: string, read-only
- `name`: string, required, label "Name"

## Operations
- `list()`: GET /projects, returns list of Project
- `create(values)`: POST /projects, returns Project
- `update(id, changes)`: PATCH /projects/{id}, returns Project
- `delete(id)`: DELETE /projects/{id}
```

`spec/entities/task.md`:

```markdown
---
type: entity
name: Task
uses: [Project]
---

## Fields
- `id`: string, read-only
- `title`: string, required, label "Title"
- `done`: boolean, default false, label "Done"
- `project`: Project, required, stored as the project's key, shown as `name`
- `due`: date, optional, label "Due"

## Operations
- `list()`: GET /tasks, returns list of Task
- `get(id)`: GET /tasks/{id}, returns Task
- `create(values)`: POST /tasks, returns Task
- `update(id, changes)`: PATCH /tasks/{id}, returns Task
- `delete(id)`: DELETE /tasks/{id}
```

`spec/storage/session-storage.md`:

```markdown
---
type: storage
name: sessionCopy
code: ../../custom/session-copy.ts
---

## Behavior
- Keeps copies for the browser tab only.
```

`custom/session-copy.ts` (at `examples/tasks/custom/`, so `code` is relative to the README):

```ts
export const sessionCopy = {
  get: async (key: string): Promise<string | null> => {
    return sessionStorage.getItem(key);
  },
  set: async (key: string, value: string): Promise<void> => {
    sessionStorage.setItem(key, value);
  },
  remove: async (key: string): Promise<void> => {
    sessionStorage.removeItem(key);
  },
  clear: async (): Promise<void> => {
    sessionStorage.clear();
  },
};
```

- [ ] **Step 5: Create the stores and views**

`spec/stores/projects.md`:

```markdown
---
type: store
name: projectsStore
uses: [Project]
---

## State
- `items`: list of Project, starts empty
- `status`: idle, loading, ready or error

## Actions
- `load()`: calls Project.list
- `create(values)`: calls Project.create
- `update(id, changes)`: calls Project.update
- `remove(id)`: calls Project.delete

## Cache
- duration: forever
- storage: sessionCopy
```

`spec/stores/tasks.md`:

```markdown
---
type: store
name: tasksStore
uses: [Task]
---

## State
- `items`: list of Task, starts empty
- `status`: idle, loading, ready or error

## Actions
- `load()`: calls Task.list
- `create(values)`: calls Task.create
- `update(id, changes)`: calls Task.update, shows the change at once and undoes it on failure
- `remove(id)`: calls Task.delete

## Cache
- duration: 600
- storage: indexeddb
```

`spec/views/open-tasks.md`:

```markdown
---
type: view
name: OpenTasks
uses: [tasksStore]
---

## Slice
- where: `done` is false
- sort: `due`, soonest first, tasks without a date last

## Fields
- `id`, `title`, `done`, `project`, `due`: from Task
```

`spec/views/project-summary.md`:

```markdown
---
type: view
name: ProjectSummary
uses: [projectsStore, tasksStore]
---

## Fields
- `id`, `name`: from Project
- `openCount`: number of tasks of the project that are not done
- `nextDue`: earliest `due` of those tasks, optional

## Cache
- duration: 60
```

- [ ] **Step 6: Create the components and pages**

`spec/components/task-list.md`:

```markdown
---
type: component
name: TaskList
pattern: collection
view: OpenTasks
---

## Show
- `title`, `due`, `project.name`

## Behavior
- Each row has a checkbox that marks the task done.
- A row whose `due` is before today is shown in red.
```

`spec/components/task-detail.md`:

```markdown
---
type: component
name: TaskDetail
pattern: detail
store: tasksStore
---
```

`spec/components/task-form.md`:

```markdown
---
type: component
name: TaskForm
pattern: form
store: tasksStore
---

## Fields
- `title`, `project`, `due`, `done`
```

`spec/components/project-list.md`:

```markdown
---
type: component
name: ProjectList
pattern: collection
view: ProjectSummary
---

## Show
- `name`, `openCount`, `nextDue`
```

`spec/components/project-form.md`:

```markdown
---
type: component
name: ProjectForm
pattern: form
store: projectsStore
---
```

`spec/pages/tasks.md`:

```markdown
---
type: page
name: TasksPage
route: /
uses: [TaskList, TaskForm]
---

## Behavior
- Shows the form for a new task above the list.
- Selecting a task opens its page.
```

`spec/pages/task.md`:

```markdown
---
type: page
name: TaskPage
route: /tasks/:id
uses: [TaskDetail, TaskForm]
---

## Behavior
- Shows the task found by `id`, with a button that switches to the form.
- An unknown `id` shows "Task not found".
```

`spec/pages/projects.md`:

```markdown
---
type: page
name: ProjectsPage
route: /projects
uses: [ProjectList, ProjectForm]
---

## Behavior
- Shows the list of projects with a form for adding or renaming one.
```

- [ ] **Step 7: Run the tests**

Run: `pnpm --filter @coeursoft/spa-from-readmes test`
Expected: PASS. If `check` reports a message, fix the README it names.

- [ ] **Step 8: Write the package `README.md`**

````markdown
# spa-from-readmes

Builds and updates Angular, React, Solid and Svelte apps from READMEs, using a coding agent.

## Commands

```bash
pnpm spa check  --dir examples/tasks
pnpm spa build  react --dir examples/tasks
pnpm spa update react --dir examples/tasks
pnpm spa drift  react --dir examples/tasks
```

Without a framework, every framework in `spa.config.json` runs. `--agent claude|codex|custom` overrides the config.
For `custom`, set `"customCommand": ["program", "arg"]`; the prompt arrives on standard input. The tool cannot limit
what a custom agent does. The Codex flags have not been run against a real Codex install.

## Layout

| Path | Holds |
| --- | --- |
| `spec/app.md` | Purpose, layout, styling, shared data settings |
| `spec/entities/` | `## Fields`, `## Operations`; header `key` (default `id`) |
| `spec/storage/` | Custom storage; header `code` for hand-written files |
| `spec/stores/` | `## State`, `## Actions`, `## Cache` |
| `spec/views/` | `## Fields`, `## Params`, `## Slice`, `## Cache` |
| `spec/components/`, `spec/pages/` | `## Behavior`, or header `pattern`: `collection`, `detail`, `form` |
| `spec/frameworks/<name>.md` | Notes for one framework |

`## Cache` takes `duration` (seconds, or `forever`) and `storage` (`none`, `localstorage`, `indexeddb`,
`preferences`, or a custom storage name).

## Example

`examples/tasks` is a task manager. Its backend is `db.json`:

```bash
npx json-server examples/tasks/db.json --port 3001
```

Generated apps under `examples/*/apps/` are not committed.
````

- [ ] **Step 9: Add manual test cases**

`docs/manual-tests/spa-from-readmes.md`:

```markdown
# Manual tests: SPA from READMEs

Covers `packages/spa-from-readmes` with a real agent. Run from that folder, with `json-server` serving
`examples/tasks/db.json` on port 3001.

| ID | Case | Last verified |
| --- | --- | --- |
| S1 | Build creates a working task app | never |
| S2 | Update changes only what the specs changed | never |
| S3 | Drift reports a difference without editing | never |

## S1: Build creates a working task app

1. Run `pnpm spa build react --dir examples/tasks`. Expected: one line per spec and no failure.
2. Run `pnpm dev` in `examples/tasks/apps/react`. Expected: open tasks listed soonest first, without "Book the dentist".
3. Add a task, mark one done, open one, add a project. Expected: each change shows without a reload.

## S2: Update changes only what the specs changed

1. Copy `examples/tasks` outside the repository, make it a git repository, and commit the built app.
2. Change a color by hand in the app and commit.
3. Add `- Shows a count of open tasks above the list.` to `task-list.md` and run `update react`.
   Expected: only `TaskList` runs, the count appears and the hand-edited color remains.

## S3: Drift reports a difference without editing

1. Remove the overdue red color from the code.
2. Run `drift react`. Expected: `TaskList` is reported and no file changes.
```

In `docs/manual-tests/README.md`, add this row to the table:

```markdown
| [spa-from-readmes.md](spa-from-readmes.md) | Building and updating apps from READMEs with a real agent |
```

- [ ] **Step 10: Try one real build**

This runs the agent once per spec (about 20 runs) and uses model credit, so ask before running it.

Run: `pnpm --filter @coeursoft/spa-from-readmes spa build react --dir examples/tasks`
Expected: one line per spec and an app in `examples/tasks/apps/react`. Report what failed, if anything. Leave the manual test dates for the user.

- [ ] **Step 11: Commit**

```bash
git add packages/spa-from-readmes docs/manual-tests
git commit -m "feat(spa-from-readmes): add the task management example and docs"
```
