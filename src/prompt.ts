import { basename } from 'node:path';
import { Reason, SpecType } from './constants.js';
import { FRAMEWORKS } from './frameworks.js';
import { dependencyNames } from './graph.js';
import { parseTheme } from './style.js';
import type { FrameworkName, Project, Spec, SpecTypeName, Step } from './types.js';

const CACHE_RULES = `Cache section: "duration" is in seconds. 0 or absent means refetch every time, a positive number means reuse
until that old, "forever" means fetch once and refetch only on refresh. "storage" is none (default, memory only),
localstorage, indexeddb, preferences (@capacitor/preferences) or a custom storage by name. Save the cache version with
every saved copy and discard copies saved under another version. Cache each set of parameters separately.`;

const PATTERN_RULES = `Patterns. collection: list every item of the store or view, with loading, empty and error states, and
create, edit and delete actions only for operations the entity has. detail: show one item found by its key. form: one
component for create and update, with validation from the entity's field details, save errors shown, key fields
read-only when editing, read-only fields left out when creating, and relations as pickers filled from their stores.
Without a Show or Fields section, include every field except id. A collection or detail accepts what its page loaded
as an optional prop (items or item, with its status) and reads its store or view itself only when that is not passed.`;

const LOAD_RULES = `Load section: "name: Source, with x from :y" loads Source on entry and passes it the path param y
(":y") or the query param y ("?y") as x. Query params are optional: without one, a view gets no value for x and a
single item is not loaded. A store finds one item by its entity's key, calling get if the entity has it and loading the
list otherwise. Load again when a param changes, ignore late responses for earlier values, and show loading, not found
and error states. Pass what you load to components as props; components do not read the route.`;

const RULES: Record<SpecTypeName, string> = {
  app: 'Set up what the whole app shares: layout, routing, styling, and the API client from the Data section. Read secrets from environment variables.',
  entity: 'Create the entity type and one function per operation. The key identifies an item.',
  storage: `Every storage offers asynchronous get, set, remove and clear. If the header has "code", that file is
already in src/custom/: leave it as it is. Otherwise write the storage from the Behavior section, in src/storage/.`,
  store: `Create the store with its State and Actions. Find, replace and remove items by key. A write marks every view
that depends on the store as out of date. ${CACHE_RULES}`,
  view: `Create read-only derived data from the stores and views it uses, applying Slice and Params. It is loading until
all of them are ready and failed if one fails. A write through any underlying store marks it out of date; recompute at
once if it is on screen. ${CACHE_RULES}`,
  component: `Create the component with its Props, State, Events and Behavior. ${PATTERN_RULES}`,
  page: `Create the page and register its route. ${LOAD_RULES} ${PATTERN_RULES}`,
};

export const protectedPath = (spec: Spec): string | undefined => {
  return spec.meta.code ? `src/custom/${basename(spec.meta.code)}` : undefined;
};

const styleRules = (project: Project, type: SpecTypeName, themePath: string): string => {
  if (project.style === undefined) {
    return '';
  }
  const { colors, toggle } = parseTheme(project.style);
  const rules = `Style: ${themePath} is generated; never edit it. Use its variables and no literal colors:
${colors.map(color => `var(--color-${color.name})`).join(', ')}, var(--font-family), var(--font-size),
var(--space-unit) and var(--radius). In a spec, "$name" means var(--color-name).`;
  if (type !== SpecType.App) {
    return rules;
  }
  const control =
    toggle === 'yes'
      ? ' Add a light and dark switch to the header that sets data-theme="light" or "dark" on <html> and is remembered in localStorage.'
      : '';
  return `${rules} Import ${themePath} once for the whole app and set the page background, text color and font from it.${control}`;
};

const block = (title: string, body: string): string => {
  return `<${title}>\n${body}\n</${title}>`;
};

export const stepPrompt = (step: Step, project: Project, framework: FrameworkName, frameworkNotes: string): string => {
  const spec = project.specs.find(item => item.name === step.name);
  const app = project.specs.find(item => item.type === SpecType.App);
  const names = spec ? dependencyNames(spec, project.specs) : [];
  const dependencies = project.specs.filter(item => names.includes(item.name));
  const custom = project.specs.flatMap(item => protectedPath(item) ?? []);
  const task =
    step.reason === Reason.Removed
      ? `The ${step.type} "${step.name}" was removed from the specs. Delete its code and every use of it.`
      : step.before === undefined
        ? `Implement the ${step.type} "${step.name}".`
        : step.reason === Reason.Rerun
          ? `The spec of the ${step.type} "${step.name}" has not changed. Bring its existing code in line with the spec and the rules below, such as the style rules. Keep hand edits that they do not contradict.`
          : `Update the existing code for the ${step.type} "${step.name}" (${step.reason}). Keep hand edits that the specs do not contradict.`;
  return [
    `You are working in an existing ${framework} ${FRAMEWORKS[framework].language} app in the current directory. ${task}`,
    'Change only what this task needs. Do not run commands.',
    ...custom.map(path => `Never edit ${path}: its author maintains it.`),
    frameworkNotes,
    project.notes[framework] ?? '',
    RULES[step.type],
    styleRules(project, step.type, FRAMEWORKS[framework].themePath),
    app && app.name !== step.name ? block('app', app.raw) : '',
    step.before === undefined || step.reason === Reason.Rerun ? '' : block('previous-spec', step.before),
    step.record ? block('spec', step.record.raw) : '',
    ...dependencies.map(item => block('used-spec', item.raw)),
    step.record?.cacheVersion ? `Cache version: ${step.record.cacheVersion}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
};

export const retryPrompt = (prompt: string, errors: string): string => {
  return `${prompt}\n\nYour previous attempt failed verification. Fix these errors:\n\n${block('errors', errors)}`;
};

export const reviewPrompt = (project: Project, framework: FrameworkName, rules: string, fix: boolean): string => {
  const task = fix
    ? 'Fix the performance problems you find without changing behavior. Do not run commands.'
    : 'Do not edit any file. List each problem as: file and line, what happens, how to fix it. If there are none, say "No problems found".';
  return [
    `Review the ${framework} app in the current directory for memory leaks, excess rendering, CPU use and other performance problems. ${task}`,
    ...project.specs
      .flatMap(spec => protectedPath(spec) ?? [])
      .map(path => `Never edit ${path}: its author maintains it.`),
    rules,
  ].join('\n\n');
};

export const driftPrompt = (project: Project): string => {
  return [
    'Compare the code in the current directory with these specs. Do not edit any file.',
    'List each disagreement as: spec name, what the spec says, what the code does. If there are none, say "No drift".',
    ...project.specs.map(spec => block('spec', spec.raw)),
  ].join('\n\n');
};
