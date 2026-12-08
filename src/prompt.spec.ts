import { describe, expect, it } from 'vitest';
import { SpecType } from './constants.js';
import { parseSpec } from './parse.js';
import { planSteps } from './plan.js';
import { stepPrompt } from './prompt.js';

const task = parseSpec(SpecType.Entity, 't.md', '---\nname: Task\n---\n## Fields\n- `id`: string');
const store = parseSpec(SpecType.Store, 's.md', '---\nname: tasksStore\nuses: [Task]\n---\n## State\n');
const secure = parseSpec(SpecType.Storage, 'x.md', '---\nname: secure\ncode: ../custom/secure.ts\n---\n', {
  '../custom/secure.ts': 'code',
});
const project = { root: '.', specs: [task, store, secure], notes: {} };
const steps = planSteps(project, { specs: {} }, 'react');
const prompt = (name: string) => {
  const step = steps.find(item => item.name === name);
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

  it('names the language of the app', () => {
    expect(prompt('tasksStore')).toContain('existing react TypeScript app');
  });

  it('protects hand-written storage code', () => {
    expect(prompt('secure')).toContain('Never edit src/custom/secure.ts');
  });

  it('asks to bring unchanged code in line on a rerun', () => {
    const text = stepPrompt({ ...steps[0], reason: 'rerun', before: 'same' }, project, 'react', '');
    expect(text).toContain('has not changed');
    expect(text).not.toContain('<previous-spec>');
  });

  it('shows the previous text for a change', () => {
    const step = { ...steps[0], reason: 'changed' as const, before: 'old text' };
    expect(stepPrompt(step, project, 'react', '')).toContain('old text');
  });

  it('explains Load to a page step', () => {
    const step = { ...steps[0], type: 'page' as const };
    expect(stepPrompt(step, project, 'react', '')).toContain('ignore late responses');
  });
});
