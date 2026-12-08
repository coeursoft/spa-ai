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
