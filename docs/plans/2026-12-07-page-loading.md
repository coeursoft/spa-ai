# Page Loading Implementation Plan

> **For agentic workers:** use superpowers:executing-plans to implement this plan task by task.

**Goal:** A page states what its route params load, and `check` and the build prompts enforce it.

**Architecture:** A `## Load` section on pages, parsed in `parse.ts`, validated in a new `routes.ts`, and explained to
the agent in `prompt.ts`. No change to planning: `Load` is part of the page's own text, so editing it reruns that page.

**Tech Stack:** TypeScript ESM, vitest.

**Decisions**

- Line format: ``- `name`: Source`` or ``- `name`: Source, with x from :y, z from ?w``.
- `:y` is a path param, `?w` a query param. Query params are optional.
- `Source` is a store or view listed in the page's `uses`.
- Params of a store are its entity's key; params of a view are listed in its `## Params`.
- A store without params loads its whole list.
- Pages pass what they load to components as props.

Work on branch `feat/page-loading`, never on `main`. Commit and push after each task.

---

### Task 1: Read `## Load`

**Files:** `src/types.ts`, `src/parse.ts`, `src/parse.spec.ts`

- [ ] **Step 1: Failing tests.** Add `listItems, parseLoad` to the import from `./parse.js` in `src/parse.spec.ts`, then:

```ts
describe('parseLoad', () => {
  it('reads a source without params', () => {
    expect(parseLoad('- `tasks`: tasksStore')).toEqual({ name: 'tasks', source: 'tasksStore', params: [] });
  });

  it('reads path and query params', () => {
    expect(parseLoad('- `summary`: Summary, with id from :projectId, since from ?from')).toEqual({
      name: 'summary',
      source: 'Summary',
      params: [
        { name: 'id', param: 'projectId', query: false },
        { name: 'since', param: 'from', query: true },
      ],
    });
  });

  it('rejects a line it cannot read', () => {
    expect(parseLoad('- `task`: tasksStore, with id from id')).toBeUndefined();
    expect(parseLoad('- load the task')).toBeUndefined();
  });

  it('lists the items of a section', () => {
    expect(listItems('text\n- a\n- b')).toEqual(['- a', '- b']);
  });
});
```

- [ ] **Step 2:** `pnpm test src/parse.spec.ts`. Expected: FAIL, `parseLoad` is not a function.

- [ ] **Step 3: Types.** Add to `src/types.ts`:

```ts
export interface LoadParam {
  // What the source receives.
  name: string;
  // Name of the route or query param.
  param: string;
  query: boolean;
}

export interface Load {
  name: string;
  source: string;
  params: Array<LoadParam>;
}
```

- [ ] **Step 4: Parser.** In `src/parse.ts`, change the type import and rename `items` to an exported `listItems`
  (update its three callers: `fieldNames`, `operations`, `settings`):

```ts
import type { Load, LoadParam, Operation, Spec, SpecTypeName } from './types.js';

export const listItems = (section = ''): Array<string> => {
  return section.split('\n').filter(line => line.startsWith('- '));
};
```

Append:

```ts
const LOAD_LINE = /^- `(\w+)`:\s*(\w+)(?:,\s*with\s+(.+))?$/;
const LOAD_PARAM = /^(\w+) from ([:?])(\w+)$/;

const parseLoadParam = (value: string): LoadParam | undefined => {
  const match = value.trim().match(LOAD_PARAM);
  return match ? { name: match[1], param: match[3], query: match[2] === '?' } : undefined;
};

export const parseLoad = (line: string): Load | undefined => {
  const match = line.trim().match(LOAD_LINE);
  if (!match) {
    return undefined;
  }
  const parts = match[3] ? match[3].split(',') : [];
  const params = parts.flatMap(part => parseLoadParam(part) ?? []);
  return params.length === parts.length ? { name: match[1], source: match[2], params } : undefined;
};
```

