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
  return steps.map(step => `${step.name}:${step.reason}`);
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

  it('reruns chosen specs that did not change', () => {
    const steps = planSteps(project(entity('- `id`: string')), state, 'react', ['Open']);
    expect(summary(steps)).toEqual(['Open:rerun']);
  });

  it('removes deleted specs last', () => {
    const steps = planSteps({ root: '.', specs: [], notes: {} }, state, 'react');
    expect(steps.map(step => step.reason)).toEqual([Reason.Removed, Reason.Removed, Reason.Removed]);
    expect(steps.map(step => step.name)).toEqual(['Open', 'tasksStore', 'Task']);
  });
});
