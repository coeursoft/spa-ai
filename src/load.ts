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
  const code = spec.meta.code.flatMap((file): Array<[string, string]> => {
    const contents = readOptional(resolve(dirname(path), file));
    return contents === undefined ? [] : [[file, contents]];
  });
  return { ...spec, code: Object.fromEntries(code) };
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
      .filter(file => file.endsWith('.md'))
      .sort()
      .map(file => readSpec(root, type, join(directory, file)));
  });
  const notes = Object.fromEntries(
    Object.values(Framework).flatMap(framework => {
      const note = readOptional(join(specRoot, 'frameworks', `${framework}.md`));
      return note ? [[framework, note]] : [];
    }),
  );
  return { root, specs: [...app, ...others], notes, style: readOptional(join(specRoot, 'style.md')) };
};
