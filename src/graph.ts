import { BuiltInStorage, Pattern, SpecType } from './constants.js';
import { settings } from './parse.js';
import type { Spec } from './types.js';

const isBuiltIn = (name: string): boolean => {
  return Object.values(BuiltInStorage).some(value => value === name);
};

const relationStores = (spec: Spec, specs: Array<Spec>): Array<string> => {
  if (spec.meta.pattern !== Pattern.Form) {
    return [];
  }
  const store = specs.find(other => other.name === spec.meta.store);
  const entities = specs.filter(other => store?.meta.uses.includes(other.name) && other.type === SpecType.Entity);
  const related = entities.flatMap(entity => entity.meta.uses);
  return specs
    .filter(other => other.type === SpecType.Store && other.meta.uses.some(name => related.includes(name)))
    .map(other => other.name);
};

export const dependencyNames = (spec: Spec, specs: Array<Spec>): Array<string> => {
  const storage = settings(spec.sections.Cache).storage;
  const names = [
    ...spec.meta.uses,
    ...(spec.meta.store ? [spec.meta.store] : []),
    ...(spec.meta.view ? [spec.meta.view] : []),
    ...(storage && !isBuiltIn(storage) ? [storage] : []),
    ...relationStores(spec, specs),
  ];
  return [...new Set(names)].filter(name => name !== spec.name);
};

const rank = (spec: Spec): number => {
  return Object.values(SpecType).indexOf(spec.type);
};

export const orderSpecs = (specs: Array<Spec>): Array<Spec> => {
  const sorted = [...specs].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const visit = (done: Array<Spec>, spec: Spec, trail: Array<string>): Array<Spec> => {
    if (trail.includes(spec.name)) {
      throw new Error(`Circular uses: ${[...trail, spec.name].join(' -> ')}`);
    }
    if (done.includes(spec)) {
      return done;
    }
    const names = dependencyNames(spec, specs);
    const after = sorted
      .filter(other => names.includes(other.name))
      .reduce((acc, other) => visit(acc, other, [...trail, spec.name]), done);
    return [...after, spec];
  };
  return sorted.reduce<Array<Spec>>((done, spec) => visit(done, spec, []), []);
};
