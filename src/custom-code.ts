import { basename, extname } from 'node:path';
import { SpecType } from './constants.js';
import { FRAMEWORKS } from './frameworks.js';
import { settings } from './parse.js';
import type { FrameworkName, Project, Spec } from './types.js';

export const codeFile = (spec: Spec, framework: FrameworkName): string | undefined => {
  return spec.meta.code.find(file => extname(file) === FRAMEWORKS[framework].codeExtension);
};

// Where the hand-written file lives in the app.
export const protectedPath = (spec: Spec, framework: FrameworkName): string | undefined => {
  const file = codeFile(spec, framework);
  return file ? `src/custom/${basename(file)}` : undefined;
};

// What these specs ask for that the framework cannot do.
export const unsupported = (project: Project, framework: FrameworkName): Array<string> => {
  const { codeExtension, unavailableStorage } = FRAMEWORKS[framework];
  return project.specs.flatMap(spec => {
    const storage = settings(spec.sections.Cache).storage;
    const noCode =
      spec.type === SpecType.Storage &&
      spec.meta.code.length > 0 &&
      !codeFile(spec, framework) &&
      spec.sections.Behavior === undefined;
    return [
      ...(noCode ? [`${spec.path}: no ${codeExtension} code file and no "Behavior" for ${framework}`] : []),
      ...(storage && unavailableStorage.includes(storage)
        ? [`${spec.path}: storage "${storage}" is not available for ${framework}`]
        : []),
    ];
  });
};
