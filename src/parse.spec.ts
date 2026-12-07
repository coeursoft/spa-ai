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
