import { createHash } from 'node:crypto';
import { Reason, SpecType } from './constants.js';
import { codeFile } from './custom-code.js';
import { dependencyNames, orderSpecs } from './graph.js';
import { parseTheme } from './style.js';
import type { AppState, FrameworkName, Project, ReasonName, Spec, SpecRecord, Step } from './types.js';

// A change to one of these reruns whatever uses the spec.
const INTERFACE_SECTIONS = ['Fields', 'Operations', 'Props', 'State', 'Actions', 'Events', 'Params'];

const hash = (value: string): string => {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
};

const interfaceHash = (spec: Spec): string => {
  const sections = INTERFACE_SECTIONS.map(name => spec.sections[name] ?? '');
  return hash(JSON.stringify([spec.meta.key, spec.meta.route, sections]));
};

const allDependencies = (spec: Spec, specs: Array<Spec>): Array<Spec> => {
  const direct = specs.filter(other => dependencyNames(spec, specs).includes(other.name));
  return [...new Set(direct.flatMap(other => [other, ...allDependencies(other, specs)]))];
};

// Saved copies are discarded when this changes.
const cacheVersion = (spec: Spec, specs: Array<Spec>): string => {
  if (spec.type !== SpecType.Store && spec.type !== SpecType.View) {
    return '';
  }
  const fields = allDependencies(spec, specs)
    .filter(other => other.type === SpecType.Entity)
    .map(other => `${other.name}:${other.sections.Fields ?? ''}`)
    .sort();
  return hash(JSON.stringify([spec.type === SpecType.View ? spec.raw : '', fields]));
};

// What the app's setup depends on. Color values are left out, since the theme file is rewritten without the agent.
const themeSetup = (project: Project): string => {
  if (project.style === undefined) {
    return '';
  }
  const { mode, toggle } = parseTheme(project.style);
  return `Theme: default ${mode}, toggle ${toggle}`;
};

const record = (spec: Spec, project: Project, framework: FrameworkName): SpecRecord => {
  const names = dependencyNames(spec, project.specs);
  const deps = project.specs.filter(other => names.includes(other.name));
  const isApp = spec.type === SpecType.App;
  const notes = isApp ? (project.notes[framework] ?? '') : '';
  const theme = isApp ? themeSetup(project) : '';
  const code = spec.code[codeFile(spec, framework) ?? ''] ?? '';
  return {
    type: spec.type,
    raw: [spec.raw, code, notes, theme].filter(Boolean).join('\n'),
    deps: Object.fromEntries(deps.map(other => [other.name, interfaceHash(other)])),
    cacheVersion: cacheVersion(spec, project.specs),
  };
};

const reasonFor = (next: SpecRecord, previous?: SpecRecord): ReasonName | undefined => {
  if (!previous) {
    return Reason.Added;
  }
  if (previous.raw !== next.raw) {
    return Reason.Changed;
  }
  if (JSON.stringify(previous.deps) !== JSON.stringify(next.deps)) {
    return Reason.Dependency;
  }
  return previous.cacheVersion === next.cacheVersion ? undefined : Reason.Cache;
};

export const planSteps = (
  project: Project,
  state: AppState,
  framework: FrameworkName,
  rerun: Array<string> = [],
): Array<Step> => {
  const updates = orderSpecs(project.specs).flatMap((spec): Array<Step> => {
    const previous = state.specs[spec.name];
    const next = record(spec, project, framework);
    const reason = reasonFor(next, previous) ?? (rerun.includes(spec.name) ? Reason.Rerun : undefined);
    return reason ? [{ reason, name: spec.name, type: spec.type, before: previous?.raw, record: next }] : [];
  });
  const names = project.specs.map(spec => spec.name);
  const order = Object.values(SpecType);
  const removals = Object.entries(state.specs)
    .filter(([name]) => !names.includes(name))
    .sort(([, a], [, b]) => order.indexOf(b.type) - order.indexOf(a.type))
    .map(([name, old]): Step => ({ reason: Reason.Removed, name, type: old.type, before: old.raw }));
  return [...updates, ...removals];
};

export const applyStep = (state: AppState, step: Step): AppState => {
  const others = Object.entries(state.specs).filter(([name]) => name !== step.name);
  const added: Array<[string, SpecRecord]> = step.record ? [[step.name, step.record]] : [];
  return { specs: Object.fromEntries([...others, ...added]) };
};
