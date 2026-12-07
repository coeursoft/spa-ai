import { basename } from 'node:path';
import { Reason, SpecType } from './constants.js';
import { dependencyNames } from './graph.js';
import type { FrameworkName, Project, Spec, SpecTypeName, Step } from './types.js';

const CACHE_RULES = `Cache section: "duration" is in seconds. 0 or absent means refetch every time, a positive number means reuse
until that old, "forever" means fetch once and refetch only on refresh. "storage" is none (default, memory only),
localstorage, indexeddb, preferences (@capacitor/preferences) or a custom storage by name. Save the cache version with
every saved copy and discard copies saved under another version. Cache each set of parameters separately.`;

const PATTERN_RULES = `Patterns. collection: list every item of the store or view, with loading, empty and error states, and
create, edit and delete actions only for operations the entity has. detail: show one item found by its key. form: one
component for create and update, with validation from the entity's field details, save errors shown, key fields
read-only when editing, read-only fields left out when creating, and relations as pickers filled from their stores.
Without a Show or Fields section, include every field except id.`;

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
  page: `Create the page and register its route. ${PATTERN_RULES}`,
};

export const protectedPath = (spec: Spec): string | undefined => {
  return spec.meta.code ? `src/custom/${basename(spec.meta.code)}` : undefined;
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
        : `Update the existing code for the ${step.type} "${step.name}" (${step.reason}). Keep hand edits that the specs do not contradict.`;
  return [
    `You are working in an existing ${framework} TypeScript app in the current directory. ${task}`,
    'Change only what this task needs. Do not run commands.',
    ...custom.map(path => `Never edit ${path}: its author maintains it.`),
    frameworkNotes,
    project.notes[framework] ?? '',
    RULES[step.type],
    app && app.name !== step.name ? block('app', app.raw) : '',
    step.before === undefined ? '' : block('previous-spec', step.before),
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

export const driftPrompt = (project: Project): string => {
  return [
    'Compare the code in the current directory with these specs. Do not edit any file.',
    'List each disagreement as: spec name, what the spec says, what the code does. If there are none, say "No drift".',
    ...project.specs.map(spec => block('spec', spec.raw)),
  ].join('\n\n');
};
