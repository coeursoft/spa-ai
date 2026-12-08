// Listed in build order.
export const SpecType = {
  App: 'app',
  Entity: 'entity',
  Storage: 'storage',
  Store: 'store',
  View: 'view',
  Component: 'component',
  Page: 'page',
} as const;

export const Framework = {
  Angular: 'angular',
  Dioxus: 'dioxus',
  React: 'react',
  Solid: 'solid',
  Svelte: 'svelte',
} as const;

export const AgentName = {
  Claude: 'claude',
  Codex: 'codex',
  Custom: 'custom',
} as const;

export const Pattern = {
  Collection: 'collection',
  Detail: 'detail',
  Form: 'form',
} as const;

export const BuiltInStorage = {
  None: 'none',
  LocalStorage: 'localstorage',
  IndexedDb: 'indexeddb',
  Preferences: 'preferences',
} as const;

export const Reason = {
  Added: 'added',
  Changed: 'changed',
  Dependency: 'dependency',
  Cache: 'cache',
  Rerun: 'rerun',
  Removed: 'removed',
} as const;

export const SPEC_FOLDERS = [
  { folder: 'entities', type: SpecType.Entity },
  { folder: 'storage', type: SpecType.Storage },
  { folder: 'stores', type: SpecType.Store },
  { folder: 'views', type: SpecType.View },
  { folder: 'components', type: SpecType.Component },
  { folder: 'pages', type: SpecType.Page },
] as const;

export const STATE_FILE = '.spa-state.json';