- [ ] **Step 5:** `pnpm test` and `pnpm check`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: read what a page loads`.

### Task 2: Check routes and loads

**Files:** create `src/routes.ts`; modify `src/check.ts`, `src/check.spec.ts`

- [ ] **Step 1: Failing tests.** Add inside `describe('checkProject')` in `src/check.spec.ts`:

```ts
  const store = make(SpecType.Store, 'name: tasksStore\nuses: [Task]', '## State\n## Actions\n');
  const view = make(SpecType.View, 'name: Open', '## Fields\n## Params\n- `project`: optional');
  const page = (route: string, body: string, uses = 'tasksStore, Open', name = 'P') => {
    return make(SpecType.Page, `name: ${name}\nroute: ${route}\nuses: [${uses}]`, `## Behavior\n${body}`);
  };
  const loading = (route: string, line: string, uses?: string) => {
    return check(task, store, view, page(route, `Shows it.\n## Load\n${line}`, uses));
  };

  it('accepts a page that loads by path and query params', () => {
    const lines = '- `task`: tasksStore, with id from :id\n- `open`: Open, with project from ?project';
    expect(loading('/tasks/:id', lines)).toEqual([]);
  });

  it('reports a Load line it cannot read', () => {
    expect(loading('/', '- the task')).toEqual(['page.md: cannot read Load line "- the task"']);
  });

  it('reports a param the route lacks and one nothing uses', () => {
    expect(loading('/tasks/:taskId', '- `task`: tasksStore, with id from :id')).toEqual([
      'page.md: route has no ":id"',
      'page.md: ":taskId" is neither loaded nor mentioned',
    ]);
  });

  it('accepts a param that is only mentioned', () => {
    expect(check(task, store, view, page('/tasks/:id', 'Shows `id`.'))).toEqual([]);
  });

  it('reports a source that is unknown or not in uses', () => {
    expect(loading('/', '- `x`: Task')).toEqual(['page.md: "Task" is not a store or a view']);
    expect(loading('/', '- `x`: tasksStore', 'Open')).toEqual(['page.md: add "tasksStore" to "uses"']);
  });

  it('reports params a source does not take', () => {
    expect(loading('/:slug', '- `task`: tasksStore, with slug from :slug')).toEqual([
      'page.md: "slug" is not a key of tasksStore',
      'page.md: tasksStore needs "id"',
    ]);
    expect(loading('/', '- `open`: Open, with owner from ?owner')).toEqual(['page.md: Open has no param "owner"']);
  });

  it('reports two pages with the same route', () => {
    const first = page('/t/:id', 'Shows `id`.', '', 'A');
    const second = page('/t/:slug', 'Shows `slug`.', '', 'B');
    expect(check(first, second)).toEqual(['page.md: same route as A']);
  });

  it('allows Load only on a page', () => {
    const component = make(SpecType.Component, 'name: C', '## Behavior\n## Load\n- `x`: tasksStore');
    expect(check(task, store, component)).toEqual(['component.md: only a page can have "Load"']);
  });
```

- [ ] **Step 2:** `pnpm test src/check.spec.ts`. Expected: the new error cases FAIL.

- [ ] **Step 3:** Create `src/routes.ts`:

```ts
import { SpecType } from './constants.js';
import { fieldNames, listItems, parseLoad } from './parse.js';
import type { Load, Spec } from './types.js';

const pathParams = (route: string): Array<string> => {
  return [...route.matchAll(/:(\w+)/g)].map(match => match[1]);
};

// Routes that differ only in param names match the same addresses.
const shape = (route: string): string => {
  return route.replace(/:\w+/g, ':');
};

const sourceErrors = (load: Load, page: Spec, specs: Array<Spec>): Array<string> => {
  const source = specs.find(other => other.name === load.source);
  if (!source || (source.type !== SpecType.Store && source.type !== SpecType.View)) {
    return [`"${load.source}" is not a store or a view`];
  }
  if (!page.meta.uses.includes(source.name)) {
    return [`add "${source.name}" to "uses"`];
  }
  const names = load.params.map(param => param.name);
  if (source.type === SpecType.View) {
    const accepted = fieldNames(source.sections.Params);
    return names.filter(name => !accepted.includes(name)).map(name => `${source.name} has no param "${name}"`);
  }
  if (!names.length) {
    return [];
  }
  const entity = specs.find(other => other.type === SpecType.Entity && source.meta.uses.includes(other.name));
  const keys = entity?.meta.key ?? [];
  return [
    ...names.filter(name => !keys.includes(name)).map(name => `"${name}" is not a key of ${source.name}`),
    ...keys.filter(key => !names.includes(key)).map(key => `${source.name} needs "${key}"`),
  ];
};

const duplicateRoute = (page: Spec, specs: Array<Spec>): Array<string> => {
  const { route } = page.meta;
  const earlier = specs
    .slice(0, specs.indexOf(page))
    .find(other => other.type === SpecType.Page && route && shape(other.meta.route ?? '') === shape(route));
  return earlier ? [`same route as ${earlier.name}`] : [];
};

export const routeErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  if (spec.type !== SpecType.Page) {
    return spec.sections.Load === undefined ? [] : ['only a page can have "Load"'];
  }
  const inPath = pathParams(spec.meta.route ?? '');
  const lines = listItems(spec.sections.Load);
  const loads = lines.flatMap(line => parseLoad(line) ?? []);
  const fromPath = loads.flatMap(load => load.params).filter(param => !param.query);
  const prose = Object.entries(spec.sections)
    .filter(([title]) => title !== 'Load')
    .map(([, body]) => body)
    .join('\n');
  return [
    ...lines.filter(line => !parseLoad(line)).map(line => `cannot read Load line "${line}"`),
    ...fromPath.filter(param => !inPath.includes(param.param)).map(param => `route has no ":${param.param}"`),
    ...inPath
      .filter(name => !fromPath.some(param => param.param === name))
      .filter(name => !prose.includes(`\`${name}\``) && !prose.includes(`:${name}`))
      .map(name => `":${name}" is neither loaded nor mentioned`),
    ...loads.flatMap(load => sourceErrors(load, spec, specs)),
    ...duplicateRoute(spec, specs),
  ];
};
```

- [ ] **Step 4:** In `src/check.ts` add `import { routeErrors } from './routes.js';` and, after
  `...tokenErrors(spec, project.style),`:

```ts
      ...routeErrors(spec, specs),
