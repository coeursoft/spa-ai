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
    const types = new Set(project.specs.map(spec => spec.type));
    expect([...types].sort()).toEqual(Object.values(SpecType).sort());
  });
});
