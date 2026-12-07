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

  it('requires a store for a form', () => {
    const form = make(SpecType.Component, 'name: F\npattern: form', '');
    expect(check(form)).toEqual(['component.md: a form needs a "store"']);
  });
});
