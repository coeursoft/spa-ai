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
    const entity = make(
      SpecType.Entity,
      'name: A\nkey: slug',
      '## Fields\n- `id`: string\n## Operations\n- `get(id)`: x',
    );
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

  it('reports a color token the style guide does not have', () => {
    const view = make(SpecType.View, 'name: v', '## Fields\nShown in `$danger`.');
    expect(check(view)).toContain('view.md: unknown color token "$danger"');
  });

  it('requires a store for a form', () => {
    const form = make(SpecType.Component, 'name: F\npattern: form', '');
    expect(check(form)).toEqual(['component.md: a form needs a "store"']);
  });

  const store = make(SpecType.Store, 'name: tasksStore\nuses: [Task]', '## State\n## Actions\n');
  const view = make(SpecType.View, 'name: Open', '## Fields\n- `id`: string\n## Params\n- `project`: optional');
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
});
