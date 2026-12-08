import { BuiltInStorage, Pattern, SpecType } from './constants.js';
import { dependencyNames, orderSpecs } from './graph.js';
import { fieldNames, operations, settings } from './parse.js';
import { routeErrors } from './routes.js';
import { parseTheme, styleErrors, tokenReferences } from './style.js';
import type { Project, Spec } from './types.js';

const requiredSections = (spec: Spec): Array<string> => {
  if (spec.type === SpecType.Entity) {
    return ['Fields', 'Operations'];
  }
  if (spec.type === SpecType.Store) {
    return ['State', 'Actions'];
  }
  if (spec.type === SpecType.View) {
    return ['Fields'];
  }
  if (spec.type === SpecType.Storage) {
    return spec.meta.code.length ? [] : ['Behavior'];
  }
  if (spec.type === SpecType.Component || spec.type === SpecType.Page) {
    return spec.meta.pattern ? [] : ['Behavior'];
  }
  return [];
};

const headerErrors = (spec: Spec): Array<string> => {
  if (spec.type === SpecType.App) {
    return [];
  }
  return [
    ...(spec.name ? [] : ['missing "name"']),
    ...(spec.declaredType === spec.type ? [] : [`"type" must be "${spec.type}"`]),
    ...(spec.type === SpecType.Page && !spec.meta.route ? ['a page needs a "route"'] : []),
    ...spec.meta.code.filter(file => spec.code[file] === undefined).map(file => `code file "${file}" does not exist`),
  ];
};

const patternErrors = (spec: Spec): Array<string> => {
  const { pattern, store, view } = spec.meta;
  if (!pattern) {
    return [];
  }
  if (!Object.values(Pattern).some(value => value === pattern)) {
    return [`unknown pattern "${pattern}"`];
  }
  if (pattern === Pattern.Form) {
    return store ? [] : ['a form needs a "store"'];
  }
  return store || view ? [] : [`a ${pattern} needs a "store" or a "view"`];
};

const keyErrors = (spec: Spec): Array<string> => {
  if (spec.type !== SpecType.Entity && spec.type !== SpecType.View) {
    return [];
  }
  const fields = fieldNames(spec.sections.Fields);
  const missing = spec.meta.key.filter(key => !fields.includes(key)).map(key => `key "${key}" is not a field`);
  const unaccepted = operations(spec.sections.Operations)
    .filter(operation => ['get', 'update', 'delete'].includes(operation.name))
    .flatMap(operation =>
      spec.meta.key
        .filter(key => !operation.params.includes(key))
        .map(key => `operation "${operation.name}" must accept "${key}"`),
    );
  return [...missing, ...unaccepted];
};

const cacheErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const { duration, storage } = settings(spec.sections.Cache);
  const badDuration = duration !== undefined && !/^(\d+|forever)$/.test(duration);
  const knownStorage = [
    ...Object.values(BuiltInStorage),
    ...specs.filter(other => other.type === SpecType.Storage).map(other => other.name),
  ];
  return [
    ...(badDuration ? ['duration must be a whole number of seconds or "forever"'] : []),
    ...(storage && !knownStorage.some(name => name === storage) ? [`unknown storage "${storage}"`] : []),
  ];
};

const referenceErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const names = specs.map(other => other.name);
  const storage = settings(spec.sections.Cache).storage;
  // Unknown storage is reported by cacheErrors.
  return dependencyNames(spec, specs)
    .filter(name => name !== storage && !names.includes(name))
    .map(name => `unknown reference "${name}"`);
};

const memberErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const body = Object.values(spec.sections).join('\n');
  return specs
    .filter(other => other.type === SpecType.Entity)
    .flatMap(entity => {
      const known = [
        ...fieldNames(entity.sections.Fields),
        ...operations(entity.sections.Operations).map(operation => operation.name),
      ];
      return [...body.matchAll(new RegExp(`\\b${entity.name}\\.(\\w+)`, 'g'))]
        .map(match => match[1])
        .filter(member => !known.includes(member))
        .map(member => `${entity.name} has no field or operation "${member}"`);
    });
};

const tokenErrors = (spec: Spec, style?: string): Array<string> => {
  const known = style ? parseTheme(style).colors.map(color => color.name) : [];
  return [...new Set(tokenReferences(spec.raw))]
    .filter(token => !known.includes(token))
    .map(token => `unknown color token "$${token}"`);
};

const cycleErrors = (specs: Array<Spec>): Array<string> => {
  try {
    orderSpecs(specs);
    return [];
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
};

export const checkProject = (project: Project): Array<string> => {
  const { specs } = project;
  const names = specs.map(spec => spec.name);
  const duplicates = [...new Set(names.filter((name, index) => name && names.indexOf(name) !== index))];
  const perSpec = specs.flatMap(spec =>
    [
      ...headerErrors(spec),
      ...requiredSections(spec)
        .filter(section => spec.sections[section] === undefined)
        .map(section => `missing section "${section}"`),
      ...patternErrors(spec),
      ...keyErrors(spec),
      ...referenceErrors(spec, specs),
      ...cacheErrors(spec, specs),
      ...memberErrors(spec, specs),
      ...tokenErrors(spec, project.style),
      ...routeErrors(spec, specs),
    ].map(error => `${spec.path}: ${error}`),
  );
  return [
    ...(specs.some(spec => spec.type === SpecType.App) ? [] : ['spec/app.md is missing']),
    ...duplicates.map(name => `duplicate name "${name}"`),
    ...(project.style === undefined ? [] : styleErrors(project.style)),
    ...perSpec,
    ...cycleErrors(specs),
  ];
};
