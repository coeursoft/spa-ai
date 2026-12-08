import { SpecType } from './constants.js';
import { fieldNames, listItems, parseLoad } from './parse.js';
import type { Load, Spec } from './types.js';

const pathParams = (route: string): Array<string> => {
  return [...route.matchAll(/:(\w+)/g)].map(match => match[1]);
};

// Routes that differ only in param names match the same addresses.
const shape = (route: string): string => {
  return route.replace(/:\w+/g, ':');
};

const sourceErrors = (load: Load, page: Spec, specs: Array<Spec>): Array<string> => {
  const source = specs.find(other => other.name === load.source);
  if (!source || (source.type !== SpecType.Store && source.type !== SpecType.View)) {
    return [`"${load.source}" is not a store or a view`];
  }
  if (!page.meta.uses.includes(source.name)) {
    return [`add "${source.name}" to "uses"`];
  }
  const names = load.params.map(param => param.name);
  if (source.type === SpecType.View) {
    const accepted = fieldNames(source.sections.Params);
    return names.filter(name => !accepted.includes(name)).map(name => `${source.name} has no param "${name}"`);
  }
  if (!names.length) {
    return [];
  }
  const entity = specs.find(other => other.type === SpecType.Entity && source.meta.uses.includes(other.name));
  const keys = entity?.meta.key ?? [];
  return [
    ...names.filter(name => !keys.includes(name)).map(name => `"${name}" is not a key of ${source.name}`),
    ...keys.filter(key => !names.includes(key)).map(key => `${source.name} needs "${key}"`),
  ];
};

const duplicateRoute = (page: Spec, specs: Array<Spec>): Array<string> => {
  const { route } = page.meta;
  const earlier = specs
    .slice(0, specs.indexOf(page))
    .find(other => other.type === SpecType.Page && route && shape(other.meta.route ?? '') === shape(route));
  return earlier ? [`same route as ${earlier.name}`] : [];
};

export const routeErrors = (spec: Spec, specs: Array<Spec>): Array<string> => {
  if (spec.type !== SpecType.Page) {
    return spec.sections.Load === undefined ? [] : ['only a page can have "Load"'];
  }
  const inPath = pathParams(spec.meta.route ?? '');
  const lines = listItems(spec.sections.Load);
  const loads = lines.flatMap(line => parseLoad(line) ?? []);
  const fromPath = loads.flatMap(load => load.params).filter(param => !param.query);
  const prose = Object.entries(spec.sections)
    .filter(([title]) => title !== 'Load')
    .map(([, body]) => body)
    .join('\n');
  return [
    ...lines.filter(line => !parseLoad(line)).map(line => `cannot read Load line "${line}"`),
    ...fromPath.filter(param => !inPath.includes(param.param)).map(param => `route has no ":${param.param}"`),
    ...inPath
      .filter(name => !fromPath.some(param => param.param === name))
      .filter(name => !prose.includes(`\`${name}\``) && !prose.includes(`:${name}`))
      .map(name => `":${name}" is neither loaded nor mentioned`),
    ...loads.flatMap(load => sourceErrors(load, spec, specs)),
    ...duplicateRoute(spec, specs),
  ];
};