```

- [ ] **Step 5:** `pnpm test` and `pnpm check`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: check page routes and what they load`.

### Task 3: Tell the agent how to load

**Files:** `src/prompt.ts`, `src/prompt.spec.ts`

- [ ] **Step 1: Failing test.** Add inside `describe('stepPrompt')`:

```ts
  it('explains Load to a page step', () => {
    const step = { ...steps[0], type: 'page' as const };
    expect(stepPrompt(step, project, 'react', '')).toContain('ignore late responses');
  });
```

(`as const` here narrows a literal, as the existing test in this file does.)

- [ ] **Step 2:** `pnpm test src/prompt.spec.ts`. Expected: FAIL.

- [ ] **Step 3:** In `src/prompt.ts`, replace the last line of `PATTERN_RULES`
  (``Without a Show or Fields section, include every field except id.`;``) with:

```ts
Without a Show or Fields section, include every field except id. A collection or detail accepts what its page loaded
as an optional prop (items or item, with its status) and reads its store or view itself only when that is not passed.`;

const LOAD_RULES = `Load section: "name: Source, with x from :y" loads Source on entry and passes it the path param y
(":y") or the query param y ("?y") as x. Query params are optional: without one, a view gets no value for x and a
single item is not loaded. A store finds one item by its entity's key, calling get if the entity has it and loading the
list otherwise. Load again when a param changes, ignore late responses for earlier values, and show loading, not found
and error states. Pass what you load to components as props; components do not read the route.`;
```

and the `page` rule with:

```ts
  page: `Create the page and register its route. ${LOAD_RULES} ${PATTERN_RULES}`,
```

- [ ] **Step 4:** `pnpm test` and `pnpm check`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: describe page loading to the agent`.

### Task 4: Example, docs and manual test

**Files:** `examples/tasks/spec/pages/task.md`, `examples/tasks/spec/pages/tasks.md`,
`examples/tasks/spec/views/open-tasks.md`, `README.md`, `docs/manual-tests.md`

- [ ] **Step 1:** In `pages/task.md` set `uses: [TaskDetail, TaskForm, tasksStore]` and add above `## Behavior`:

```markdown
## Load
- `task`: tasksStore, with id from :id
```

- [ ] **Step 2:** In `pages/tasks.md` set `uses: [TaskList, TaskForm, OpenTasks]` and add above `## Behavior`:

```markdown
## Load
- `open`: OpenTasks, with project from ?project
```

- [ ] **Step 3:** Append to `views/open-tasks.md`:

```markdown

## Params
- `project`: optional project id; when given, only that project's tasks
```

- [ ] **Step 4:** In `README.md` replace the `spec/components/` row with:

```markdown
| `spec/components/`, `spec/pages/` | `## Behavior`, or header `pattern`: `collection`, `detail`, `form` |
| `spec/pages/` | Header `route`; optional `## Load` |
```

and add before `## Example`:

````markdown
## Loading a page's data

```markdown
## Load
- `task`: tasksStore, with id from :id
- `open`: OpenTasks, with project from ?project
```

`:id` comes from the route's path and `?project` from the query string, which is optional. The source is a store or
view listed in `uses`. A store takes its entity's key; a view takes the names in its `## Params`.
````

- [ ] **Step 5:** In `docs/manual-tests.md` add the row `| S6 | Route params load a page's data | never |` and:

```markdown

## S6: Route params load a page's data

1. In the app built in S1, open `/tasks/<id of a task>` directly and reload. Expected: that task shows.
2. Open `/tasks/nope`. Expected: "Task not found".
3. Open `/?project=<id of a project>`. Expected: only that project's open tasks. Remove the query. Expected: all.
4. Go from one task to another with the browser's back and forward. Expected: the shown task follows the address.
```

- [ ] **Step 6:** `pnpm spa check --dir examples/tasks`. Expected: no errors.
- [ ] **Step 7:** Commit `docs: show page loading in the example`.

### After the tasks

An app built before this change picks up the new pages with `update`. Its `TaskList` and `TaskDetail` need the new
props rule too: `pnpm spa update react --dir examples/tasks --only TaskList,TaskDetail`.
