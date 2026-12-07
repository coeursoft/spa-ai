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
    expect(orderSpecs(specs).map(spec => spec.name)).toEqual([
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
